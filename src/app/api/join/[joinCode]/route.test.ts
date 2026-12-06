import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getTeamJoinDetails,
  joinTeamAsPlayer,
  checkAsync,
  getClientIp,
  reportApiError,
} = vi.hoisted(() => ({
  getTeamJoinDetails: vi.fn(),
  joinTeamAsPlayer: vi.fn(),
  checkAsync: vi.fn(),
  getClientIp: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock("@/lib/team/team-service", () => ({
  getTeamJoinDetails,
  joinTeamAsPlayer,
  TeamServiceError: class TeamServiceError extends Error {
    status = 400;
    code = "VALIDATION_ERROR";
  },
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimiter: { checkAsync },
  RATE_LIMIT_PRESETS: { SQUAD_LOOKUP: {} },
}));
vi.mock("@/lib/http/client-ip", () => ({ getClientIp }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));
vi.mock("@/auth", () => ({ auth: vi.fn().mockResolvedValue(null) }));

import { GET, POST } from "./route";

const params = Promise.resolve({ joinCode: "tigers-join-code" });

describe("native player join API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getClientIp.mockReturnValue("192.0.2.1");
    checkAsync.mockResolvedValue({ success: true, headers: new Headers() });
  });

  it("returns only safe team capacity and join state for a join code", async () => {
    getTeamJoinDetails.mockResolvedValueOnce({
      team: {
        id: "team-1",
        name: "Tigers",
        joinCode: "must-not-leak",
        captainName: "Private captain",
        approvalStatus: "APPROVED",
        registrationOpen: true,
      },
      tournament: { id: "tournament-1", name: "Local Cup" },
      squad: [{ player: { name: "Private player" } }],
      maxPlayers: 9,
      isLocked: false,
    });

    const response = await GET(
      new NextRequest("https://app.example/api/join/tigers-join-code"),
      { params },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    await expect(response.json()).resolves.toEqual({
      success: true,
      team: { id: "team-1", name: "Tigers", approvalStatus: "APPROVED", registrationOpen: true },
      tournament: { id: "tournament-1", name: "Local Cup" },
      squadCount: 1,
      maxPlayers: 9,
      isLocked: false,
    });
    expect(getTeamJoinDetails).toHaveBeenCalledWith("tigers-join-code");
  });

  it("rate limits lookups before reading team data", async () => {
    checkAsync.mockResolvedValueOnce({ success: false, headers: new Headers() });

    const response = await GET(
      new NextRequest("https://app.example/api/join/tigers-join-code"),
      { params },
    );

    expect(response.status).toBe(429);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(getTeamJoinDetails).not.toHaveBeenCalled();
  });

  it("returns the existing player join result without exposing cacheable member data", async () => {
    joinTeamAsPlayer.mockResolvedValueOnce({
      success: true,
      memberId: "member-1",
      player: { id: "player-1", name: "Rahim", khelaghorId: "KG-1001" },
    });

    const response = await POST(
      new NextRequest("https://app.example/api/join/tigers-join-code", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Rahim", playingRole: "BATTER" }),
      }),
      { params },
    );

    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(joinTeamAsPlayer).toHaveBeenCalledWith({
      joinCode: "tigers-join-code",
      rawInput: { name: "Rahim", playingRole: "BATTER" },
      userId: null,
      clientIp: "192.0.2.1",
    });
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      player: { khelaghorId: "KG-1001" },
    });
  });
});

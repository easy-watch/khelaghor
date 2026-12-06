import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authenticateMobileAccessToken,
  canCreateTournament,
  getOrganizerTournaments,
  createTournament,
  userFindUnique,
  checkOrganizerWriteLimit,
  reportApiError,
} = vi.hoisted(() => ({
  authenticateMobileAccessToken: vi.fn(),
  canCreateTournament: vi.fn(),
  getOrganizerTournaments: vi.fn(),
  createTournament: vi.fn(),
  userFindUnique: vi.fn(),
  checkOrganizerWriteLimit: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock("@/lib/auth/mobile-session", () => ({ authenticateMobileAccessToken }));
vi.mock("@/lib/auth/tournament-permission", () => ({ canCreateTournament }));
vi.mock("@/lib/db", () => ({ db: { user: { findUnique: userFindUnique } } }));
vi.mock("@/lib/tournament/tournament-service", () => ({
  getOrganizerTournaments,
  createTournament,
  TournamentServiceError: class TournamentServiceError extends Error {
    status = 400;
    code = "VALIDATION_ERROR";
  },
}));
vi.mock("@/lib/http/organizer-write-limit", () => ({ checkOrganizerWriteLimit }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { GET, POST } from "./route";

describe("mobile organizer tournament collection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkOrganizerWriteLimit.mockResolvedValue(null);
  });

  it("rejects list requests without a mobile bearer session", async () => {
    const response = await GET(new NextRequest("https://app.example/api/mobile/organizer/tournaments"));

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(getOrganizerTournaments).not.toHaveBeenCalled();
  });

  it("returns only the authenticated organizer's staff tournaments privately", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    getOrganizerTournaments.mockResolvedValueOnce([{ id: "t-1", name: "Local Cup" }]);

    const response = await GET(new NextRequest("https://app.example/api/mobile/organizer/tournaments", {
      headers: { authorization: "Bearer valid-mobile-token" },
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("private");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(getOrganizerTournaments).toHaveBeenCalledWith("owner-1", { ownerOnly: true });
    await expect(response.json()).resolves.toEqual({ tournaments: [{ id: "t-1", name: "Local Cup" }] });
  });

  it("does not create tournaments before access is approved", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("user-1");
    userFindUnique.mockResolvedValueOnce({ id: "user-1", email: "user@example.test" });
    canCreateTournament.mockResolvedValueOnce(false);

    const response = await POST(new NextRequest("https://app.example/api/mobile/organizer/tournaments", {
      method: "POST",
      headers: { authorization: "Bearer valid-mobile-token", "content-type": "application/json" },
      body: JSON.stringify({ name: "Local Cup" }),
    }));

    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe("TOURNAMENT_CREATION_FORBIDDEN");
    expect(createTournament).not.toHaveBeenCalled();
  });

  it("creates a tournament only after the server permission check passes", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("user-1");
    userFindUnique.mockResolvedValueOnce({ id: "user-1", email: "founder@example.test" });
    canCreateTournament.mockResolvedValueOnce(true);
    createTournament.mockResolvedValueOnce({ id: "t-1", slug: "local-cup", name: "Local Cup" });

    const payload = { name: "Local Cup", format: "KNOCKOUT" };
    const response = await POST(new NextRequest("https://app.example/api/mobile/organizer/tournaments", {
      method: "POST",
      headers: { authorization: "Bearer valid-mobile-token", "content-type": "application/json" },
      body: JSON.stringify(payload),
    }));

    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(canCreateTournament).toHaveBeenCalledWith({ user: { id: "user-1", email: "founder@example.test" } });
    expect(createTournament).toHaveBeenCalledWith(payload, "user-1");
    await expect(response.json()).resolves.toMatchObject({ success: true, tournament: { id: "t-1" } });
  });
});

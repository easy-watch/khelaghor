import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { authenticateMobileAccessToken, getMatchForQuickResult, saveQuickResult, checkOrganizerWriteLimit, reportApiError } = vi.hoisted(() => ({
  authenticateMobileAccessToken: vi.fn(),
  getMatchForQuickResult: vi.fn(),
  saveQuickResult: vi.fn(),
  checkOrganizerWriteLimit: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock("@/lib/auth/mobile-session", () => ({ authenticateMobileAccessToken }));
vi.mock("@/lib/match/quick-result-service", () => ({
  getMatchForQuickResult,
  saveQuickResult,
  QuickResultServiceError: class QuickResultServiceError extends Error {
    status = 403;
    code = "FORBIDDEN";
  },
}));
vi.mock("@/lib/http/organizer-write-limit", () => ({ checkOrganizerWriteLimit }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { GET, POST } from "./route";

const routeContext = { params: Promise.resolve({ id: "t-1", matchId: "m-1" }) };

describe("mobile quick result route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkOrganizerWriteLimit.mockResolvedValue(null);
  });

  it("returns only safe match context to authenticated mobile staff", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    getMatchForQuickResult.mockResolvedValueOnce({
      tournament: { id: "t-1", name: "Local Cup", format: "KNOCKOUT" },
      match: {
        id: "m-1",
        matchNo: 4,
        roundNumber: 1,
        roundName: "Final",
        status: "SCHEDULED",
        ogVersion: 1,
        winnerTeamId: null,
        resultType: null,
        teamA: { id: "a", name: "Tigers", joinCode: "private-a", squad: [{ player: { name: "Private player" } }] },
        teamB: { id: "b", name: "Lions", joinCode: "private-b", squad: [] },
        innings: [],
      },
      rules: { ballsPerOver: 6, oversPerInnings: 8, playersPerTeam: 9, lastManStands: true, secret: "not-exposed" },
      isDownstreamLocked: false,
    });

    const response = await GET(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/matches/m-1/result", {
        headers: { authorization: "Bearer access-token" },
      }),
      routeContext,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("private");
    const body = await response.json();
    expect(body).toMatchObject({
      tournament: { format: "KNOCKOUT" },
      match: { teamA: { id: "a", name: "Tigers" }, teamB: { id: "b", name: "Lions" } },
      rules: { ballsPerOver: 6, oversPerInnings: 8 },
    });
    expect(JSON.stringify(body)).not.toContain("private-a");
    expect(JSON.stringify(body)).not.toContain("Private player");
    expect(JSON.stringify(body)).not.toContain("not-exposed");
  });

  it("rejects malformed result data before calling the result service", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/matches/m-1/result", {
        method: "POST",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify({ resultType: "UNKNOWN" }),
      }),
      routeContext,
    );

    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe("VALIDATION_ERROR");
    expect(saveQuickResult).not.toHaveBeenCalled();
  });

  it("saves a schema-valid result through the existing guarded result service", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce("owner-1");
    saveQuickResult.mockResolvedValueOnce({ match: { id: "m-1", status: "COMPLETED" } });
    const input = {
      firstBattingTeamId: "a",
      innings1: { battingTeamId: "a", bowlingTeamId: "b", runs: 40, wickets: 2, overs: "8.0" },
      innings2: { battingTeamId: "b", bowlingTeamId: "a", runs: 30, wickets: 4, overs: "8.0" },
      winnerTeamId: "a",
      resultType: "BY_RUNS",
      marginRuns: 10,
      expectedOgVersion: 1,
    };
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/organizer/tournaments/t-1/matches/m-1/result", {
        method: "POST",
        headers: { authorization: "Bearer access-token", "content-type": "application/json" },
        body: JSON.stringify(input),
      }),
      routeContext,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(saveQuickResult).toHaveBeenCalledWith({
      tournamentId: "t-1",
      matchId: "m-1",
      userId: "owner-1",
      input: { ...input, playerStats: [], confirmOverwriteLive: false },
    });
    await expect(response.json()).resolves.toMatchObject({ match: { id: "m-1", status: "COMPLETED" } });
  });
});

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  authenticateMobileAccessToken,
  checkStaffAuthority,
  findFirst,
  reportApiError,
  syncMatchEventsBatch,
} = vi.hoisted(() => ({
  authenticateMobileAccessToken: vi.fn(),
  checkStaffAuthority: vi.fn(),
  findFirst: vi.fn(),
  reportApiError: vi.fn(),
  syncMatchEventsBatch: vi.fn(),
}));

vi.mock("@/lib/auth/mobile-session", () => ({ authenticateMobileAccessToken }));
vi.mock("@/lib/auth/staff", () => ({ checkStaffAuthority }));
vi.mock("@/lib/db", () => ({ db: { match: { findFirst } } }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));
vi.mock("@/lib/cricket/match-sync-service", () => ({
  syncMatchEventsBatch,
  BatchSyncError: class BatchSyncError extends Error {
    status = 409;
    code = "SCORING_SYNC_ERROR";
  },
}));

import { GET, POST } from "./route";

const context = { params: Promise.resolve({ id: "match-1" }) };

function scoringMatch() {
  return {
    id: "match-1",
    tournamentId: "tournament-1",
    matchNo: 4,
    roundName: "Final",
    isBye: false,
    scorerEpoch: 2,
    rulesSnapshotJson: { oversPerInnings: 8 },
    tournament: { id: "tournament-1", name: "Cup", rulesJson: null, deletedAt: null },
    teamA: {
      id: "team-a",
      name: "Tigers",
      deletedAt: null,
      squad: [{
        playerId: "player-a",
        player: { name: "A", deletedAt: null },
        phoneHmac: "must-not-leak",
      }],
    },
    teamB: {
      id: "team-b",
      name: "Lions",
      deletedAt: null,
      squad: [],
    },
    lineups: [],
    events: [{
      clientUuid: "event-1",
      eventKind: "MATCH_START",
      sequenceNo: 1,
      scorerEpoch: 2,
      inningsNo: null,
      targetClientUuid: null,
      incomingPlayerId: null,
      outgoingPlayerId: null,
      retiredReason: null,
      overNo: null,
      ballInOver: null,
      strikerId: null,
      nonStrikerId: null,
      bowlerId: null,
      runsOffBat: 0,
      runsRan: 0,
      extraType: "NONE",
      extraRuns: 0,
      isLegalDelivery: true,
      isWicket: false,
      wicketType: null,
      outPlayerId: null,
      fielderId: null,
      payloadJson: { teamAId: "team-a", teamBId: "team-b" },
      phoneHmac: "must-not-leak",
    }],
  };
}

describe("mobile match scoring API", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    authenticateMobileAccessToken.mockResolvedValue("user-1");
    checkStaffAuthority.mockResolvedValue({ authorized: true });
    findFirst.mockResolvedValue(scoringMatch());
  });

  it("returns scorer context only to tournament staff with SCORER authority", async () => {
    const response = await GET(
      new NextRequest("https://app.example/api/mobile/matches/match-1/scoring", {
        headers: { authorization: "Bearer token" },
      }),
      context,
    );
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(checkStaffAuthority).toHaveBeenCalledWith({
      tournamentId: "tournament-1",
      userId: "user-1",
      requiredRole: "SCORER",
    });
    expect(result).toMatchObject({
      match: { id: "match-1", scorerEpoch: 2, teamA: { id: "team-a" } },
      lineup: [{ playerId: "player-a", teamId: "team-a", playerName: "A" }],
      context: { teamAId: "team-a", teamBId: "team-b" },
      events: [{ clientUuid: "event-1", teamAId: "team-a" }],
      state: { status: "IN_PROGRESS", currentInnings: null, totalEventCount: 1 },
    });
    expect(JSON.stringify(result)).not.toContain("must-not-leak");
  });

  it("rejects a user without scoring authority", async () => {
    checkStaffAuthority.mockResolvedValueOnce({
      authorized: false,
      error: { status: 403, code: "FORBIDDEN", message: "Not a scorer" },
    });
    const response = await GET(
      new NextRequest("https://app.example/api/mobile/matches/match-1/scoring", {
        headers: { authorization: "Bearer token" },
      }),
      context,
    );

    expect(response.status).toBe(403);
    expect(syncMatchEventsBatch).not.toHaveBeenCalled();
  });

  it("rejects missing mobile authentication before querying match data", async () => {
    authenticateMobileAccessToken.mockResolvedValueOnce(null);
    const response = await GET(
      new NextRequest("https://app.example/api/mobile/matches/match-1/scoring"),
      context,
    );

    expect(response.status).toBe(401);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("validates and syncs event batches using the existing server reducer", async () => {
    syncMatchEventsBatch.mockResolvedValueOnce({ success: true, appliedCount: 1 });
    const payload = {
      scorerEpoch: 2,
      events: [{ clientUuid: "e-2", eventKind: "MATCH_START", sequenceNo: 1 }],
    };
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/matches/match-1/scoring", {
        method: "POST",
        headers: { authorization: "Bearer token", "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
      context,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(syncMatchEventsBatch).toHaveBeenCalledWith({
      matchId: "match-1",
      userId: "user-1",
      input: payload,
    });
  });

  it("rejects invalid event batches without invoking the sync service", async () => {
    const response = await POST(
      new NextRequest("https://app.example/api/mobile/matches/match-1/scoring", {
        method: "POST",
        headers: { authorization: "Bearer token", "content-type": "application/json" },
        body: JSON.stringify({ scorerEpoch: 0, events: [] }),
      }),
      context,
    );

    expect(response.status).toBe(400);
    expect(syncMatchEventsBatch).not.toHaveBeenCalled();
  });
});

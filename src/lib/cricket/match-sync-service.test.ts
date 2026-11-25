import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { generateKhelaghorId } from "@/lib/security/khelaghor-id";
import {
  MatchResultType,
  MatchStatus,
  ScoringMode,
  StaffRole,
  TournamentFormat,
} from "@prisma/client";
import {
  syncMatchEventsBatch,
  BatchSyncError,
} from "./match-sync-service";
import type { ScoringEvent } from "./scoring-reducer";
import { getTournamentGroupsAndPointsTable } from "@/lib/group/group-service";

// Mock Next.js auth() for route-handler tests
const mockAuth = vi.fn();
vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

import { POST as batchRoutePost } from "@/app/api/matches/[id]/events/batch/route";
import { POST as takeoverRoutePost } from "@/app/api/matches/[id]/takeover/route";

describe("Task 4.2: Idempotent Epoch-Guarded Batch Sync API (POST /api/matches/[id]/events/batch)", () => {
  let scorerUserId: string;
  let nonStaffUserId: string;
  let tournamentId: string;
  let teamAId: string;
  let teamBId: string;
  let matchId: string;
  let nextMatchId: string;
  let a1Id: string;
  let a2Id: string;
  let a3Id: string;
  let b1Id: string;
  let b2Id: string;

  let runId: string;
  const u = (key: string) => `${runId}-${key}`;

  beforeEach(async () => {
    vi.clearAllMocks();

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    runId = suffix;
    const scorer = await db.user.create({
      data: {
        name: "রাফি স্কোরার",
        email: `scorer-${suffix}@khelaghor.test`,
      },
    });
    scorerUserId = scorer.id;

    const nonStaff = await db.user.create({
      data: {
        name: "অননুমোদিত ইউজার",
        email: `nonstaff-${suffix}@khelaghor.test`,
      },
    });
    nonStaffUserId = nonStaff.id;

    const tournament = await db.tournament.create({
      data: {
        name: `ব্যাচ সিঙ্ক কাপ ${suffix}`,
        slug: `batch-sync-${suffix}`,
        organizerId: scorerUserId,
        format: TournamentFormat.KNOCKOUT,
        rulesJson: {
          schemaVersion: 1,
          playersPerTeam: 3,
          oversPerInnings: 2,
          ballsPerOver: 6,
          lastManStands: false,
          wideRuns: 1,
          wideRebowl: true,
          noBallRuns: 1,
          noBallRebowl: true,
          maxOversPerBowler: 1,
        },
        staff: {
          create: {
            userId: scorerUserId,
            label: "ফিল্ড স্কোরার",
            role: StaffRole.SCORER,
            isActive: true,
          },
        },
      },
    });
    tournamentId = tournament.id;

    const teamA = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "মিরপুর টাইগার্স",
        shortName: "MRT",
        joinCode: `mrt-${suffix}`,
        registrationOrder: 1,
      },
    });
    teamAId = teamA.id;

    const teamB = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "উত্তরা ঈগলস",
        shortName: "UTE",
        joinCode: `ute-${suffix}`,
        registrationOrder: 2,
      },
    });
    teamBId = teamB.id;

    let seq = Math.floor((Date.now() % 10000000) + Math.random() * 10000);
    const makePlayer = async (name: string, teamId: string) => {
      const p = await db.player.create({
        data: {
          name,
          khelaghorId: generateKhelaghorId(seq++),
          playingRole: "ALL_ROUNDER",
        },
      });
      await db.squadMember.create({
        data: {
          tournamentId,
          teamId,
          playerId: p.id,
        },
      });
      return p.id;
    };

    a1Id = await makePlayer("তামিম", teamAId);
    a2Id = await makePlayer("লিটন", teamAId);
    a3Id = await makePlayer("সাকিব", teamAId);
    b1Id = await makePlayer("রিশাদ", teamBId);
    b2Id = await makePlayer("শরিফুল", teamBId);
    await makePlayer("তাসকিন", teamBId);

    const nextMatch = await db.match.create({
      data: {
        tournamentId,
        matchNo: 2,
        roundNumber: 2,
        roundName: "ফাইনাল",
        status: MatchStatus.SCHEDULED,
      },
    });
    nextMatchId = nextMatch.id;

    const match = await db.match.create({
      data: {
        tournamentId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "সেমিফাইনাল",
        teamAId,
        teamBId,
        nextMatchId,
        nextMatchSlot: "A",
        scoringMode: ScoringMode.BALL_BY_BALL,
        status: MatchStatus.SCHEDULED,
        scorerEpoch: 1,
      },
    });
    matchId = match.id;
  });

  it("rejects unauthenticated requests (401) and non-staff requests (403)", async () => {
    mockAuth.mockResolvedValueOnce(null);
    const reqUnauth = new NextRequest(
      `http://localhost/api/matches/${matchId}/events/batch`,
      {
        method: "POST",
        body: JSON.stringify({ scorerEpoch: 1, events: [] }),
      }
    );
    const resUnauth = await batchRoutePost(reqUnauth, {
      params: Promise.resolve({ id: matchId }),
    });
    expect(resUnauth.status).toBe(401);

    mockAuth.mockResolvedValueOnce({ user: { id: nonStaffUserId } });
    const reqForbidden = new NextRequest(
      `http://localhost/api/matches/${matchId}/events/batch`,
      {
        method: "POST",
        body: JSON.stringify({ scorerEpoch: 1, events: [] }),
      }
    );
    const resForbidden = await batchRoutePost(reqForbidden, {
      params: Promise.resolve({ id: matchId }),
    });
    expect(resForbidden.status).toBe(403);
  });

  it("returns 404 for soft-deleted matches or soft-deleted tournaments", async () => {
    await db.match.update({
      where: { id: matchId },
      data: { deletedAt: new Date() },
    });

    await expect(
      syncMatchEventsBatch({
        matchId,
        userId: scorerUserId,
        input: { scorerEpoch: 1, events: [] },
      })
    ).rejects.toMatchObject({
      status: 404,
      code: "MATCH_NOT_FOUND",
    });
  });

  it("immediately rejects stale scorerEpoch with 409 STALE_SCORER_EPOCH and writes zero events", async () => {
    await db.match.update({
      where: { id: matchId },
      data: { scorerEpoch: 3 },
    });

    const staleEvents: ScoringEvent[] = [
      {
        clientUuid: u("stale-ms-1"),
        eventKind: "MATCH_START",
        sequenceNo: 1,
        teamAId,
        teamBId,
        tossWonByTeamId: teamAId,
        tossDecision: "BAT",
      },
    ];

    mockAuth.mockResolvedValueOnce({ user: { id: scorerUserId } });
    const req = new NextRequest(
      `http://localhost/api/matches/${matchId}/events/batch`,
      {
        method: "POST",
        body: JSON.stringify({ scorerEpoch: 2, events: staleEvents }),
      }
    );
    const res = await batchRoutePost(req, {
      params: Promise.resolve({ id: matchId }),
    });

    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.code).toBe("STALE_SCORER_EPOCH");
    expect(json.currentScorerEpoch).toBe(3);
    expect(json.scorerEpoch).toBe(3);

    const persistedCount = await db.matchEvent.count({
      where: { matchId },
    });
    expect(persistedCount).toBe(0);
  });

  it("processes batches idempotently by clientUuid (within-batch and across retries)", async () => {
    const batch1: ScoringEvent[] = [
      {
        clientUuid: u("idem-ms"),
        eventKind: "MATCH_START",
        sequenceNo: 1,
        teamAId,
        teamBId,
        tossWonByTeamId: teamAId,
        tossDecision: "BAT",
      },
      {
        clientUuid: u("idem-i1"),
        eventKind: "INNINGS_START",
        sequenceNo: 2,
        inningsNo: 1,
        strikerId: a1Id,
        nonStrikerId: a2Id,
        bowlerId: b1Id,
      },
      {
        clientUuid: u("idem-b1"),
        eventKind: "BALL",
        sequenceNo: 3,
        inningsNo: 1,
        runsOffBat: 4,
        runsRan: 0,
      },
      // Duplicate inside the same batch
      {
        clientUuid: u("idem-b1"),
        eventKind: "BALL",
        sequenceNo: 3,
        inningsNo: 1,
        runsOffBat: 4,
        runsRan: 0,
      },
      {
        clientUuid: u("idem-b2"),
        eventKind: "BALL",
        sequenceNo: 4,
        inningsNo: 1,
        runsOffBat: 6,
        runsRan: 0,
      },
    ];

    const firstRes = await syncMatchEventsBatch({
      matchId,
      userId: scorerUserId,
      input: { scorerEpoch: 1, events: batch1 },
    });

    expect(firstRes.appliedCount).toBe(4);
    expect(firstRes.duplicateCount).toBe(1);
    expect(firstRes.lastSyncedSeq).toBe(4);
    expect(firstRes.matchState.innings[1].runs).toBe(10);
    expect(firstRes.matchState.innings[1].legalBalls).toBe(2);

    // Retry the exact same batch again (network timeout retry)
    const retryRes = await syncMatchEventsBatch({
      matchId,
      userId: scorerUserId,
      input: { scorerEpoch: 1, events: batch1 },
    });

    expect(retryRes.appliedCount).toBe(0);
    expect(retryRes.duplicateCount).toBe(5);
    expect(retryRes.matchState.innings[1].runs).toBe(10);
    expect(retryRes.matchState.innings[1].legalBalls).toBe(2);

    const dbInnings = await db.inningsSummary.findUnique({
      where: { matchId_inningsNo: { matchId, inningsNo: 1 } },
    });
    expect(dbInnings?.runs).toBe(10);
    expect(dbInnings?.legalBalls).toBe(2);
  });

  it("rejects server reducer invariant violations atomically (422 SCORING_INVARIANT_VIOLATION)", async () => {
    const invalidEvents: ScoringEvent[] = [
      {
        clientUuid: u("inv-ms"),
        eventKind: "MATCH_START",
        sequenceNo: 1,
        teamAId,
        teamBId,
        tossWonByTeamId: teamAId,
        tossDecision: "BAT",
      },
      {
        clientUuid: u("inv-i1"),
        eventKind: "INNINGS_START",
        sequenceNo: 2,
        inningsNo: 1,
        strikerId: a1Id,
        nonStrikerId: a2Id,
        bowlerId: b1Id,
      },
      // Invalid: BOWLED cannot occur off a WIDE delivery
      {
        clientUuid: u("inv-bad-wide"),
        eventKind: "BALL",
        sequenceNo: 3,
        inningsNo: 1,
        extraType: "WIDE",
        extraRuns: 1,
        isWicket: true,
        wicketType: "BOWLED",
        outPlayerId: a1Id,
      },
    ];

    let caught: unknown;
    try {
      await syncMatchEventsBatch({
        matchId,
        userId: scorerUserId,
        input: { scorerEpoch: 1, events: invalidEvents },
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(BatchSyncError);
    expect((caught as BatchSyncError).status).toBe(422);
    expect((caught as BatchSyncError).code).toBe("SCORING_INVARIANT_VIOLATION");

    // Transaction rolled back completely: zero MatchEvents or InningsSummaries persisted
    expect(await db.matchEvent.count({ where: { matchId } })).toBe(0);
    expect(await db.inningsSummary.count({ where: { matchId } })).toBe(0);
  });

  it("completes a knockout match atomically, derives PlayerMatchStats & MatchLineup, locks squads, and advances winner", async () => {
    // 3-player match (2 wickets = all out). Team A scores 10 all out; Team B chases 11 in 2 balls!
    const events: ScoringEvent[] = [
      {
        clientUuid: u("k-ms"),
        eventKind: "MATCH_START",
        sequenceNo: 1,
        teamAId,
        teamBId,
        tossWonByTeamId: teamAId,
        tossDecision: "BAT",
      },
      {
        clientUuid: u("k-i1-start"),
        eventKind: "INNINGS_START",
        sequenceNo: 2,
        inningsNo: 1,
        strikerId: a1Id,
        nonStrikerId: a2Id,
        bowlerId: b1Id,
      },
      {
        clientUuid: u("k-i1-b1"),
        eventKind: "BALL",
        sequenceNo: 3,
        inningsNo: 1,
        runsOffBat: 6,
        runsRan: 0,
      },
      {
        clientUuid: u("k-i1-b2"),
        eventKind: "BALL",
        sequenceNo: 4,
        inningsNo: 1,
        runsOffBat: 4,
        runsRan: 0,
      },
      {
        clientUuid: u("k-i1-b3"),
        eventKind: "BALL",
        sequenceNo: 5,
        inningsNo: 1,
        isWicket: true,
        wicketType: "BOWLED",
        outPlayerId: a1Id,
      },
      {
        clientUuid: u("k-i1-a3in"),
        eventKind: "BATTER_IN",
        sequenceNo: 6,
        inningsNo: 1,
        incomingPlayerId: a3Id,
      },
      {
        clientUuid: u("k-i1-b4"),
        eventKind: "BALL",
        sequenceNo: 7,
        inningsNo: 1,
        isWicket: true,
        wicketType: "CAUGHT",
        outPlayerId: a3Id,
        fielderId: b2Id,
      },
      // Innings 2: Team B chases 11
      {
        clientUuid: u("k-i2-start"),
        eventKind: "INNINGS_START",
        sequenceNo: 8,
        inningsNo: 2,
        strikerId: b1Id,
        nonStrikerId: b2Id,
        bowlerId: a1Id,
      },
      {
        clientUuid: u("k-i2-b1"),
        eventKind: "BALL",
        sequenceNo: 9,
        inningsNo: 2,
        runsOffBat: 6,
        runsRan: 0,
      },
      {
        clientUuid: u("k-i2-b2"),
        eventKind: "BALL",
        sequenceNo: 10,
        inningsNo: 2,
        runsOffBat: 6,
        runsRan: 0,
      },
    ];

    const res = await syncMatchEventsBatch({
      matchId,
      userId: scorerUserId,
      input: { scorerEpoch: 1, events },
    });

    expect(res.matchStatus).toBe(MatchStatus.COMPLETED);
    expect(res.matchState.result.winnerTeamId).toBe(teamBId);
    expect(res.matchState.result.resultType).toBe(MatchResultType.BY_WICKETS);

    const updatedMatch = await db.match.findUnique({ where: { id: matchId } });
    expect(updatedMatch?.status).toBe(MatchStatus.COMPLETED);
    expect(updatedMatch?.winnerTeamId).toBe(teamBId);
    expect(updatedMatch?.resultType).toBe(MatchResultType.BY_WICKETS);
    expect(updatedMatch?.marginWickets).toBe(2);
    expect(updatedMatch?.momPlayerId).toBeTruthy();

    // Bracket advancement & elimination & squad lock
    const updatedNext = await db.match.findUnique({ where: { id: nextMatchId } });
    expect(updatedNext?.teamAId).toBe(teamBId);

    const updatedA = await db.tournamentTeam.findUnique({ where: { id: teamAId } });
    const updatedB = await db.tournamentTeam.findUnique({ where: { id: teamBId } });
    expect(updatedA?.isEliminated).toBe(true);
    expect(updatedA?.squadLocked).toBe(true);
    expect(updatedB?.isEliminated).toBe(false);
    expect(updatedB?.squadLocked).toBe(true);

    // Derived PlayerMatchStats & MatchLineup
    const statsB1 = await db.playerMatchStats.findUnique({
      where: { matchId_playerId: { matchId, playerId: b1Id } },
    });
    expect(statsB1?.runs).toBe(12);
    expect(statsB1?.sixes).toBe(2);
    expect(statsB1?.wickets).toBe(2);
    expect(statsB1?.isPartial).toBe(false);

    const lineupCount = await db.matchLineup.count({ where: { matchId } });
    expect(lineupCount).toBeGreaterThanOrEqual(4);
  });

  it("updates SINGLE_LEAGUE match completion without eliminating losing team and powers Points Table", async () => {
    await db.tournament.update({
      where: { id: tournamentId },
      data: { format: TournamentFormat.SINGLE_LEAGUE },
    });
    await db.tournamentTeam.update({
      where: { id: teamAId },
      data: { groupName: "A" },
    });
    await db.tournamentTeam.update({
      where: { id: teamBId },
      data: { groupName: "A" },
    });

    const events: ScoringEvent[] = [
      {
        clientUuid: u("lg-ms"),
        eventKind: "MATCH_START",
        sequenceNo: 1,
        teamAId,
        teamBId,
        tossWonByTeamId: teamAId,
        tossDecision: "BAT",
      },
      {
        clientUuid: u("lg-i1-start"),
        eventKind: "INNINGS_START",
        sequenceNo: 2,
        inningsNo: 1,
        strikerId: a1Id,
        nonStrikerId: a2Id,
        bowlerId: b1Id,
      },
      {
        clientUuid: u("lg-i1-b1"),
        eventKind: "BALL",
        sequenceNo: 3,
        inningsNo: 1,
        runsOffBat: 6,
        runsRan: 0,
      },
      {
        clientUuid: u("lg-i1-end"),
        eventKind: "INNINGS_END",
        sequenceNo: 4,
        inningsNo: 1,
      },
      {
        clientUuid: u("lg-i2-start"),
        eventKind: "INNINGS_START",
        sequenceNo: 5,
        inningsNo: 2,
        strikerId: b1Id,
        nonStrikerId: b2Id,
        bowlerId: a1Id,
      },
      {
        clientUuid: u("lg-i2-b1"),
        eventKind: "BALL",
        sequenceNo: 6,
        inningsNo: 2,
        runsOffBat: 1,
        runsRan: 1,
      },
      {
        clientUuid: u("lg-i2-end"),
        eventKind: "INNINGS_END",
        sequenceNo: 7,
        inningsNo: 2,
      },
    ];

    const res = await syncMatchEventsBatch({
      matchId,
      userId: scorerUserId,
      input: { scorerEpoch: 1, events },
    });

    expect(res.matchStatus).toBe(MatchStatus.COMPLETED);
    expect(res.matchState.result.winnerTeamId).toBe(teamAId);

    // League team is NOT eliminated on a group/league loss
    const updatedB = await db.tournamentTeam.findUnique({ where: { id: teamBId } });
    expect(updatedB?.isEliminated).toBe(false);

    const { groups } = await getTournamentGroupsAndPointsTable(tournamentId);
    expect(groups[0].standings[0].teamId).toBe(teamAId);
    expect(groups[0].standings[0].points).toBe(2);
    expect(groups[0].standings[1].teamId).toBe(teamBId);
    expect(groups[0].standings[1].points).toBe(0);
  });

  it("H2: auto-creates mid-match added player from payload.lineup and resolves them in batch sync without unknown player error", async () => {
    const newPlayerId = u("p-inline-midmatch");
    const midMatchPlayer = {
      playerId: newPlayerId,
      teamId: teamAId,
      playerName: "মাশরাফি নতুন",
      isPlayingXI: true,
    };

    // Ensure player does NOT exist in DB initially
    const preCheck = await db.player.findUnique({ where: { id: newPlayerId } });
    expect(preCheck).toBeNull();

    const events: ScoringEvent[] = [
      {
        clientUuid: u("h2-start"),
        eventKind: "MATCH_START",
        sequenceNo: 1,
        teamAId,
        teamBId,
        tossWonByTeamId: teamAId,
        tossDecision: "BAT",
      },
      {
        clientUuid: u("h2-inn1-start"),
        eventKind: "INNINGS_START",
        sequenceNo: 2,
        inningsNo: 1,
        battingTeamId: teamAId,
        bowlingTeamId: teamBId,
        strikerId: newPlayerId,
        nonStrikerId: a2Id,
        bowlerId: b1Id,
      },
      {
        clientUuid: u("h2-b1"),
        eventKind: "BALL",
        sequenceNo: 3,
        inningsNo: 1,
        strikerId: newPlayerId,
        nonStrikerId: a2Id,
        bowlerId: b1Id,
        runsOffBat: 4,
        runsRan: 0,
        extraType: "NONE",
        extraRuns: 0,
        isLegalDelivery: true,
        isWicket: false,
      },
    ];

    const res = await syncMatchEventsBatch({
      matchId,
      userId: scorerUserId,
      input: {
        scorerEpoch: 1,
        lineup: [midMatchPlayer],
        events,
      },
    });

    expect(res.success).toBe(true);
    expect(res.appliedCount).toBe(3);

    // Player should now exist in Player table with auto-created name
    const createdPlayer = await db.player.findUnique({ where: { id: newPlayerId } });
    expect(createdPlayer).not.toBeNull();
    expect(createdPlayer!.name).toBe("মাশরাফি নতুন");

    // MatchLineup should have this player
    const lineupEntry = await db.matchLineup.findUnique({
      where: { matchId_playerId: { matchId, playerId: newPlayerId } },
    });
    expect(lineupEntry).not.toBeNull();
    expect(lineupEntry!.teamId).toBe(teamAId);

    // Player should be in the batting card with 4 runs
    const strikerStat = res.matchState.innings[1].battingCard.find(
      (b) => b.playerId === newPlayerId
    );
    expect(strikerStat).toBeDefined();
    expect(strikerStat!.runs).toBe(4);
  });

  it("H3: requires confirmation on takeover route, and isolates events across epochs", async () => {
    mockAuth.mockResolvedValue({
      user: { id: scorerUserId, email: "scorer@khelaghor.test" },
    });

    // 1. Takeover route without confirm: true must fail with 400 CONFIRMATION_REQUIRED
    const reqNoConfirm = new NextRequest(`http://localhost/api/matches/${matchId}/takeover`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const resNoConfirm = await takeoverRoutePost(reqNoConfirm, {
      params: Promise.resolve({ id: matchId }),
    });
    expect(resNoConfirm.status).toBe(400);
    const dataNoConfirm = await resNoConfirm.json();
    expect(dataNoConfirm.code).toBe("CONFIRMATION_REQUIRED");

    // 2. Takeover route with confirm: true succeeds and increments epoch
    const reqConfirm = new NextRequest(`http://localhost/api/matches/${matchId}/takeover`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true }),
    });
    const resConfirm = await takeoverRoutePost(reqConfirm, {
      params: Promise.resolve({ id: matchId }),
    });
    expect(resConfirm.status).toBe(200);
    const dataConfirm = await resConfirm.json();
    expect(dataConfirm.scorerEpoch).toBe(2);

    // 3. Stale batch sync from old epoch (scorerEpoch: 1) is rejected with 409
    await expect(
      syncMatchEventsBatch({
        matchId,
        userId: scorerUserId,
        input: {
          scorerEpoch: 1,
          events: [
            {
              clientUuid: u("stale-ev-1"),
              eventKind: "BALL",
              sequenceNo: 1,
              inningsNo: 1,
              runsOffBat: 1,
            },
          ],
        },
      })
    ).rejects.toThrow(BatchSyncError);

    // 4. Batch sync with scorerEpoch: 2 but containing an event claiming epoch: 1 is rejected with 409
    await expect(
      syncMatchEventsBatch({
        matchId,
        userId: scorerUserId,
        input: {
          scorerEpoch: 2,
          events: [
            {
              clientUuid: u("epoch-mismatch-ev"),
              eventKind: "BALL",
              sequenceNo: 1,
              scorerEpoch: 1, // Mismatched old epoch!
              inningsNo: 1,
              runsOffBat: 1,
            },
          ],
        },
      })
    ).rejects.toThrow(BatchSyncError);
  });

  it("Batch 2: prevents P2002 on soft-deleted client playerId collision and upserts SquadMember cleanly", async () => {
    const collidingId = u("p-soft-deleted-collision");
    await db.player.create({
      data: {
        id: collidingId,
        name: "পুরানো ডিলিটেড খেলোয়াড়",
        khelaghorId: `KG-DEL-COL-${Date.now()}`,
        deletedAt: new Date(),
      },
    });

    const events: ScoringEvent[] = [
      {
        clientUuid: u("col-start"),
        eventKind: "MATCH_START",
        sequenceNo: 1,
        teamAId,
        teamBId,
        tossWonByTeamId: teamAId,
        tossDecision: "BAT",
      },
      {
        clientUuid: u("col-inn1"),
        eventKind: "INNINGS_START",
        sequenceNo: 2,
        inningsNo: 1,
        battingTeamId: teamAId,
        bowlingTeamId: teamBId,
        strikerId: collidingId,
        nonStrikerId: a2Id,
        bowlerId: b1Id,
      },
      {
        clientUuid: u("col-b1"),
        eventKind: "BALL",
        sequenceNo: 3,
        inningsNo: 1,
        strikerId: collidingId,
        nonStrikerId: a2Id,
        bowlerId: b1Id,
        runsOffBat: 4,
        runsRan: 0,
        extraType: "NONE",
        extraRuns: 0,
        isLegalDelivery: true,
        isWicket: false,
      },
    ];

    const res = await syncMatchEventsBatch({
      matchId,
      userId: scorerUserId,
      input: {
        scorerEpoch: 1,
        lineup: [
          {
            playerId: collidingId,
            teamId: teamAId,
            playerName: "নতুন ম্যাচ-ডে খেলোয়াড়",
            isPlayingXI: true,
          },
        ],
        events,
      },
    });

    expect(res.success).toBe(true);
    expect(res.appliedCount).toBe(3);
    expect(res.matchState.innings[1].runs).toBe(4);
    const newBatter = res.matchState.innings[1].battingCard.find(
      (b) => b.playerName === "নতুন ম্যাচ-ডে খেলোয়াড়"
    );
    expect(newBatter).toBeDefined();
    expect(newBatter!.playerId).not.toBe(collidingId);
    expect(newBatter!.runs).toBe(4);
  });

  it("Batch 2: serializes concurrent batch syncs on the same match without P2002 or lost events", async () => {
    const baseEvents: ScoringEvent[] = [
      {
        clientUuid: u("conc-ms"),
        eventKind: "MATCH_START",
        sequenceNo: 1,
        teamAId,
        teamBId,
        tossWonByTeamId: teamAId,
        tossDecision: "BAT",
      },
      {
        clientUuid: u("conc-i1"),
        eventKind: "INNINGS_START",
        sequenceNo: 2,
        inningsNo: 1,
        strikerId: a1Id,
        nonStrikerId: a2Id,
        bowlerId: b1Id,
      },
      {
        clientUuid: u("conc-b1"),
        eventKind: "BALL",
        sequenceNo: 3,
        inningsNo: 1,
        runsOffBat: 2,
        runsRan: 0,
      },
    ];

    // Fire two concurrent batch syncs with overlapping and new events
    const [res1, res2] = await Promise.all([
      syncMatchEventsBatch({
        matchId,
        userId: scorerUserId,
        input: { scorerEpoch: 1, events: baseEvents },
      }),
      syncMatchEventsBatch({
        matchId,
        userId: scorerUserId,
        input: {
          scorerEpoch: 1,
          events: [
            ...baseEvents,
            {
              clientUuid: u("conc-b2"),
              eventKind: "BALL",
              sequenceNo: 4,
              inningsNo: 1,
              runsOffBat: 4,
              runsRan: 0,
            },
          ],
        },
      }),
    ]);

    expect(res1.success).toBe(true);
    expect(res2.success).toBe(true);

    const dbInnings = await db.inningsSummary.findUnique({
      where: { matchId_inningsNo: { matchId, inningsNo: 1 } },
    });
    expect(dbInnings?.runs).toBe(6);
    expect(dbInnings?.legalBalls).toBe(2);
  });

  it("superseded invalid striker-only dismissal in batch does not poison sync when undone", async () => {
    const events: ScoringEvent[] = [
      {
        clientUuid: u("undo-sync-ms"),
        eventKind: "MATCH_START",
        sequenceNo: 1,
        teamAId,
        teamBId,
        tossWonByTeamId: teamAId,
        tossDecision: "BAT",
      },
      {
        clientUuid: u("undo-sync-i1"),
        eventKind: "INNINGS_START",
        sequenceNo: 2,
        inningsNo: 1,
        strikerId: a1Id,
        nonStrikerId: a2Id,
        bowlerId: b1Id,
      },
      // Invalid event: a2 is non-striker, but outPlayerId is set to a2 for BOWLED
      {
        clientUuid: u("undo-sync-b1-bad"),
        eventKind: "BALL",
        sequenceNo: 3,
        inningsNo: 1,
        runsOffBat: 0,
        runsRan: 0,
        isWicket: true,
        wicketType: "BOWLED",
        outPlayerId: a2Id,
      },
      // UNDO cancels the invalid event
      {
        clientUuid: u("undo-sync-u1"),
        eventKind: "UNDO",
        sequenceNo: 4,
        inningsNo: 1,
        targetClientUuid: u("undo-sync-b1-bad"),
      },
      // Corrected event: a1 is bowled
      {
        clientUuid: u("undo-sync-b1-good"),
        eventKind: "BALL",
        sequenceNo: 5,
        inningsNo: 1,
        runsOffBat: 0,
        runsRan: 0,
        isWicket: true,
        wicketType: "BOWLED",
        outPlayerId: a1Id,
      },
    ];

    const res = await syncMatchEventsBatch({
      matchId,
      userId: scorerUserId,
      input: { scorerEpoch: 1, events },
    });

    expect(res.success).toBe(true);
    expect(res.appliedCount).toBe(5);
    expect(res.matchState.validationErrors).toEqual([]);
    expect(res.matchState.innings[1].wickets).toBe(1);
    expect(
      res.matchState.innings[1].battingCard.find((b) => b.playerId === a1Id)?.isOut
    ).toBe(true);
    expect(
      res.matchState.innings[1].battingCard.find((b) => b.playerId === a2Id)?.isOut
    ).toBe(false);
  });
});

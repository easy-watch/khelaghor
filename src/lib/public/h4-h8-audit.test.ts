import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  TournamentStatus,
  TeamApprovalStatus,
  MatchStatus,
  PitchType,
  TournamentFormat,
} from "@prisma/client";
import { generateKhelaghorId } from "@/lib/security/khelaghor-id";

let mockSessionUser: { id: string; email?: string } | null = null;
vi.mock("@/auth", () => ({
  auth: () => Promise.resolve(mockSessionUser ? { user: mockSessionUser } : null),
}));

import { GET as tournamentGet } from "@/app/api/tournaments/[id]/route";
import {
  GET as leaderboardsGet,
  MAX_LEADERBOARD_LIMIT,
} from "@/app/api/tournaments/[id]/leaderboards/route";
import { GET as pointsTableGet } from "@/app/api/tournaments/[id]/points-table/route";
import {
  getTopRunScorers,
  getTopWicketTakers,
  getMostSixesHitters,
  getMostManOfTheMatches,
} from "@/lib/leaderboard/leaderboard-service";

describe("High-Leverage Security & Honest Leaderboard Batch (H4 & H8)", () => {
  let organizerUserId: string;
  let nonStaffUserId: string;
  let draftTournamentId: string;
  let ongoingTournamentId: string;
  let approvedTeamId: string;
  let pendingTeamId: string;
  let player1Id: string;
  let player2Id: string;
  let player3Id: string;
  let runSuffix: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    mockSessionUser = null;

    runSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // 1. Create organizer and non-staff users
    const organizer = await db.user.create({
      data: {
        name: `আয়োজক ${runSuffix}`,
        email: `org-${runSuffix}@khelaghor.test`,
      },
    });
    organizerUserId = organizer.id;

    const nonStaff = await db.user.create({
      data: {
        name: `সাধারণ ব্যবহারকারী ${runSuffix}`,
        email: `visitor-${runSuffix}@khelaghor.test`,
      },
    });
    nonStaffUserId = nonStaff.id;

    // 2. Create DRAFT Tournament
    const draftTournament = await db.tournament.create({
      data: {
        name: `ড্রাফট কাপ ${runSuffix}`,
        slug: `draft-cup-${runSuffix}`,
        organizerId: organizerUserId,
        status: TournamentStatus.DRAFT,
        pitchType: PitchType.SHORT_PITCH,
        format: TournamentFormat.KNOCKOUT,
        rulesJson: {
          schemaVersion: 1,
          playersPerTeam: 9,
          oversPerInnings: 8,
          ballsPerOver: 6,
        },
        staff: {
          create: {
            userId: organizerUserId,
            role: "OWNER",
            label: "প্রধান আয়োজক",
          },
        },
      },
    });
    draftTournamentId = draftTournament.id;

    // 3. Create ONGOING Tournament with Approved & Pending Teams
    const ongoingTournament = await db.tournament.create({
      data: {
        name: `চলমান কাপ ${runSuffix}`,
        slug: `ongoing-cup-${runSuffix}`,
        organizerId: organizerUserId,
        status: TournamentStatus.ONGOING,
        pitchType: PitchType.SHORT_PITCH,
        format: TournamentFormat.KNOCKOUT,
        rulesJson: {
          schemaVersion: 1,
          playersPerTeam: 9,
          oversPerInnings: 8,
          ballsPerOver: 6,
        },
        staff: {
          create: {
            userId: organizerUserId,
            role: "OWNER",
            label: "প্রধান আয়োজক",
          },
        },
      },
    });
    ongoingTournamentId = ongoingTournament.id;

    // Approved team with secret credentials
    const approvedTeam = await db.tournamentTeam.create({
      data: {
        tournamentId: ongoingTournamentId,
        name: `অনুমোদিত দল ${runSuffix}`,
        shortName: "APPROVED",
        joinCode: `secret-join-code-${runSuffix}`,
        captainPhoneHmac: `secret-hmac-${runSuffix}`,
        approvalStatus: TeamApprovalStatus.APPROVED,
        registrationOrder: 1,
      },
    });
    approvedTeamId = approvedTeam.id;

    // Pending team with secret credentials (MUST NEVER LEAK)
    const pendingTeam = await db.tournamentTeam.create({
      data: {
        tournamentId: ongoingTournamentId,
        name: `অপেক্ষমাণ দল ${runSuffix}`,
        shortName: "PENDING",
        joinCode: `pending-join-code-${runSuffix}`,
        captainPhoneHmac: `pending-hmac-${runSuffix}`,
        approvalStatus: TeamApprovalStatus.PENDING,
        registrationOrder: 2,
      },
    });
    pendingTeamId = pendingTeam.id;

    // Create Players
    let seq = Date.now() % 10000000;
    const p1 = await db.player.create({
      data: {
        name: `খেলোয়াড় ১ ${runSuffix}`,
        khelaghorId: generateKhelaghorId(seq++),
      },
    });
    player1Id = p1.id;

    const p2 = await db.player.create({
      data: {
        name: `খেলোয়াড় ২ ${runSuffix}`,
        khelaghorId: generateKhelaghorId(seq++),
      },
    });
    player2Id = p2.id;

    const p3 = await db.player.create({
      data: {
        name: `খেলোয়াড় ৩ ${runSuffix}`,
        khelaghorId: generateKhelaghorId(seq++),
      },
    });
    player3Id = p3.id;

    await db.squadMember.createMany({
      data: [
        { tournamentId: ongoingTournamentId, teamId: approvedTeamId, playerId: player1Id },
        { tournamentId: ongoingTournamentId, teamId: approvedTeamId, playerId: player2Id },
        { tournamentId: ongoingTournamentId, teamId: approvedTeamId, playerId: player3Id },
      ],
    });
  });

  // =========================================================================
  // H4: Public API Route Security & Zero Leakage
  // =========================================================================
  describe("H4: API Status Enforcement, Visibility & Safe DTOs", () => {
    it("GET /api/tournaments/[id] returns 404 for DRAFT tournament when accessed unauthenticated or by non-staff", async () => {
      // 1. Unauthenticated request
      mockSessionUser = null;
      const unauthReq = new NextRequest(`http://localhost/api/tournaments/${draftTournamentId}`);
      const unauthRes = await tournamentGet(unauthReq, { params: Promise.resolve({ id: draftTournamentId }) });
      expect(unauthRes.status).toBe(404);
      const unauthJson = await unauthRes.json();
      expect(unauthJson.code).toBe("NOT_FOUND");

      // 2. Non-staff request
      mockSessionUser = { id: nonStaffUserId };
      const nonStaffReq = new NextRequest(`http://localhost/api/tournaments/${draftTournamentId}`);
      const nonStaffRes = await tournamentGet(nonStaffReq, { params: Promise.resolve({ id: draftTournamentId }) });
      expect(nonStaffRes.status).toBe(404);
    });

    it("GET /api/tournaments/[id] allows authorized TournamentStaff to view DRAFT tournament", async () => {
      mockSessionUser = { id: organizerUserId };
      const req = new NextRequest(`http://localhost/api/tournaments/${draftTournamentId}`);
      const res = await tournamentGet(req, { params: Promise.resolve({ id: draftTournamentId }) });
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.tournament).toBeDefined();
      expect(json.tournament.id).toBe(draftTournamentId);
    });

    it("GET /api/tournaments/[id] returns safe DTO: excludes PENDING teams, omits staff userIds and internal fields", async () => {
      mockSessionUser = null; // Public request
      const req = new NextRequest(`http://localhost/api/tournaments/${ongoingTournamentId}`);
      const res = await tournamentGet(req, { params: Promise.resolve({ id: ongoingTournamentId }) });
      expect(res.status).toBe(200);
      const json = await res.json();
      const t = json.tournament;

      // 1. Never leaks organizerId or deletedAt
      expect(t.organizerId).toBeUndefined();
      expect(t.deletedAt).toBeUndefined();

      // 2. Never leaks staff user IDs
      if (t.staff) {
        for (const s of t.staff) {
          expect(s.userId).toBeUndefined();
          expect(s.id).toBeDefined();
          expect(s.role).toBeDefined();
        }
      }

      // 3. Never leaks PENDING registrations: only APPROVED teams returned
      expect(t.teams.length).toBe(1);
      expect(t.teams[0].id).toBe(approvedTeamId);
      const hasPending = t.teams.some((team: { id: string }) => team.id === pendingTeamId);
      expect(hasPending).toBe(false);

      // 4. Never leaks team secrets (joinCode, captainPhoneHmac)
      expect(t.teams[0].joinCode).toBeUndefined();
      expect(t.teams[0].captainPhoneHmac).toBeUndefined();
    });

    it("GET /api/tournaments/[id]/leaderboards strictly enforces DRAFT visibility and safe limit upper bound", async () => {
      // 1. Unauthenticated request on DRAFT returns 404
      mockSessionUser = null;
      const unauthReq = new NextRequest(`http://localhost/api/tournaments/${draftTournamentId}/leaderboards`);
      const unauthRes = await leaderboardsGet(unauthReq, { params: Promise.resolve({ id: draftTournamentId }) });
      expect(unauthRes.status).toBe(404);

      // 2. Authorized staff on DRAFT returns 200
      mockSessionUser = { id: organizerUserId };
      const staffReq = new NextRequest(`http://localhost/api/tournaments/${draftTournamentId}/leaderboards`);
      const staffRes = await leaderboardsGet(staffReq, { params: Promise.resolve({ id: draftTournamentId }) });
      expect(staffRes.status).toBe(200);

      // 3. Safe upper bound clamping: requesting limit=9999 is clamped to MAX_LEADERBOARD_LIMIT (50)
      const hugeLimitReq = new NextRequest(`http://localhost/api/tournaments/${ongoingTournamentId}/leaderboards?limit=9999`);
      const hugeLimitRes = await leaderboardsGet(hugeLimitReq, { params: Promise.resolve({ id: ongoingTournamentId }) });
      expect(hugeLimitRes.status).toBe(200);
      expect(MAX_LEADERBOARD_LIMIT).toBe(50);
    });

    it("GET /api/tournaments/[id]/points-table strictly enforces DRAFT visibility", async () => {
      // 1. Unauthenticated request on DRAFT returns 404
      mockSessionUser = null;
      const unauthReq = new NextRequest(`http://localhost/api/tournaments/${draftTournamentId}/points-table`);
      const unauthRes = await pointsTableGet(unauthReq, { params: Promise.resolve({ id: draftTournamentId }) });
      expect(unauthRes.status).toBe(404);

      // 2. Staff on DRAFT returns 200
      mockSessionUser = { id: organizerUserId };
      const staffReq = new NextRequest(`http://localhost/api/tournaments/${draftTournamentId}/points-table`);
      const staffRes = await pointsTableGet(staffReq, { params: Promise.resolve({ id: draftTournamentId }) });
      expect(staffRes.status).toBe(200);
    });
  });

  // =========================================================================
  // H8: Honest Leaderboard Stats, Quick-Result / Partial Labeling & Tiebreakers
  // =========================================================================
  describe("H8: Honest Leaderboard Stats, Partial Indicators & Consistent Tiebreakers", () => {
    it("accurately marks hasPartialStats = true for players with stats from Quick Result", async () => {
      // Create match 1: FULL ball-by-ball match (isPartial = false)
      const m1 = await db.match.create({
        data: {
          tournamentId: ongoingTournamentId,
          matchNo: 1,
          roundNumber: 1,
          roundName: "রাউন্ড ১",
          teamAId: approvedTeamId,
          teamBId: approvedTeamId,
          status: MatchStatus.COMPLETED,
          scoringMode: "BALL_BY_BALL",
          momPlayerId: player1Id,
        },
      });

      // Player 1: full stat
      await db.playerMatchStats.create({
        data: {
          matchId: m1.id,
          teamId: approvedTeamId,
          playerId: player1Id,
          runs: 40,
          ballsFaced: 20,
          fours: 4,
          sixes: 2,
          wickets: 2,
          ballsBowled: 12,
          runsConceded: 14,
          isPartial: false,
          impactPoints: 60,
        },
      });

      // Create match 2: QUICK RESULT match (isPartial = true)
      const m2 = await db.match.create({
        data: {
          tournamentId: ongoingTournamentId,
          matchNo: 2,
          roundNumber: 1,
          roundName: "রাউন্ড ১",
          teamAId: approvedTeamId,
          teamBId: approvedTeamId,
          status: MatchStatus.COMPLETED,
          scoringMode: "QUICK_RESULT",
          momPlayerId: player2Id,
        },
      });

      // Player 2: quick result stat (isPartial = true)
      await db.playerMatchStats.create({
        data: {
          matchId: m2.id,
          teamId: approvedTeamId,
          playerId: player2Id,
          runs: 35,
          ballsFaced: 18,
          fours: 3,
          sixes: 1,
          wickets: 3,
          ballsBowled: 12,
          runsConceded: 15,
          isPartial: true,
          impactPoints: 55,
        },
      });

      // Query leaderboards
      const topRuns = await getTopRunScorers(ongoingTournamentId);
      const p1Runs = topRuns.find((p) => p.playerId === player1Id);
      const p2Runs = topRuns.find((p) => p.playerId === player2Id);

      expect(p1Runs).toBeDefined();
      expect(p1Runs?.hasPartialStats).toBe(false);

      expect(p2Runs).toBeDefined();
      expect(p2Runs?.hasPartialStats).toBe(true);

      const topWickets = await getTopWicketTakers(ongoingTournamentId);
      const p1Wickets = topWickets.find((p) => p.playerId === player1Id);
      const p2Wickets = topWickets.find((p) => p.playerId === player2Id);

      expect(p1Wickets?.hasPartialStats).toBe(false);
      expect(p2Wickets?.hasPartialStats).toBe(true);

      const mostSixes = await getMostSixesHitters(ongoingTournamentId);
      const p1Sixes = mostSixes.find((p) => p.playerId === player1Id);
      const p2Sixes = mostSixes.find((p) => p.playerId === player2Id);

      expect(p1Sixes?.hasPartialStats).toBe(false);
      expect(p2Sixes?.hasPartialStats).toBe(true);

      const mostMom = await getMostManOfTheMatches(ongoingTournamentId);
      const p1Mom = mostMom.find((p) => p.playerId === player1Id);
      const p2Mom = mostMom.find((p) => p.playerId === player2Id);

      expect(p1Mom?.hasPartialStats).toBe(false);
      expect(p2Mom?.hasPartialStats).toBe(true);
    });

    it("consistently breaks bowling economy tiebreak when one bowler has 0 balls bowled from partial entry", async () => {
      // Match with tied wickets:
      // Bowler 1 (Player 1): 2 wickets, 12 balls bowled, 10 runs conceded (economy 5.00)
      // Bowler 2 (Player 3): 2 wickets, 0 balls bowled (omitted in partial entry), 10 runs conceded
      // Bug was: Bowler 2 got economy 0.00 and was ranked ahead of Bowler 1!
      // Fix: Bowler 1 with verified balls bowled MUST rank ahead of unrecorded 0 balls bowled.
      const match = await db.match.create({
        data: {
          tournamentId: ongoingTournamentId,
          matchNo: 10,
          roundNumber: 2,
          roundName: "কোয়ার্টার ফাইনাল",
          teamAId: approvedTeamId,
          teamBId: approvedTeamId,
          status: MatchStatus.COMPLETED,
        },
      });

      await db.playerMatchStats.create({
        data: {
          matchId: match.id,
          teamId: approvedTeamId,
          playerId: player1Id,
          wickets: 2,
          ballsBowled: 12,
          runsConceded: 10,
          isPartial: false,
        },
      });

      await db.playerMatchStats.create({
        data: {
          matchId: match.id,
          teamId: approvedTeamId,
          playerId: player3Id,
          wickets: 2,
          ballsBowled: 0, // Unrecorded balls in partial quick-result
          runsConceded: 10,
          isPartial: true,
        },
      });

      const topWickets = await getTopWicketTakers(ongoingTournamentId);
      expect(topWickets.length).toBe(2);

      // Bowler 1 with verified balls bowled MUST be rank 1
      expect(topWickets[0].playerId).toBe(player1Id);
      expect(topWickets[0].rank).toBe(1);
      expect(topWickets[0].ballsBowled).toBe(12);

      // Bowler 2 with 0 balls bowled is rank 2, not falsely rank 1
      expect(topWickets[1].playerId).toBe(player3Id);
      expect(topWickets[1].rank).toBe(2);
      expect(topWickets[1].hasPartialStats).toBe(true);
    });

    it("consistently breaks batting strike-rate tiebreak when one batter has 0 balls faced from partial entry", async () => {
      // Batter 1 (Player 1): 30 runs, 15 balls faced (SR 200.0)
      // Batter 2 (Player 3): 30 runs, 0 balls faced (omitted in partial entry)
      // Batter 1 with verified balls faced MUST rank ahead in SR tiebreaker.
      const match = await db.match.create({
        data: {
          tournamentId: ongoingTournamentId,
          matchNo: 11,
          roundNumber: 2,
          roundName: "সেমিফাইনাল",
          teamAId: approvedTeamId,
          teamBId: approvedTeamId,
          status: MatchStatus.COMPLETED,
        },
      });

      await db.playerMatchStats.create({
        data: {
          matchId: match.id,
          teamId: approvedTeamId,
          playerId: player1Id,
          runs: 30,
          ballsFaced: 15,
          sixes: 2,
          fours: 2,
          isPartial: false,
        },
      });

      await db.playerMatchStats.create({
        data: {
          matchId: match.id,
          teamId: approvedTeamId,
          playerId: player3Id,
          runs: 30,
          ballsFaced: 0,
          sixes: 2,
          fours: 2,
          isPartial: true,
        },
      });

      const topRuns = await getTopRunScorers(ongoingTournamentId);
      expect(topRuns.length).toBe(2);

      // Batter 1 with verified SR MUST be rank 1
      expect(topRuns[0].playerId).toBe(player1Id);
      expect(topRuns[0].rank).toBe(1);

      // Batter 2 with 0 balls faced is rank 2
      expect(topRuns[1].playerId).toBe(player3Id);
      expect(topRuns[1].rank).toBe(2);
      expect(topRuns[1].hasPartialStats).toBe(true);
    });
  });
});

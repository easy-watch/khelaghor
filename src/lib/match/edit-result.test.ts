import { describe, it, expect, beforeEach } from "vitest";
import { db } from "@/lib/db";
import { bn } from "@/lib/i18n/bn";
import { MatchStatus, MatchResultType } from "@prisma/client";
import {
  saveQuickResult,
  editMatchResult,
  checkDownstreamLocked,
} from "./quick-result-service";
import { SaveQuickResultInput } from "./quick-result-schema";
import { generateKhelaghorId } from "@/lib/security/khelaghor-id";

describe("Task 2.5: Edit Match Result — Safe Re-Advance / Downstream Lock Guard", () => {
  let organizerUserId: string;
  let nonStaffUserId: string;
  let tournamentId: string;
  let teamAId: string;
  let teamBId: string;
  let teamCId: string;
  let round1MatchId: string;
  let round2MatchId: string;
  let playerA1Id: string;
  let playerA2Id: string;
  let playerB1Id: string;

  beforeEach(async () => {
    // 1. Create organizer and non-staff users
    const organizer = await db.user.create({
      data: {
        name: "কবির হোসেন (আয়োজক)",
        email: `organizer-edit-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    organizerUserId = organizer.id;

    const nonStaff = await db.user.create({
      data: {
        name: "বহিরাগত ইউজার",
        email: `nonstaff-edit-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    nonStaffUserId = nonStaff.id;

    // 2. Create Tournament
    const tournament = await db.tournament.create({
      data: {
        name: "শীতকালীন নকআউট কাপ ২০২৬ - এডিট টেস্ট",
        slug: `edit-cup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        organizerId: organizerUserId,
        venue: "মিরপুর ক্লাব মাঠ",
        rulesJson: {
          schemaVersion: 1,
          playersPerTeam: 9,
          oversPerInnings: 8,
          ballsPerOver: 6,
          maxOversPerBowler: 2,
        },
        staff: {
          create: {
            userId: organizerUserId,
            label: "প্রধান পরিচালক",
            role: "OWNER",
          },
        },
      },
    });
    tournamentId = tournament.id;

    // 3. Create Teams A, B, C
    const teamA = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "মিরপুর টাইগার্স",
        shortName: "TGR",
        themeColor: "#16a34a",
        joinCode: `tgr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        registrationOrder: 1,
      },
    });
    teamAId = teamA.id;

    const teamB = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "ধানমন্ডি ডায়নামাইটস",
        shortName: "DYN",
        themeColor: "#2563eb",
        joinCode: `dyn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        registrationOrder: 2,
      },
    });
    teamBId = teamB.id;

    const teamC = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "গুলশান কিংস",
        shortName: "GLS",
        themeColor: "#dc2626",
        joinCode: `gls-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        registrationOrder: 3,
      },
    });
    teamCId = teamC.id;

    // 4. Create Players
    let testSeq = Date.now() % 100000000 + Math.floor(Math.random() * 100000);
    const pA1 = await db.player.create({
      data: {
        name: "তামিম ইকবাল",
        khelaghorId: generateKhelaghorId(testSeq++),
        playingRole: "BATTER",
      },
    });
    playerA1Id = pA1.id;
    await db.squadMember.create({
      data: {
        tournamentId,
        teamId: teamAId,
        playerId: playerA1Id,
        isCaptain: true,
      },
    });

    const pA2 = await db.player.create({
      data: {
        name: "মোস্তাফিজুর রহমান",
        khelaghorId: generateKhelaghorId(testSeq++),
        playingRole: "BOWLER",
      },
    });
    playerA2Id = pA2.id;
    await db.squadMember.create({
      data: {
        tournamentId,
        teamId: teamAId,
        playerId: playerA2Id,
      },
    });

    const pB1 = await db.player.create({
      data: {
        name: "সাকিব আল হাসান",
        khelaghorId: generateKhelaghorId(testSeq++),
        playingRole: "ALL_ROUNDER",
      },
    });
    playerB1Id = pB1.id;
    await db.squadMember.create({
      data: {
        tournamentId,
        teamId: teamBId,
        playerId: playerB1Id,
        isCaptain: true,
      },
    });

    // 5. Create Round 2 Match (Next Round slot)
    const r2Match = await db.match.create({
      data: {
        tournamentId,
        matchNo: 2,
        roundNumber: 2,
        roundName: "সেমিফাইনাল",
        status: MatchStatus.SCHEDULED,
        teamBId: teamCId,
      },
    });
    round2MatchId = r2Match.id;

    // 6. Create Round 1 Match linked to Round 2 Match via nextMatchId / nextMatchSlot
    const r1Match = await db.match.create({
      data: {
        tournamentId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        teamAId,
        teamBId,
        nextMatchId: round2MatchId,
        nextMatchSlot: "A",
        status: MatchStatus.SCHEDULED,
      },
    });
    round1MatchId = r1Match.id;
  });

  describe("1. Editing Winner Before Next Round Starts (Safe Re-Advance)", () => {
    it("edits winner before next round starts, updating winner, elimination flags, and nextMatch slot cleanly", async () => {
      // Step 1: Save initial result where Team A wins
      const initialPayload: SaveQuickResultInput = {
        firstBattingTeamId: teamAId,
        innings1: {
          battingTeamId: teamAId,
          bowlingTeamId: teamBId,
          runs: 82,
          wickets: 3,
          overs: "8.0",
        },
        innings2: {
          battingTeamId: teamBId,
          bowlingTeamId: teamAId,
          runs: 65,
          wickets: 7,
          overs: "8.0",
        },
        winnerTeamId: teamAId,
        resultType: "BY_RUNS",
        marginRuns: 17,
        momPlayerId: playerA1Id,
        playerStats: [
          {
            playerId: playerA1Id,
            teamId: teamAId,
            runs: 45,
            ballsFaced: 24,
            fours: 4,
            sixes: 2,
            isOut: false,
          },
        ],
      };

      const saveRes = await saveQuickResult({
        tournamentId,
        matchId: round1MatchId,
        input: initialPayload,
        userId: organizerUserId,
      });

      expect(saveRes.match.status).toBe(MatchStatus.COMPLETED);
      expect(saveRes.match.winnerTeamId).toBe(teamAId);
      expect(saveRes.match.ogVersion).toBe(1);

      // Verify Round 2 match slot A was populated with Team A
      let r2MatchDb = await db.match.findUnique({ where: { id: round2MatchId } });
      expect(r2MatchDb?.teamAId).toBe(teamAId);

      // Verify elimination
      let teamADb = await db.tournamentTeam.findUnique({ where: { id: teamAId } });
      let teamBDb = await db.tournamentTeam.findUnique({ where: { id: teamBId } });
      expect(teamADb?.isEliminated).toBe(false);
      expect(teamBDb?.isEliminated).toBe(true);

      // Step 2: Organizer EDITS the result — Team B actually won by 2 wickets
      const editedPayload: SaveQuickResultInput = {
        firstBattingTeamId: teamAId,
        innings1: {
          battingTeamId: teamAId,
          bowlingTeamId: teamBId,
          runs: 82,
          wickets: 3,
          overs: "8.0",
        },
        innings2: {
          battingTeamId: teamBId,
          bowlingTeamId: teamAId,
          runs: 86,
          wickets: 6,
          overs: "7.4",
        },
        winnerTeamId: teamBId,
        resultType: "BY_WICKETS",
        marginWickets: 2,
        momPlayerId: playerB1Id,
        playerStats: [
          {
            playerId: playerB1Id,
            teamId: teamBId,
            runs: 50,
            ballsFaced: 28,
            fours: 5,
            sixes: 3,
            isOut: false,
            wickets: 2,
            oversBowled: "2.0",
            runsConceded: 18,
          },
        ],
      };

      const editRes = await editMatchResult({
        tournamentId,
        matchId: round1MatchId,
        input: editedPayload,
        userId: organizerUserId,
      });

      // Verify Match updated to Team B
      expect(editRes.match.winnerTeamId).toBe(teamBId);
      expect(editRes.match.resultType).toBe(MatchResultType.BY_WICKETS);
      expect(editRes.match.marginWickets).toBe(2);
      expect(editRes.match.momPlayerId).toBe(playerB1Id);

      // Done Criteria (c): ogVersion incremented
      expect(editRes.match.ogVersion).toBe(2);
      expect(editRes.match.ogImageUrl).toBeNull();

      // Verify elimination flipped cleanly: Team A is now eliminated, Team B is active
      teamADb = await db.tournamentTeam.findUnique({ where: { id: teamAId } });
      teamBDb = await db.tournamentTeam.findUnique({ where: { id: teamBId } });
      expect(teamADb?.isEliminated).toBe(true);
      expect(teamBDb?.isEliminated).toBe(false);

      // Verify Downstream Round 2 match slot A was safely re-advanced with Team B
      r2MatchDb = await db.match.findUnique({ where: { id: round2MatchId } });
      expect(r2MatchDb?.teamAId).toBe(teamBId);
    }, 25000);
  });

  describe("2. Downstream Lock Guard (Next Round LIVE or COMPLETED)", () => {
    it("strictly blocks winner change once downstream next-round match is LIVE with clear Bangla error", async () => {
      // Initial save: Team A won
      await saveQuickResult({
        tournamentId,
        matchId: round1MatchId,
        input: {
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 70, wickets: 4, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 8, overs: "8.0" },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: 20,
          playerStats: [],
        },
        userId: organizerUserId,
      });

      // Advance downstream match to LIVE
      await db.match.update({
        where: { id: round2MatchId },
        data: {
          teamAId,
          status: MatchStatus.LIVE,
        },
      });

      // Check helper reports locked
      const lockCheck = await checkDownstreamLocked({
        id: round1MatchId,
        tournamentId,
        roundNumber: 1,
        winnerTeamId: teamAId,
        nextMatchId: round2MatchId,
      });
      expect(lockCheck.locked).toBe(true);
      expect(lockCheck.lockedMatch?.id).toBe(round2MatchId);

      // Attempt to change winner to Team B -> MUST BE BLOCKED
      await expect(
        editMatchResult({
          tournamentId,
          matchId: round1MatchId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 70, wickets: 4, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 75, wickets: 3, overs: "7.2" },
            winnerTeamId: teamBId,
            resultType: "BY_WICKETS",
            marginWickets: 5,
            playerStats: [],
          },
          userId: organizerUserId,
        })
      ).rejects.toThrow(bn.quickResult.downstreamMatchStarted);

      // Verify Round 1 winner is still Team A
      const r1Db = await db.match.findUnique({ where: { id: round1MatchId } });
      expect(r1Db?.winnerTeamId).toBe(teamAId);
    });

    it("strictly blocks winner change once downstream match is COMPLETED", async () => {
      // Initial save: Team A won
      await saveQuickResult({
        tournamentId,
        matchId: round1MatchId,
        input: {
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 70, wickets: 4, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 8, overs: "8.0" },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: 20,
          playerStats: [],
        },
        userId: organizerUserId,
      });

      // Mark downstream match as COMPLETED
      await db.match.update({
        where: { id: round2MatchId },
        data: {
          teamAId,
          status: MatchStatus.COMPLETED,
        },
      });

      // Attempt to change winner to Team B -> MUST BE BLOCKED
      await expect(
        editMatchResult({
          tournamentId,
          matchId: round1MatchId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 70, wickets: 4, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 75, wickets: 3, overs: "7.2" },
            winnerTeamId: teamBId,
            resultType: "BY_WICKETS",
            marginWickets: 5,
            playerStats: [],
          },
          userId: organizerUserId,
        })
      ).rejects.toThrow(bn.quickResult.downstreamMatchStarted);
    });

    it("permits stat, runs, and MoM corrections even when downstream match is LIVE (winner unchanged)", async () => {
      // Initial save: Team A won
      await saveQuickResult({
        tournamentId,
        matchId: round1MatchId,
        input: {
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 70, wickets: 4, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 8, overs: "8.0" },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: 20,
          momPlayerId: playerA1Id,
          playerStats: [
            { playerId: playerA1Id, teamId: teamAId, runs: 30, ballsFaced: 15, fours: 3, sixes: 1, isOut: true },
          ],
        },
        userId: organizerUserId,
      });

      // Advance downstream match to LIVE
      await db.match.update({
        where: { id: round2MatchId },
        data: {
          teamAId,
          status: MatchStatus.LIVE,
        },
      });

      // Organizer corrects a typo in batter runs (30 -> 42) and adds bowler wickets without changing winner
      const editRes = await editMatchResult({
        tournamentId,
        matchId: round1MatchId,
        input: {
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 82, wickets: 4, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 8, overs: "8.0" },
          winnerTeamId: teamAId, // Winner is unchanged!
          resultType: "BY_RUNS",
          marginRuns: 32,
          momPlayerId: playerA2Id, // MoM corrected
          playerStats: [
            { playerId: playerA1Id, teamId: teamAId, runs: 42, ballsFaced: 20, fours: 4, sixes: 2, isOut: true },
            { playerId: playerA2Id, teamId: teamAId, runs: 10, ballsFaced: 5, fours: 1, sixes: 0, isOut: false, wickets: 3, oversBowled: "2.0", runsConceded: 12 },
          ],
        },
        userId: organizerUserId,
      });

      // Must succeed!
      expect(editRes.match.winnerTeamId).toBe(teamAId);
      expect(editRes.match.marginRuns).toBe(32);
      expect(editRes.match.momPlayerId).toBe(playerA2Id);
      expect(editRes.match.ogVersion).toBe(2);

      // Verify stats updated in DB
      const statsDb = await db.playerMatchStats.findMany({ where: { matchId: round1MatchId } });
      expect(statsDb.length).toBe(2);
      const a1Stat = statsDb.find((s) => s.playerId === playerA1Id);
      expect(a1Stat?.runs).toBe(42);
    });
  });

  describe("3. Round-by-Round Mode Re-Advance (No nextMatchId Pointer)", () => {
    it("updates higher-round scheduled match when winner changes in Round-by-Round mode", async () => {
      // Create independent Round 1 match without nextMatchId
      const r1IndMatch = await db.match.create({
        data: {
          tournamentId,
          matchNo: 10,
          roundNumber: 1,
          roundName: "১ম রাউন্ড",
          teamAId,
          teamBId,
          status: MatchStatus.SCHEDULED,
        },
      });

      // Initial result: Team A wins
      await saveQuickResult({
        tournamentId,
        matchId: r1IndMatch.id,
        input: {
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 90, wickets: 2, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 70, wickets: 6, overs: "8.0" },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: 20,
          playerStats: [],
        },
        userId: organizerUserId,
      });

      // Organizer generated Round 2 match (Task 2.3 progression) with Team A vs Team C
      const r2IndMatch = await db.match.create({
        data: {
          tournamentId,
          matchNo: 11,
          roundNumber: 2,
          roundName: "২য় রাউন্ড",
          teamAId, // Team A placed here
          teamBId: teamCId,
          status: MatchStatus.SCHEDULED,
        },
      });

      // Now edit Round 1: Team B won
      await editMatchResult({
        tournamentId,
        matchId: r1IndMatch.id,
        input: {
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 90, wickets: 2, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 94, wickets: 4, overs: "7.3" },
          winnerTeamId: teamBId,
          resultType: "BY_WICKETS",
          marginWickets: 4,
          playerStats: [],
        },
        userId: organizerUserId,
      });

      // Verify Round 2 match was re-advanced with Team B replacing Team A
      const r2Updated = await db.match.findUnique({ where: { id: r2IndMatch.id } });
      expect(r2Updated?.teamAId).toBe(teamBId);
      expect(r2Updated?.teamBId).toBe(teamCId);
    });

    it("updates downstream BYE match and clears stale luckyLoserRound when Round 1 winner is edited", async () => {
      const r1Match = await db.match.create({
        data: {
          tournamentId,
          matchNo: 12,
          roundNumber: 1,
          roundName: "১ম রাউন্ড",
          teamAId,
          teamBId,
          status: MatchStatus.SCHEDULED,
        },
      });

      // Team A wins initially
      await saveQuickResult({
        tournamentId,
        matchId: r1Match.id,
        input: {
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 80, wickets: 3, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 60, wickets: 7, overs: "8.0" },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: 20,
          playerStats: [],
        },
        userId: organizerUserId,
      });

      // Suppose Team A received a BYE in Round 2 (and Team B was marked luckyLoserRound=2 before Round 2 matches ran)
      const r2ByeMatch = await db.match.create({
        data: {
          tournamentId,
          matchNo: 13,
          roundNumber: 2,
          roundName: "২য় রাউন্ড",
          isBye: true,
          status: MatchStatus.COMPLETED,
          resultType: MatchResultType.BYE,
          teamAId,
          teamASource: "দল এ",
          teamBId: null,
          teamBSource: "বাই",
          winnerTeamId: teamAId,
        },
      });

      await db.tournamentTeam.update({
        where: { id: teamBId },
        data: { luckyLoserRound: 2, isEliminated: false },
      });

      // Edit Round 1 so Team B is now the winner
      await editMatchResult({
        tournamentId,
        matchId: r1Match.id,
        input: {
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 80, wickets: 3, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 82, wickets: 4, overs: "7.5" },
          winnerTeamId: teamBId,
          resultType: "BY_WICKETS",
          marginWickets: 4,
          playerStats: [],
        },
        userId: organizerUserId,
      });

      const updatedBye = await db.match.findUnique({ where: { id: r2ByeMatch.id } });
      expect(updatedBye?.teamAId).toBe(teamBId);
      expect(updatedBye?.winnerTeamId).toBe(teamBId);

      const teamADb = await db.tournamentTeam.findUnique({ where: { id: teamAId } });
      const teamBDb = await db.tournamentTeam.findUnique({ where: { id: teamBId } });
      expect(teamADb?.isEliminated).toBe(true);
      expect(teamBDb?.isEliminated).toBe(false);
      expect(teamBDb?.luckyLoserRound).toBeNull();
    });
  });

  describe("4. ogVersion Increments and ogImageUrl Clearance", () => {
    it("bumps ogVersion on each edit and clears stale ogImageUrl", async () => {
      // Save initial result
      const save1 = await saveQuickResult({
        tournamentId,
        matchId: round1MatchId,
        input: {
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 60, wickets: 5, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 45, wickets: 8, overs: "8.0" },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: 15,
          playerStats: [],
        },
        userId: organizerUserId,
      });
      expect(save1.match.ogVersion).toBe(1);

      // Simulate client uploaded a card to R2
      await db.match.update({
        where: { id: round1MatchId },
        data: { ogImageUrl: "https://r2.khelaghor.test/cards/match-1-v1.webp" },
      });

      // Edit 1: change margin
      const edit1 = await editMatchResult({
        tournamentId,
        matchId: round1MatchId,
        input: {
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 65, wickets: 5, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 45, wickets: 8, overs: "8.0" },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: 20,
          playerStats: [],
        },
        userId: organizerUserId,
      });
      expect(edit1.match.ogVersion).toBe(2);
      expect(edit1.match.ogImageUrl).toBeNull();

      // Simulate another upload
      await db.match.update({
        where: { id: round1MatchId },
        data: { ogImageUrl: "https://r2.khelaghor.test/cards/match-1-v2.webp" },
      });

      // Edit 2: update scores
      const edit2 = await editMatchResult({
        tournamentId,
        matchId: round1MatchId,
        input: {
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 70, wickets: 5, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 45, wickets: 8, overs: "8.0" },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: 25,
          playerStats: [],
        },
        userId: organizerUserId,
      });
      expect(edit2.match.ogVersion).toBe(3);
      expect(edit2.match.ogImageUrl).toBeNull();
    });
  });

  describe("5. Authorization Guard", () => {
    it("rejects unauthorized non-staff user on editMatchResult with 403", async () => {
      await expect(
        editMatchResult({
          tournamentId,
          matchId: round1MatchId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 50, wickets: 5, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 40, wickets: 8, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
            playerStats: [],
          },
          userId: nonStaffUserId,
        })
      ).rejects.toThrow();
    });
  });

  describe("6. Batch 3: Safe Edit & Optimistic Concurrency Guard", () => {
    it("protects against conflicting or stale concurrent edits via expectedOgVersion", async () => {
      // 1. Initial save of match result -> ogVersion becomes 1
      const initialRes = await saveQuickResult({
        tournamentId,
        matchId: round1MatchId,
        input: {
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 60, wickets: 3, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 45, wickets: 6, overs: "8.0" },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: 15,
          playerStats: [],
        },
        userId: organizerUserId,
      });
      expect(initialRes.match.ogVersion).toBe(1);

      // 2. First organizer successfully edits with matching expectedOgVersion: 1 -> bumps ogVersion to 2
      const firstEditRes = await editMatchResult({
        tournamentId,
        matchId: round1MatchId,
        input: {
          expectedOgVersion: 1,
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 62, wickets: 3, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 45, wickets: 6, overs: "8.0" },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: 17,
          playerStats: [],
        },
        userId: organizerUserId,
      });
      expect(firstEditRes.match.ogVersion).toBe(2);

      // 3. Second organizer (who had stale tab open at expectedOgVersion: 1) tries to submit edit -> REJECTED with 409
      await expect(
        editMatchResult({
          tournamentId,
          matchId: round1MatchId,
          input: {
            expectedOgVersion: 1, // Stale!
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 65, wickets: 3, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 45, wickets: 6, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 20,
            playerStats: [],
          },
          userId: organizerUserId,
        })
      ).rejects.toMatchObject({
        status: 409,
        code: "CONCURRENT_MODIFICATION",
        message: bn.quickResult.concurrentEditConflict,
      });

      // 4. After refreshing tab to expectedOgVersion: 2, second edit succeeds and bumps ogVersion to 3
      const refreshedEditRes = await editMatchResult({
        tournamentId,
        matchId: round1MatchId,
        input: {
          expectedOgVersion: 2,
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 65, wickets: 3, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 45, wickets: 6, overs: "8.0" },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: 20,
          playerStats: [],
        },
        userId: organizerUserId,
      });
      expect(refreshedEditRes.match.ogVersion).toBe(3);
    });
  });
});

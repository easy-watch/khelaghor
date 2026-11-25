import { describe, it, expect, beforeEach } from "vitest";
import { db } from "@/lib/db";
import { bn } from "@/lib/i18n/bn";
import { MatchStatus, MatchResultType } from "@prisma/client";
import {
  calculateImpactPoints,
  autoSuggestMoM,
} from "@/lib/cricket/mom-suggest";
import {
  addInlinePlayer,
  saveQuickResult,
} from "./quick-result-service";
import { submitCaptainSquad } from "@/lib/team/team-service";
import { parseKhelaghorId } from "@/lib/security/khelaghor-id";

describe("Task 2.4: Quick Result Entry, Inline Match-Day Player Add & Auto-Suggest MoM", () => {
  let organizerUserId: string;
  let nonStaffUserId: string;
  let tournamentId: string;
  let teamAId: string;
  let teamBId: string;
  let matchId: string;
  let joinCodeA: string;
  let joinCodeB: string;

  beforeEach(async () => {
    // 1. Create organizer and non-staff users
    const organizer = await db.user.create({
      data: {
        name: "কবির হোসেন (আয়োজক)",
        email: `organizer-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    organizerUserId = organizer.id;

    const nonStaff = await db.user.create({
      data: {
        name: "বহিরাগত ইউজার",
        email: `nonstaff-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    nonStaffUserId = nonStaff.id;

    // 2. Create Pure Knockout Tournament (default 9 players, 8 overs)
    const tournament = await db.tournament.create({
      data: {
        name: "শীতকালীন নকআউট কাপ ২০২৬",
        slug: `winter-cup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
            role: "OWNER",
            label: "প্রধান আয়োজক",
          },
        },
      },
    });
    tournamentId = tournament.id;

    // 3. Create Team A and Team B with 0 players in their squad (Zero-Squad reality)
    joinCodeA = `team-a-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    joinCodeB = `team-b-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

    const teamA = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "মিরপুর টাইটান্স",
        shortName: "MIR",
        joinCode: joinCodeA,
        registrationOrder: 1,
        squadLocked: false,
        isEliminated: false,
      },
    });
    teamAId = teamA.id;

    const teamB = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "ধানমন্ডি কিংস",
        shortName: "DMD",
        joinCode: joinCodeB,
        registrationOrder: 2,
        squadLocked: false,
        isEliminated: false,
      },
    });
    teamBId = teamB.id;

    // 4. Create Match 1 between Team A and Team B
    const match = await db.match.create({
      data: {
        tournamentId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        teamAId,
        teamBId,
        status: MatchStatus.SCHEDULED,
      },
    });
    matchId = match.id;
  });

  describe("1. Auto-Suggest MoM & Impact Points Formula", () => {
    it("accurately calculates impact points using the official formula", () => {
      // Formula: (runs * 1) + (fours * 1) + (sixes * 2) + (wickets * 20) + ((catches + runOuts + stumpings) * 10) + (winningTeamBonus ? 5 : 0)
      // Player 1: 42 runs, 3 fours, 2 sixes, 0 wickets, 1 catch, winning team
      // points = 42*1 + 3*1 + 2*2 + 0*20 + 1*10 + 5 = 42 + 3 + 4 + 10 + 5 = 64
      const p1Points = calculateImpactPoints(
        { runs: 42, fours: 3, sixes: 2, catches: 1 },
        true
      );
      expect(p1Points).toBe(64);

      // Player 2: 3 wickets, 12 runs conceded, losing team
      // points = 3*20 + 0 = 60
      const p2Points = calculateImpactPoints({ wickets: 3, runsConceded: 12 }, false);
      expect(p2Points).toBe(60);

      // Player 3: 20 runs, 2 wickets, winning team
      // points = 20*1 + 2*20 + 5 = 20 + 40 + 5 = 65
      const p3Points = calculateImpactPoints({ runs: 20, wickets: 2 }, true);
      expect(p3Points).toBe(65);
    });

    it("highlights accurate top-3 MoM suggestions in sorted order", () => {
      const candidates = [
        {
          playerId: "p1",
          playerName: "রাকিবুল হাসান",
          teamId: teamAId,
          runs: 45,
          fours: 4,
          sixes: 2, // 45 + 4 + 4 + 5 = 58
        },
        {
          playerId: "p2",
          playerName: "তানভীর আহমেদ",
          teamId: teamAId,
          wickets: 3, // 3 * 20 + 5 = 65
        },
        {
          playerId: "p3",
          playerName: "সাকিব চৌধুরী",
          teamId: teamBId,
          runs: 35, // 35 (losing team: 35)
        },
        {
          playerId: "p4",
          playerName: "মাহমুদ আলী",
          teamId: teamBId,
          runs: 10,
          wickets: 1, // 10 + 20 = 30
        },
      ];

      const suggestions = autoSuggestMoM(candidates, teamAId, 3);
      expect(suggestions).toHaveLength(3);
      // Top 1: Tanvir (65 pts)
      expect(suggestions[0].playerId).toBe("p2");
      expect(suggestions[0].impactPoints).toBe(65);
      // Top 2: Rakibul (58 pts)
      expect(suggestions[1].playerId).toBe("p1");
      expect(suggestions[1].impactPoints).toBe(58);
      // Top 3: Sakib (35 pts)
      expect(suggestions[2].playerId).toBe("p3");
      expect(suggestions[2].impactPoints).toBe(35);
    });
  });

  describe("2. Match-Day Inline Player Addition", () => {
    it("creates a shadow player with typable Khelaghor ID and joinedVia: INLINE_MATCH", async () => {
      const inlineMember = await addInlinePlayer({
        tournamentId,
        teamId: teamAId,
        userId: organizerUserId,
        input: {
          name: "মেহরাব হোসেন",
          area: "মিরপুর",
          playingRole: "ALL_ROUNDER",
        },
      });

      expect(inlineMember).toBeDefined();
      expect(inlineMember.joinedVia).toBe("INLINE_MATCH");
      expect(inlineMember.player.name).toBe("মেহরাব হোসেন");
      expect(inlineMember.player.khelaghorId).toMatch(/^KG-\d+[A-Z0-9]$/);
      expect(parseKhelaghorId(inlineMember.player.khelaghorId)).not.toBeNull();

      // Check DB persistence
      const memberInDb = await db.squadMember.findUnique({
        where: { id: inlineMember.id },
        include: { player: true },
      });
      expect(memberInDb).not.toBeNull();
      expect(memberInDb?.player.area).toBe("মিরপুর");
    });

    it("enforces single-tournament player uniqueness rule", async () => {
      // Add player to Team A
      const memberA = await addInlinePlayer({
        tournamentId,
        teamId: teamAId,
        userId: organizerUserId,
        input: {
          name: "শাহিন আলম",
          playingRole: "BATTER",
        },
      });

      // Attempting to add the same player to Team B using their Khelaghor ID must fail
      await expect(
        addInlinePlayer({
          tournamentId,
          teamId: teamBId,
          userId: organizerUserId,
          input: {
            name: "শাহিন আলম",
            khelaghorId: memberA.player.khelaghorId,
          },
        })
      ).rejects.toThrow("এই খেলোয়াড় ইতিমধ্যেই টুর্নামেন্টের কোনো দলে নিবন্ধিত আছেন।");
    });

    it("enforces squad cap rules based on tournament rulesJson", async () => {
      // Create a test tournament with playersPerTeam = 3
      const cappedTournament = await db.tournament.create({
        data: {
          name: "৩ জনের ট্রায়াল কাপ",
          slug: `cap-cup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          organizerId: organizerUserId,
          rulesJson: {
            schemaVersion: 1,
            playersPerTeam: 3,
            oversPerInnings: 4,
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

      const cappedTeam = await db.tournamentTeam.create({
        data: {
          tournamentId: cappedTournament.id,
          name: "ছোট দল",
          shortName: "SML",
          joinCode: `small-${Date.now()}`,
        },
      });

      // Add 3 players to cappedTeam (reaching the squad cap)
      for (let i = 1; i <= 3; i++) {
        await addInlinePlayer({
          tournamentId: cappedTournament.id,
          teamId: cappedTeam.id,
          userId: organizerUserId,
          input: {
            name: `খেলোয়াড় ${i}`,
            playingRole: "ALL_ROUNDER",
          },
        });
      }

      // Attempting to add a 4th player must be rejected with SQUAD_CAP_EXCEEDED
      await expect(
        addInlinePlayer({
          tournamentId: cappedTournament.id,
          teamId: cappedTeam.id,
          userId: organizerUserId,
          input: {
            name: "৪র্থ অতিরিক্ত খেলোয়াড়",
            playingRole: "ALL_ROUNDER",
          },
        })
      ).rejects.toThrow(/সর্বোচ্চ খেলোয়াড় সীমা পূর্ণ হয়েছে/);
    }, 15000);

    it("rejects non-staff user with 403 on inline player add", async () => {
      await expect(
        addInlinePlayer({
          tournamentId,
          teamId: teamAId,
          userId: nonStaffUserId,
          input: {
            name: "অননুমোদিত খেলোয়াড়",
          },
        })
      ).rejects.toThrow();
    });
  });

  describe("3. Save Quick Result & Meeting All Done Criteria", () => {
    it(
      "saves a Quick Result for teams with 0 pre-registered players via Inline Add, writes InningsSummary + PlayerMatchStats, auto-suggests MoM, locks Captain Links, and marks loser eliminated",
      async () => {
      // 1. Verify initially both teams have 0 players
      const squadACount = await db.squadMember.count({ where: { teamId: teamAId } });
      const squadBCount = await db.squadMember.count({ where: { teamId: teamBId } });
      expect(squadACount).toBe(0);
      expect(squadBCount).toBe(0);

      // 2. Add inline walk-in players during match day
      const playerA1 = await addInlinePlayer({
        tournamentId,
        teamId: teamAId,
        userId: organizerUserId,
        input: {
          name: "রাকিবুল হাসান",
          playingRole: "BATTER",
        },
      });

      const playerA2 = await addInlinePlayer({
        tournamentId,
        teamId: teamAId,
        userId: organizerUserId,
        input: {
          name: "তানভীর আহমেদ",
          playingRole: "BOWLER",
        },
      });

      const playerB1 = await addInlinePlayer({
        tournamentId,
        teamId: teamBId,
        userId: organizerUserId,
        input: {
          name: "সাকিব চৌধুরী",
          playingRole: "ALL_ROUNDER",
        },
      });

      // 3. Save Quick Result:
      // Team A batted 1st: 84/4 in 8 overs
      // Team B chased: 65/6 in 8 overs
      // Team A won by 19 runs (BY_RUNS)
      const saveResult = await saveQuickResult({
        tournamentId,
        matchId,
        userId: organizerUserId,
        input: {
          firstBattingTeamId: teamAId,
          innings1: {
            battingTeamId: teamAId,
            bowlingTeamId: teamBId,
            runs: 84,
            wickets: 4,
            overs: "8.0",
          },
          innings2: {
            battingTeamId: teamBId,
            bowlingTeamId: teamAId,
            runs: 65,
            wickets: 6,
            overs: "8.0",
          },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: 19,
          playerStats: [
            {
              playerId: playerA1.player.id,
              teamId: teamAId,
              runs: 48,
              ballsFaced: 26,
              fours: 4,
              sixes: 3,
            },
            {
              playerId: playerA2.player.id,
              teamId: teamAId,
              oversBowled: "2.0",
              runsConceded: 14,
              wickets: 3,
            },
            {
              playerId: playerB1.player.id,
              teamId: teamBId,
              runs: 32,
              ballsFaced: 20,
              fours: 2,
              sixes: 1,
              oversBowled: "2.0",
              runsConceded: 20,
              wickets: 1,
            },
          ],
        },
      });

      expect(saveResult).toBeDefined();
      expect(saveResult.match.status).toBe(MatchStatus.COMPLETED);
      expect(saveResult.match.winnerTeamId).toBe(teamAId);
      expect(saveResult.match.resultType).toBe(MatchResultType.BY_RUNS);
      expect(saveResult.match.marginRuns).toBe(19);

      // Criteria A: InningsSummary records written
      expect(saveResult.innings).toHaveLength(2);
      const inn1 = saveResult.innings.find((i) => i.inningsNo === 1);
      const inn2 = saveResult.innings.find((i) => i.inningsNo === 2);
      expect(inn1?.runs).toBe(84);
      expect(inn1?.wickets).toBe(4);
      expect(inn1?.legalBalls).toBe(48); // 8.0 overs = 48 balls
      expect(inn1?.isCompleted).toBe(true);

      expect(inn2?.runs).toBe(65);
      expect(inn2?.wickets).toBe(6);
      expect(inn2?.legalBalls).toBe(48);
      expect(inn2?.isCompleted).toBe(true);

      // Criteria B: PlayerMatchStats written with isPartial = true
      expect(saveResult.playerStats).toHaveLength(3);
      const statA2 = saveResult.playerStats.find((s) => s.playerId === playerA2.player.id);
      expect(statA2?.isPartial).toBe(true);
      expect(statA2?.wickets).toBe(3);
      expect(statA2?.ballsBowled).toBe(12); // 2 overs = 12 balls
      // 3 wickets * 20 + 5 winning bonus = 65
      expect(statA2?.impactPoints).toBe(65);

      const statA1 = saveResult.playerStats.find((s) => s.playerId === playerA1.player.id);
      // 48 runs + 4 fours + 3*2 sixes + 5 winning bonus = 48 + 4 + 6 + 5 = 63
      expect(statA1?.impactPoints).toBe(63);

      // Criteria C: MatchLineup records created for career match count
      const lineups = await db.matchLineup.findMany({ where: { matchId } });
      expect(lineups.length).toBeGreaterThanOrEqual(3);
      expect(lineups.some((l) => l.playerId === playerA1.player.id)).toBe(true);

      // Criteria D: Auto-Suggest MoM highlights top 3 accurately
      expect(saveResult.suggestedMoM).toHaveLength(3);
      expect(saveResult.suggestedMoM[0].playerId).toBe(playerA2.player.id);
      expect(saveResult.suggestedMoM[0].impactPoints).toBe(65);
      expect(saveResult.match.momPlayerId).toBe(playerA2.player.id);

      // Criteria E: Captain Squad Links locked for both teams
      const refreshedTeamA = await db.tournamentTeam.findUnique({ where: { id: teamAId } });
      const refreshedTeamB = await db.tournamentTeam.findUnique({ where: { id: teamBId } });
      expect(refreshedTeamA?.squadLocked).toBe(true);
      expect(refreshedTeamB?.squadLocked).toBe(true);

      // Attempting to submit via Captain Squad Link is rejected with SQUAD_LOCKED
      await expect(
        submitCaptainSquad(
          joinCodeA,
          {
            players: [{ name: "দেরিতে আসা খেলোয়াড়", playingRole: "BATTER" }],
          },
          "127.0.0.1"
        )
      ).rejects.toThrow(bn.squad.squadLockedDesc);

      // Criteria F: Losing team marked eliminated, winner stays active
      expect(refreshedTeamB?.isEliminated).toBe(true);
      expect(refreshedTeamA?.isEliminated).toBe(false);

      // Criteria G: Rules snapshot frozen on match
      const refreshedMatch = await db.match.findUnique({ where: { id: matchId } });
      expect(refreshedMatch?.rulesSnapshotJson).not.toBeNull();
    }, 25000);

    it("supports shortened-match allottedOvers / allottedBalls", async () => {
      const inlineP = await addInlinePlayer({
        tournamentId,
        teamId: teamAId,
        userId: organizerUserId,
        input: { name: "বৃষ্টির ম্যাচের ব্যাটার" },
      });

      const res = await saveQuickResult({
        tournamentId,
        matchId,
        userId: organizerUserId,
        input: {
          firstBattingTeamId: teamAId,
          innings1: {
            battingTeamId: teamAId,
            bowlingTeamId: teamBId,
            runs: 45,
            wickets: 3,
            overs: "5.0",
            allottedOvers: "5.0",
          },
          innings2: {
            battingTeamId: teamBId,
            bowlingTeamId: teamAId,
            runs: 46,
            wickets: 2,
            overs: "4.4",
            allottedOvers: "5.0",
          },
          winnerTeamId: teamBId,
          resultType: "BY_WICKETS",
          marginWickets: 6,
          playerStats: [
            {
              playerId: inlineP.player.id,
              teamId: teamAId,
              runs: 30,
              ballsFaced: 18,
            },
          ],
        },
      });

      expect(res.innings[0].allottedBalls).toBe(30); // 5.0 overs * 6 = 30 balls
      expect(res.innings[1].allottedBalls).toBe(30);
      expect(res.match.winnerTeamId).toBe(teamBId);
      expect(res.match.resultType).toBe(MatchResultType.BY_WICKETS);
    });

    it("rejects non-staff user on saveQuickResult with 403", async () => {
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: nonStaffUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: {
              battingTeamId: teamAId,
              bowlingTeamId: teamBId,
              runs: 50,
              wickets: 2,
              overs: 8,
            },
            innings2: {
              battingTeamId: teamBId,
              bowlingTeamId: teamAId,
              runs: 40,
              wickets: 5,
              overs: 8,
            },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
          },
        })
      ).rejects.toThrow();
    });
  });

  describe("4. H6: Bangla Digits, Overs, Wickets/Margin & Knockout Tie Guards", () => {
    it("normalizes Bangla digits (০-৯) across runs, wickets, overs, margins, and player stats", async () => {
      const res = await saveQuickResult({
        tournamentId,
        matchId,
        userId: organizerUserId,
        input: {
          firstBattingTeamId: teamAId,
          innings1: {
            battingTeamId: teamAId,
            bowlingTeamId: teamBId,
            runs: "৯৫" as unknown as number,
            wickets: "৪" as unknown as number,
            overs: "৮.০",
          },
          innings2: {
            battingTeamId: teamBId,
            bowlingTeamId: teamAId,
            runs: "৮০" as unknown as number,
            wickets: "৬" as unknown as number,
            overs: "৭.৪",
          },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: "১৫" as unknown as number,
        },
      });

      expect(res.innings[0].runs).toBe(95);
      expect(res.innings[0].wickets).toBe(4);
      expect(res.innings[0].legalBalls).toBe(48);
      expect(res.innings[1].runs).toBe(80);
      expect(res.innings[1].wickets).toBe(6);
      expect(res.innings[1].legalBalls).toBe(46);
      expect(res.match.marginRuns).toBe(15);
    });

    it("rejects invalid overs ball counts like .6 in 6-ball overs", async () => {
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: {
              battingTeamId: teamAId,
              bowlingTeamId: teamBId,
              runs: 80,
              wickets: 3,
              overs: "7.6",
            },
            innings2: {
              battingTeamId: teamBId,
              bowlingTeamId: teamAId,
              runs: 70,
              wickets: 5,
              overs: "8.0",
            },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
          },
        })
      ).rejects.toThrow("এক ওভারে সর্বোচ্চ 6 বল হতে পারে");
    });

    it("enforces lastManStands-aware max wickets and score/margin consistency", async () => {
      // With default playersPerTeam=9 and lastManStands=true, maxWickets is 9; 10 wickets must fail
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: {
              battingTeamId: teamAId,
              bowlingTeamId: teamBId,
              runs: 80,
              wickets: 10,
              overs: "8.0",
            },
            innings2: {
              battingTeamId: teamBId,
              bowlingTeamId: teamAId,
              runs: 70,
              wickets: 5,
              overs: "8.0",
            },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
          },
        })
      ).rejects.toThrow("সর্বোচ্চ উইকেট সংখ্যা");

      // Score/margin mismatch: 80 vs 70 cannot have marginRuns: 5
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: {
              battingTeamId: teamAId,
              bowlingTeamId: teamBId,
              runs: 80,
              wickets: 4,
              overs: "8.0",
            },
            innings2: {
              battingTeamId: teamBId,
              bowlingTeamId: teamAId,
              runs: 70,
              wickets: 5,
              overs: "8.0",
            },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 5,
          },
        })
      ).rejects.toThrow("রানের ব্যবধান অবশ্যই 10 হতে হবে");
    });

    it("blocks saving unresolved knockout TIE results without a tiebreak winner", async () => {
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: {
              battingTeamId: teamAId,
              bowlingTeamId: teamBId,
              runs: 75,
              wickets: 5,
              overs: "8.0",
            },
            innings2: {
              battingTeamId: teamBId,
              bowlingTeamId: teamAId,
              runs: 75,
              wickets: 6,
              overs: "8.0",
            },
            winnerTeamId: null,
            resultType: "TIE",
          },
        })
      ).rejects.toThrow("নকআউট ম্যাচে টাই ফলাফল সংরক্ষণ করতে সুপার ওভার বা টাইব্রেকার বিজয়ী দল নির্বাচন করুন");
    });

    it("blocks saving knockout ABANDONED results without an assigned winner, and sets status to ABANDONED when winner is provided", async () => {
      const dummyInnings1 = {
        battingTeamId: teamAId,
        bowlingTeamId: teamBId,
        runs: 0,
        wickets: 0,
        overs: "0.0",
      };
      const dummyInnings2 = {
        battingTeamId: teamBId,
        bowlingTeamId: teamAId,
        runs: 0,
        wickets: 0,
        overs: "0.0",
      };

      // 1. Without winner: throws KNOCKOUT_ABANDONED_REQUIRES_WINNER error
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: dummyInnings1,
            innings2: dummyInnings2,
            winnerTeamId: null,
            resultType: "ABANDONED",
          },
        })
      ).rejects.toMatchObject({
        code: "KNOCKOUT_ABANDONED_REQUIRES_WINNER",
        message: "নকআউট ম্যাচে পরিত্যক্ত ফলাফল সংরক্ষণ করতে টস বা কমিটির সিদ্ধান্তের বিজয়ী দল নির্বাচন করুন",
      });

      // 2. With winner selected (e.g. via toss/committee): succeeds and sets MatchStatus.ABANDONED
      const saved = await saveQuickResult({
        tournamentId,
        matchId,
        userId: organizerUserId,
        input: {
          firstBattingTeamId: teamAId,
          innings1: dummyInnings1,
          innings2: dummyInnings2,
          winnerTeamId: teamAId,
          resultType: "ABANDONED",
        },
      });

      expect(saved.match).toBeDefined();
      expect(saved.match.status).toBe(MatchStatus.ABANDONED);
      expect(saved.match.resultType).toBe(MatchResultType.ABANDONED);
      expect(saved.match.winnerTeamId).toBe(teamAId);

      // Verify loser is marked eliminated
      const loserTeam = await db.tournamentTeam.findUnique({ where: { id: teamBId } });
      expect(loserTeam?.isEliminated).toBe(true);
    });
  });

  describe("5. Batch 3: Team, Innings & Player Stats Cross-Validation & Live Match Overwrite Guard", () => {
    let pA: { id: string; player: { id: string; name: string } };
    let pB: { id: string; player: { id: string; name: string } };

    beforeEach(async () => {
      pA = await addInlinePlayer({
        tournamentId,
        teamId: teamAId,
        userId: organizerUserId,
        input: { name: "সাকিব টিম এ", playingRole: "ALL_ROUNDER" },
      });
      pB = await addInlinePlayer({
        tournamentId,
        teamId: teamBId,
        userId: organizerUserId,
        input: { name: "তামিম টিম বি", playingRole: "BATTER" },
      });
    });

    it("rejects invalid or conflicting innings batting/bowling team configurations", async () => {
      // 1. Same team batting and bowling in innings 1
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamAId, runs: 50, wickets: 2, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 40, wickets: 3, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
          },
        })
      ).rejects.toMatchObject({ code: "INVALID_INNINGS_TEAMS" });

      // 2. Non-existent / foreign team in innings
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: "foreign-team-id", bowlingTeamId: teamBId, runs: 50, wickets: 2, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 40, wickets: 3, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
          },
        })
      ).rejects.toMatchObject({ code: "INVALID_INNINGS_TEAMS" });

      // 3. Duplicate batting team (Team A batting in both innings 1 and 2)
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 50, wickets: 2, overs: "8.0" },
            innings2: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 40, wickets: 3, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
          },
        })
      ).rejects.toMatchObject({ code: "INVALID_INNINGS_TEAMS" });

      // 4. firstBattingTeamId mismatch with innings1.battingTeamId
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 2, overs: "8.0" },
            innings2: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 40, wickets: 3, overs: "8.0" },
            winnerTeamId: teamBId,
            resultType: "BY_RUNS",
            marginRuns: 10,
          },
        })
      ).rejects.toMatchObject({ code: "INVALID_BATTING_TEAM" });
    });

    it("rejects player/squad membership inconsistencies, duplicates, and foreign MoM", async () => {
      // 1. Duplicate player stat in payload
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 60, wickets: 2, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 3, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
            playerStats: [
              { playerId: pA.player.id, teamId: teamAId, runs: 20 },
              { playerId: pA.player.id, teamId: teamAId, runs: 15 },
            ],
          },
        })
      ).rejects.toMatchObject({ code: "DUPLICATE_PLAYER_STAT" });

      // 2. Player not enrolled in tournament squad
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 60, wickets: 2, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 3, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
            playerStats: [
              { playerId: "unknown-player-id", teamId: teamAId, runs: 20 },
            ],
          },
        })
      ).rejects.toMatchObject({ code: "PLAYER_NOT_IN_SQUAD" });

      // 3. Team mismatch: pA is enrolled in teamAId, but submitted with teamBId
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 60, wickets: 2, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 3, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
            playerStats: [
              { playerId: pA.player.id, teamId: teamBId, runs: 20 },
            ],
          },
        })
      ).rejects.toMatchObject({ code: "PLAYER_TEAM_MISMATCH" });

      // 4. Invalid MoM player ID (foreign player)
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 60, wickets: 2, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 3, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
            momPlayerId: "random-foreign-id",
          },
        })
      ).rejects.toMatchObject({ code: "INVALID_MOM_PLAYER" });
    });

    it("rejects impossible individual and aggregate batting/bowling statistics", async () => {
      // 1. Boundary runs exceeding total runs (4*4 + 2*6 = 28 runs, but runs: 20)
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 60, wickets: 2, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 3, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
            playerStats: [
              { playerId: pA.player.id, teamId: teamAId, runs: 20, fours: 4, sixes: 2 },
            ],
          },
        })
      ).rejects.toMatchObject({ code: "INVALID_PLAYER_STATS" });

      // 2. Batter runs exceeding team's innings runs (runs: 70 when innings1 is 60)
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 60, wickets: 2, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 3, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
            playerStats: [
              { playerId: pA.player.id, teamId: teamAId, runs: 70 },
            ],
          },
        })
      ).rejects.toMatchObject({ code: "BATTER_RUNS_EXCEED_INNINGS" });

      // 3. Bowler wickets exceeding opposing innings total wickets
      // pB bowls for Team B in Innings 1 (where Team A lost 2 wickets); claiming 4 wickets must fail
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 60, wickets: 2, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 3, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
            playerStats: [
              { playerId: pB.player.id, teamId: teamBId, wickets: 4, oversBowled: "2.0" },
            ],
          },
        })
      ).rejects.toMatchObject({ code: "BOWLER_WICKETS_EXCEED_INNINGS" });

      // 4. Bowler runs conceded exceeding opposing innings runs (runsConceded: 75 when innings1 is 60)
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 60, wickets: 2, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 3, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
            playerStats: [
              { playerId: pB.player.id, teamId: teamBId, wickets: 1, runsConceded: 75, oversBowled: "2.0" },
            ],
          },
        })
      ).rejects.toMatchObject({ code: "BOWLER_RUNS_EXCEED_INNINGS" });

      // 5. Bowler exceeding maxOversPerBowler quota (maxOversPerBowler is 2, bowler bowled 3.0)
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 60, wickets: 2, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 50, wickets: 3, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 10,
            playerStats: [
              { playerId: pB.player.id, teamId: teamBId, wickets: 1, oversBowled: "3.0" },
            ],
          },
        })
      ).rejects.toMatchObject({ code: "BOWLER_QUOTA_EXCEEDED" });
    });

    it("enforces super-over scores tie constraint and succeeds on valid super over", async () => {
      // 1. Rejects SUPER_OVER when main innings runs are not equal
      await expect(
        saveQuickResult({
          tournamentId,
          matchId,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 70, wickets: 4, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 65, wickets: 5, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "SUPER_OVER",
          },
        })
      ).rejects.toMatchObject({
        code: "SUPER_OVER_SCORES_MUST_TIE",
        message: bn.quickResult.superOverScoresMustTie,
      });

      // 2. Succeeds when main scores are tied (70 vs 70) and winner is chosen
      const superOverRes = await saveQuickResult({
        tournamentId,
        matchId,
        userId: organizerUserId,
        input: {
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 70, wickets: 4, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 70, wickets: 5, overs: "8.0" },
          winnerTeamId: teamAId,
          resultType: "SUPER_OVER",
        },
      });

      expect(superOverRes.match.status).toBe(MatchStatus.COMPLETED);
      expect(superOverRes.match.resultType).toBe(MatchResultType.SUPER_OVER);
      expect(superOverRes.match.winnerTeamId).toBe(teamAId);
    });

    it("enforces live match overwrite guard: rejects without confirmOverwriteLive, succeeds and increments scorerEpoch with confirmation", async () => {
      // Create a LIVE match
      const liveMatch = await db.match.create({
        data: {
          tournamentId,
          matchNo: 99,
          roundNumber: 1,
          roundName: "১ম রাউন্ড",
          teamAId,
          teamBId,
          status: MatchStatus.LIVE,
          scorerEpoch: 2,
        },
      });

      // 1. Attempting quick result over LIVE match without confirmOverwriteLive is rejected with 409
      await expect(
        saveQuickResult({
          tournamentId,
          matchId: liveMatch.id,
          userId: organizerUserId,
          input: {
            firstBattingTeamId: teamAId,
            innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 60, wickets: 3, overs: "8.0" },
            innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 45, wickets: 7, overs: "8.0" },
            winnerTeamId: teamAId,
            resultType: "BY_RUNS",
            marginRuns: 15,
          },
        })
      ).rejects.toMatchObject({
        status: 409,
        code: "MATCH_IS_LIVE_CONFIRMATION_REQUIRED",
      });

      // 2. Submitting with confirmOverwriteLive: true succeeds, completes match, and bumps scorerEpoch to 3
      const liveSaved = await saveQuickResult({
        tournamentId,
        matchId: liveMatch.id,
        userId: organizerUserId,
        input: {
          confirmOverwriteLive: true,
          firstBattingTeamId: teamAId,
          innings1: { battingTeamId: teamAId, bowlingTeamId: teamBId, runs: 60, wickets: 3, overs: "8.0" },
          innings2: { battingTeamId: teamBId, bowlingTeamId: teamAId, runs: 45, wickets: 7, overs: "8.0" },
          winnerTeamId: teamAId,
          resultType: "BY_RUNS",
          marginRuns: 15,
        },
      });

      expect(liveSaved.match.status).toBe(MatchStatus.COMPLETED);
      expect(liveSaved.match.winnerTeamId).toBe(teamAId);

      const refreshedDbMatch = await db.match.findUnique({ where: { id: liveMatch.id } });
      expect(refreshedDbMatch?.scorerEpoch).toBe(3); // Incremented from 2 to 3!
    });
  });
});


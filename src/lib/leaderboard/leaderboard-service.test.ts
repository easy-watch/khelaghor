import { describe, it, expect, beforeEach } from "vitest";
import { db } from "@/lib/db";
import { MatchStatus, MatchResultType, PitchType, TournamentFormat } from "@prisma/client";
import { generateKhelaghorId } from "@/lib/security/khelaghor-id";
import {
  getTournamentLeaderboards,
  getTopRunScorers,
  getTopWicketTakers,
  getMostSixesHitters,
  getMostManOfTheMatches,
  LeaderboardServiceError,
} from "./leaderboard-service";

describe("Task 2.6: Tournament Leaderboards (Soft-Delete Safe)", () => {
  let organizerUserId: string;
  let tournamentId: string;
  let tournament2Id: string;
  let teamAId: string;
  let teamBId: string;
  let teamT2Id: string;
  let playerA1Id: string;
  let playerA2Id: string;
  let playerB1Id: string;
  let playerB2Id: string;
  let playerT2Id: string;
  let match1Id: string;
  let match2Id: string;
  let match3ScheduledId: string;
  let matchT2Id: string;

  // Monotonic sequence counter to guarantee unique Khelaghor IDs across all test cases
  let testSeqCounter = 50000000 + Math.floor(Math.random() * 10000000);

  beforeEach(async () => {
    // 1. Create organizer user
    const organizer = await db.user.create({
      data: {
        name: "আহমেদ উল্লাহ (আয়োজক)",
        email: `org-lead-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    organizerUserId = organizer.id;

    // 2. Create Tournament 1 (Target Tournament)
    const t1 = await db.tournament.create({
      data: {
        name: "বিজয় দিবস নকআউট কাপ ২০২৬",
        slug: `bijoy-cup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        organizerId: organizerUserId,
        venue: "পল্টন ময়দান",
        pitchType: PitchType.SHORT_PITCH,
        format: TournamentFormat.KNOCKOUT,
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
            label: "প্রধান আয়োজক",
            role: "OWNER",
          },
        },
      },
    });
    tournamentId = t1.id;

    // 3. Create Tournament 2 (For Cross-Tournament Leak Isolation Test)
    const t2 = await db.tournament.create({
      data: {
        name: "স্বাধীনতা কাপ ২০২৬ (ভিন্ন টুর্নামেন্ট)",
        slug: `shadhinota-cup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        organizerId: organizerUserId,
        venue: "উত্তরা সেক্টর ৪ মাঠ",
        rulesJson: {
          schemaVersion: 1,
          playersPerTeam: 9,
          oversPerInnings: 8,
          ballsPerOver: 6,
          maxOversPerBowler: 2,
        },
      },
    });
    tournament2Id = t2.id;

    // 4. Create Teams for Tournament 1
    const teamA = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "মিরপুর রয়্যালস",
        shortName: "MRR",
        themeColor: "#16a34a",
        joinCode: `mrr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        registrationOrder: 1,
      },
    });
    teamAId = teamA.id;

    const teamB = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "ধানমন্ডি টাইটান্স",
        shortName: "DNT",
        themeColor: "#2563eb",
        joinCode: `dnt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        registrationOrder: 2,
      },
    });
    teamBId = teamB.id;

    // Team for Tournament 2
    const teamT2 = await db.tournamentTeam.create({
      data: {
        tournamentId: tournament2Id,
        name: "উত্তরা ড্রাগনস (অন্য টুর্নামেন্ট)",
        shortName: "UTD",
        joinCode: `utd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      },
    });
    teamT2Id = teamT2.id;

    // 5. Create Players with Unique Khelaghor IDs
    const pA1 = await db.player.create({
      data: {
        name: "সাকিব আল হাসান",
        khelaghorId: generateKhelaghorId(testSeqCounter++),
        playingRole: "ALL_ROUNDER",
      },
    });
    playerA1Id = pA1.id;
    await db.squadMember.create({
      data: { tournamentId, teamId: teamAId, playerId: playerA1Id, isCaptain: true },
    });

    const pA2 = await db.player.create({
      data: {
        name: "মোস্তাফিজুর রহমান",
        khelaghorId: generateKhelaghorId(testSeqCounter++),
        playingRole: "BOWLER",
      },
    });
    playerA2Id = pA2.id;
    await db.squadMember.create({
      data: { tournamentId, teamId: teamAId, playerId: playerA2Id },
    });

    const pB1 = await db.player.create({
      data: {
        name: "তামিম ইকবাল",
        khelaghorId: generateKhelaghorId(testSeqCounter++),
        playingRole: "BATTER",
      },
    });
    playerB1Id = pB1.id;
    await db.squadMember.create({
      data: { tournamentId, teamId: teamBId, playerId: playerB1Id, isCaptain: true },
    });

    const pB2 = await db.player.create({
      data: {
        name: "মুশফিকুর রহিম",
        khelaghorId: generateKhelaghorId(testSeqCounter++),
        playingRole: "WICKET_KEEPER",
      },
    });
    playerB2Id = pB2.id;
    await db.squadMember.create({
      data: { tournamentId, teamId: teamBId, playerId: playerB2Id },
    });

    // Player in Tournament 2
    const pT2 = await db.player.create({
      data: {
        name: "রুবেল হোসেন (ভিন্ন টুর্নামেন্টের খেলোয়াড়)",
        khelaghorId: generateKhelaghorId(testSeqCounter++),
        playingRole: "BOWLER",
      },
    });
    playerT2Id = pT2.id;
    await db.squadMember.create({
      data: { tournamentId: tournament2Id, teamId: teamT2Id, playerId: playerT2Id },
    });

    // 6. Create Matches
    // Match 1: COMPLETED (Team A won, Player A1 is MoM)
    const m1 = await db.match.create({
      data: {
        tournamentId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        teamAId,
        teamBId,
        status: MatchStatus.COMPLETED,
        winnerTeamId: teamAId,
        resultType: MatchResultType.BY_RUNS,
        marginRuns: 15,
        momPlayerId: playerA1Id,
        completedAt: new Date(),
      },
    });
    match1Id = m1.id;

    // Match 1 Stats:
    // Player A1: 45 runs (25 balls, 4 fours, 2 sixes, NOT OUT), 2 wkts for 14 runs (12 balls / 2.0 ov), impact: 75.0
    await db.playerMatchStats.create({
      data: {
        matchId: match1Id,
        playerId: playerA1Id,
        teamId: teamAId,
        runs: 45,
        ballsFaced: 25,
        fours: 4,
        sixes: 2,
        isOut: false,
        ballsBowled: 12,
        runsConceded: 14,
        wickets: 2,
        maidens: 0,
        impactPoints: 75.0,
      },
    });

    // Player A2: 5 runs (5 balls), 3 wkts for 12 runs (12 balls / 2.0 ov), impact: 65.0
    await db.playerMatchStats.create({
      data: {
        matchId: match1Id,
        playerId: playerA2Id,
        teamId: teamAId,
        runs: 5,
        ballsFaced: 5,
        fours: 0,
        sixes: 0,
        isOut: true,
        ballsBowled: 12,
        runsConceded: 12,
        wickets: 3,
        maidens: 0,
        impactPoints: 65.0,
      },
    });

    // Player B1: 50 runs (20 balls, 3 fours, 4 sixes, OUT), 0 wkts for 20 runs (12 balls / 2.0 ov)
    await db.playerMatchStats.create({
      data: {
        matchId: match1Id,
        playerId: playerB1Id,
        teamId: teamBId,
        runs: 50,
        ballsFaced: 20,
        fours: 3,
        sixes: 4,
        isOut: true,
        ballsBowled: 12,
        runsConceded: 20,
        wickets: 0,
        maidens: 0,
        impactPoints: 55.0,
      },
    });

    // Match 2: COMPLETED (Player A2 is MoM)
    const m2 = await db.match.create({
      data: {
        tournamentId,
        matchNo: 2,
        roundNumber: 2,
        roundName: "সেমিফাইনাল",
        teamAId,
        teamBId,
        status: MatchStatus.COMPLETED,
        winnerTeamId: teamAId,
        resultType: MatchResultType.BY_WICKETS,
        marginWickets: 4,
        momPlayerId: playerA2Id,
        completedAt: new Date(),
      },
    });
    match2Id = m2.id;

    // Match 2 Stats:
    // Player A1: 30 runs (15 balls, 2 fours, 2 sixes, OUT), 1 wkt for 18 runs (12 balls / 2.0 ov)
    await db.playerMatchStats.create({
      data: {
        matchId: match2Id,
        playerId: playerA1Id,
        teamId: teamAId,
        runs: 30,
        ballsFaced: 15,
        fours: 2,
        sixes: 2,
        isOut: true,
        ballsBowled: 12,
        runsConceded: 18,
        wickets: 1,
        maidens: 0,
        impactPoints: 50.0,
      },
    });

    // Player A2: 10 runs (4 balls, 0 fours, 1 six, NOT OUT), 2 wkts for 15 runs (12 balls / 2.0 ov), MoM impact: 70.0
    await db.playerMatchStats.create({
      data: {
        matchId: match2Id,
        playerId: playerA2Id,
        teamId: teamAId,
        runs: 10,
        ballsFaced: 4,
        fours: 0,
        sixes: 1,
        isOut: false,
        ballsBowled: 12,
        runsConceded: 15,
        wickets: 2,
        maidens: 0,
        impactPoints: 70.0,
      },
    });

    // Player B1: 15 runs (10 balls, 1 four, 1 six, OUT)
    await db.playerMatchStats.create({
      data: {
        matchId: match2Id,
        playerId: playerB1Id,
        teamId: teamBId,
        runs: 15,
        ballsFaced: 10,
        fours: 1,
        sixes: 1,
        isOut: true,
        ballsBowled: 6,
        runsConceded: 10,
        wickets: 0,
        maidens: 0,
        impactPoints: 20.0,
      },
    });

    // Player B2: 25 runs (15 balls, 2 fours, 1 six, OUT)
    await db.playerMatchStats.create({
      data: {
        matchId: match2Id,
        playerId: playerB2Id,
        teamId: teamBId,
        runs: 25,
        ballsFaced: 15,
        fours: 2,
        sixes: 1,
        isOut: true,
        ballsBowled: 0,
        runsConceded: 0,
        wickets: 0,
        maidens: 0,
        impactPoints: 25.0,
      },
    });

    // Match 3: SCHEDULED (Not completed yet — should NEVER contribute to stats)
    const m3 = await db.match.create({
      data: {
        tournamentId,
        matchNo: 3,
        roundNumber: 3,
        roundName: "ফাইনাল",
        teamAId,
        teamBId,
        status: MatchStatus.SCHEDULED,
      },
    });
    match3ScheduledId = m3.id;

    // Match in Tournament 2: COMPLETED (Should NEVER leak into Tournament 1)
    const mT2 = await db.match.create({
      data: {
        tournamentId: tournament2Id,
        matchNo: 1,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        status: MatchStatus.COMPLETED,
        completedAt: new Date(),
        momPlayerId: playerT2Id,
      },
    });
    matchT2Id = mT2.id;
    await db.playerMatchStats.create({
      data: {
        matchId: matchT2Id,
        playerId: playerT2Id,
        teamId: teamT2Id,
        runs: 99,
        ballsFaced: 30,
        fours: 8,
        sixes: 8,
        wickets: 5,
        ballsBowled: 12,
        runsConceded: 5,
        impactPoints: 120.0,
      },
    });
  });

  describe("1. Multi-Match Leaderboard Rankings & Stat Accuracy", () => {
    it("accurately computes Top Runs across multiple matches with tiebreakers and Bengali numerals", async () => {
      const topRuns = await getTopRunScorers(tournamentId);

      // Expected standings:
      // Player A1: 45 + 30 = 75 runs (40 balls, SR: 187.5, 4 sixes, 6 fours, HS: 45*) -> Rank 1
      // Player B1: 50 + 15 = 65 runs (30 balls, SR: 216.67, 5 sixes, 4 fours, HS: 50) -> Rank 2
      // Player B2: 25 runs (15 balls, SR: 166.67, 1 six, 2 fours, HS: 25) -> Rank 3
      // Player A2: 5 + 10 = 15 runs (9 balls, SR: 166.67, 1 six, 0 fours, HS: 10*) -> Rank 4
      expect(topRuns.length).toBe(4);

      // Rank 1: Player A1
      expect(topRuns[0].playerId).toBe(playerA1Id);
      expect(topRuns[0].playerName).toBe("সাকিব আল হাসান");
      expect(topRuns[0].rank).toBe(1);
      expect(topRuns[0].formattedRank).toBe("১");
      expect(topRuns[0].runs).toBe(75);
      expect(topRuns[0].formattedRuns).toBe("৭৫");
      expect(topRuns[0].innings).toBe(2);
      expect(topRuns[0].formattedInnings).toBe("২");
      expect(topRuns[0].ballsFaced).toBe(40);
      expect(topRuns[0].formattedBallsFaced).toBe("৪০");
      expect(topRuns[0].strikeRate).toBe(187.5);
      expect(topRuns[0].formattedStrikeRate).toBe("১৮৭.৫০");
      expect(topRuns[0].sixes).toBe(4);
      expect(topRuns[0].formattedSixes).toBe("৪");
      expect(topRuns[0].fours).toBe(6);
      expect(topRuns[0].formattedFours).toBe("৬");
      expect(topRuns[0].highScore).toBe(45);
      expect(topRuns[0].isNotOutHighScore).toBe(true);
      expect(topRuns[0].formattedHighScore).toBe("৪৫*");
      expect(topRuns[0].teamName).toBe("মিরপুর রয়্যালস");

      // Rank 2: Player B1
      expect(topRuns[1].playerId).toBe(playerB1Id);
      expect(topRuns[1].playerName).toBe("তামিম ইকবাল");
      expect(topRuns[1].rank).toBe(2);
      expect(topRuns[1].formattedRank).toBe("২");
      expect(topRuns[1].runs).toBe(65);
      expect(topRuns[1].formattedRuns).toBe("৬৫");
      expect(topRuns[1].sixes).toBe(5);
      expect(topRuns[1].highScore).toBe(50);
      expect(topRuns[1].isNotOutHighScore).toBe(false);
      expect(topRuns[1].formattedHighScore).toBe("৫০");
      expect(topRuns[1].teamName).toBe("ধানমন্ডি টাইটান্স");
    });

    it("accurately computes Top Wickets across multiple matches with economy, best bowling, and tiebreakers", async () => {
      const topWickets = await getTopWicketTakers(tournamentId);

      // Expected standings:
      // Player A2: 3 + 2 = 5 wickets (24 balls / 4.0 ov, 27 runs conceded, econ: 6.75, avg: 5.4, best: 3/12) -> Rank 1
      // Player A1: 2 + 1 = 3 wickets (24 balls / 4.0 ov, 32 runs conceded, econ: 8.0, avg: 10.67, best: 2/14) -> Rank 2
      // Player B1 & B2 took 0 wickets -> Excluded from Top Wickets (> 0 rule)
      expect(topWickets.length).toBe(2);

      // Rank 1: Player A2
      expect(topWickets[0].playerId).toBe(playerA2Id);
      expect(topWickets[0].playerName).toBe("মোস্তাফিজুর রহমান");
      expect(topWickets[0].rank).toBe(1);
      expect(topWickets[0].formattedRank).toBe("১");
      expect(topWickets[0].wickets).toBe(5);
      expect(topWickets[0].formattedWickets).toBe("৫");
      expect(topWickets[0].ballsBowled).toBe(24);
      expect(topWickets[0].overs).toBe("4.0");
      expect(topWickets[0].formattedOvers).toBe("৪.০");
      expect(topWickets[0].runsConceded).toBe(27);
      expect(topWickets[0].formattedRunsConceded).toBe("২৭");
      expect(topWickets[0].economy).toBe(6.75);
      expect(topWickets[0].formattedEconomy).toBe("৬.৭৫");
      expect(topWickets[0].average).toBe(5.4);
      expect(topWickets[0].formattedAverage).toBe("৫.৪০");
      expect(topWickets[0].bestBowling).toBe("3/12");
      expect(topWickets[0].formattedBestBowling).toBe("৩/১২");

      // Rank 2: Player A1
      expect(topWickets[1].playerId).toBe(playerA1Id);
      expect(topWickets[1].rank).toBe(2);
      expect(topWickets[1].formattedRank).toBe("২");
      expect(topWickets[1].wickets).toBe(3);
      expect(topWickets[1].formattedWickets).toBe("৩");
      expect(topWickets[1].overs).toBe("4.0");
      expect(topWickets[1].runsConceded).toBe(32);
      expect(topWickets[1].economy).toBe(8.0);
      expect(topWickets[1].bestBowling).toBe("2/14");
    });

    it("accurately computes Most Sixes leaderboard with tiebreaker by total runs", async () => {
      const mostSixes = await getMostSixesHitters(tournamentId);

      // Standings:
      // Player B1: 4 + 1 = 5 sixes (65 runs) -> Rank 1
      // Player A1: 2 + 2 = 4 sixes (75 runs) -> Rank 2
      // Player B2: 1 six (25 runs) -> Rank 3 (tied in sixes with A2, but B2 scored 25 runs vs A2's 10 runs)
      // Player A2: 1 six (10 runs) -> Rank 4
      expect(mostSixes.length).toBe(4);

      expect(mostSixes[0].playerId).toBe(playerB1Id);
      expect(mostSixes[0].sixes).toBe(5);
      expect(mostSixes[0].formattedSixes).toBe("৫");

      expect(mostSixes[1].playerId).toBe(playerA1Id);
      expect(mostSixes[1].sixes).toBe(4);
      expect(mostSixes[1].formattedSixes).toBe("৪");

      // B2 and A2 both have 1 six, but B2 has 25 runs and A2 has 10 runs
      expect(mostSixes[2].playerId).toBe(playerB2Id);
      expect(mostSixes[2].sixes).toBe(1);
      expect(mostSixes[2].runs).toBe(25);

      expect(mostSixes[3].playerId).toBe(playerA2Id);
      expect(mostSixes[3].sixes).toBe(1);
      expect(mostSixes[3].runs).toBe(15);
    });

    it("accurately computes Most Man of the Match awards with impact points tiebreaker", async () => {
      const mostMom = await getMostManOfTheMatches(tournamentId);

      // Player A1 won MoM in Match 1 (total impact: 75 + 50 = 125.0) -> Rank 1
      // Player A2 won MoM in Match 2 (total impact: 65 + 70 = 135.0) -> Rank 1 or 2 by impact points
      expect(mostMom.length).toBe(2);

      // Both have 1 MoM award, but Player A2 has total impact points 135.0 vs A1's 125.0
      expect(mostMom[0].playerId).toBe(playerA2Id);
      expect(mostMom[0].momCount).toBe(1);
      expect(mostMom[0].formattedMomCount).toBe("১");
      expect(mostMom[0].totalImpactPoints).toBe(135.0);

      expect(mostMom[1].playerId).toBe(playerA1Id);
      expect(mostMom[1].momCount).toBe(1);
      expect(mostMom[1].totalImpactPoints).toBe(125.0);
    });

    it("returns all 4 leaderboards together in getTournamentLeaderboards", async () => {
      const leaderboards = await getTournamentLeaderboards(tournamentId);

      expect(leaderboards.tournamentId).toBe(tournamentId);
      expect(leaderboards.tournamentName).toBe("বিজয় দিবস নকআউট কাপ ২০২৬");
      expect(leaderboards.topRuns.length).toBe(4);
      expect(leaderboards.topWickets.length).toBe(2);
      expect(leaderboards.mostSixes.length).toBe(4);
      expect(leaderboards.mostMom.length).toBe(2);
    });
  });

  describe("2. Soft-Deleted Match Exclusion Proof (Core Acceptance Criteria)", () => {
    it("completely excludes a soft-deleted match from all 4 leaderboards", async () => {
      // Baseline check before soft-delete: Match 2 is included
      const beforeRuns = await getTopRunScorers(tournamentId);
      expect(beforeRuns[0].playerId).toBe(playerA1Id);
      expect(beforeRuns[0].runs).toBe(75); // 45 (M1) + 30 (M2)

      const beforeWickets = await getTopWicketTakers(tournamentId);
      expect(beforeWickets[0].playerId).toBe(playerA2Id);
      expect(beforeWickets[0].wickets).toBe(5); // 3 (M1) + 2 (M2)

      const beforeSixes = await getMostSixesHitters(tournamentId);
      expect(beforeSixes[0].playerId).toBe(playerB1Id);
      expect(beforeSixes[0].sixes).toBe(5); // 4 (M1) + 1 (M2)

      const beforeMom = await getMostManOfTheMatches(tournamentId);
      expect(beforeMom.length).toBe(2); // A2 (M2) and A1 (M1)

      // ACT: Soft-delete Match 2!
      await db.match.update({
        where: { id: match2Id },
        data: { deletedAt: new Date() },
      });

      // ASSERT 1: Top Runs
      // Match 2 is excluded!
      // Player A1 now only has 45 runs (from Match 1)
      // Player B1 now only has 50 runs (from Match 1)
      // Player B2 only played in Match 2 -> NOW COMPLETELY GONE from leaderboard!
      // Player A2 now only has 5 runs (from Match 1)
      // Therefore, Player B1 (50 runs) is now #1, Player A1 (45 runs) is now #2!
      const afterRuns = await getTopRunScorers(tournamentId);
      expect(afterRuns.length).toBe(3); // B2 removed because 0 runs in M1

      expect(afterRuns[0].playerId).toBe(playerB1Id);
      expect(afterRuns[0].rank).toBe(1);
      expect(afterRuns[0].runs).toBe(50);
      expect(afterRuns[0].formattedRuns).toBe("৫০");
      expect(afterRuns[0].innings).toBe(1);

      expect(afterRuns[1].playerId).toBe(playerA1Id);
      expect(afterRuns[1].rank).toBe(2);
      expect(afterRuns[1].runs).toBe(45);
      expect(afterRuns[1].formattedRuns).toBe("৪৫");
      expect(afterRuns[1].innings).toBe(1);

      expect(afterRuns[2].playerId).toBe(playerA2Id);
      expect(afterRuns[2].runs).toBe(5);

      // Verify Player B2 is completely absent
      const b2InRuns = afterRuns.find((p) => p.playerId === playerB2Id);
      expect(b2InRuns).toBeUndefined();

      // ASSERT 2: Top Wickets
      // Player A2 now only has 3 wickets (from Match 1, 2 from M2 excluded)
      // Player A1 now only has 2 wickets (from Match 1, 1 from M2 excluded)
      const afterWickets = await getTopWicketTakers(tournamentId);
      expect(afterWickets.length).toBe(2);

      expect(afterWickets[0].playerId).toBe(playerA2Id);
      expect(afterWickets[0].wickets).toBe(3);
      expect(afterWickets[0].formattedWickets).toBe("৩");
      expect(afterWickets[0].overs).toBe("2.0");

      expect(afterWickets[1].playerId).toBe(playerA1Id);
      expect(afterWickets[1].wickets).toBe(2);
      expect(afterWickets[1].formattedWickets).toBe("২");
      expect(afterWickets[1].overs).toBe("2.0");

      // ASSERT 3: Most Sixes
      // Player B1: 4 sixes (from Match 1, 1 from M2 excluded)
      // Player A1: 2 sixes (from Match 1, 2 from M2 excluded)
      // Player A2 & B2 only hit sixes in Match 2 -> NOW COMPLETELY GONE!
      const afterSixes = await getMostSixesHitters(tournamentId);
      expect(afterSixes.length).toBe(2);

      expect(afterSixes[0].playerId).toBe(playerB1Id);
      expect(afterSixes[0].sixes).toBe(4);
      expect(afterSixes[0].formattedSixes).toBe("৪");

      expect(afterSixes[1].playerId).toBe(playerA1Id);
      expect(afterSixes[1].sixes).toBe(2);
      expect(afterSixes[1].formattedSixes).toBe("২");

      // ASSERT 4: Most Man of the Match
      // Player A2 won MoM in Match 2 -> Since Match 2 is soft-deleted, Player A2's MoM award is GONE!
      // Player A1 won MoM in Match 1 -> Player A1 remains the SOLE MoM recipient!
      const afterMom = await getMostManOfTheMatches(tournamentId);
      expect(afterMom.length).toBe(1);
      expect(afterMom[0].playerId).toBe(playerA1Id);
      expect(afterMom[0].playerName).toBe("সাকিব আল হাসান");
      expect(afterMom[0].momCount).toBe(1);

      // Verify full getTournamentLeaderboards reflects the soft-deletion cleanly
      const allLeaderboards = await getTournamentLeaderboards(tournamentId);
      expect(allLeaderboards.topRuns.length).toBe(3);
      expect(allLeaderboards.topWickets.length).toBe(2);
      expect(allLeaderboards.mostSixes.length).toBe(2);
      expect(allLeaderboards.mostMom.length).toBe(1);
    });
  });

  describe("3. Soft-Deleted Player and Stat Exclusion", () => {
    it("excludes a soft-deleted PlayerMatchStats row", async () => {
      // Find Player A1's stats for Match 1 and soft-delete it
      const a1M1Stat = await db.playerMatchStats.findFirst({
        where: { matchId: match1Id, playerId: playerA1Id },
      });
      expect(a1M1Stat).toBeDefined();

      await db.playerMatchStats.update({
        where: { id: a1M1Stat!.id },
        data: { deletedAt: new Date() },
      });

      // Player A1 now only has 30 runs from Match 2
      const topRuns = await getTopRunScorers(tournamentId);
      const a1Entry = topRuns.find((p) => p.playerId === playerA1Id);
      expect(a1Entry).toBeDefined();
      expect(a1Entry!.runs).toBe(30);
      expect(a1Entry!.innings).toBe(1);
    });

    it("excludes a soft-deleted Player from all leaderboards", async () => {
      // Soft-delete Player B1
      await db.player.update({
        where: { id: playerB1Id },
        data: { deletedAt: new Date() },
      });

      const topRuns = await getTopRunScorers(tournamentId);
      const b1Runs = topRuns.find((p) => p.playerId === playerB1Id);
      expect(b1Runs).toBeUndefined();

      const mostSixes = await getMostSixesHitters(tournamentId);
      const b1Sixes = mostSixes.find((p) => p.playerId === playerB1Id);
      expect(b1Sixes).toBeUndefined();
    });
  });

  describe("4. Edge Cases: Isolation, Non-Completed Matches & Division by Zero", () => {
    it("strictly isolates tournament stats — zero stats leak from Tournament 2", async () => {
      const topRuns = await getTopRunScorers(tournamentId);
      const pT2InRuns = topRuns.find((p) => p.playerId === playerT2Id);
      expect(pT2InRuns).toBeUndefined();

      const topWickets = await getTopWicketTakers(tournamentId);
      const pT2InWkts = topWickets.find((p) => p.playerId === playerT2Id);
      expect(pT2InWkts).toBeUndefined();

      const mostMom = await getMostManOfTheMatches(tournamentId);
      const pT2InMom = mostMom.find((p) => p.playerId === playerT2Id);
      expect(pT2InMom).toBeUndefined();
    });

    it("excludes stats from non-completed matches (SCHEDULED status)", async () => {
      // Even if stats are accidentally created on a SCHEDULED match, they must be excluded
      await db.playerMatchStats.create({
        data: {
          matchId: match3ScheduledId,
          playerId: playerA1Id,
          teamId: teamAId,
          runs: 100,
          ballsFaced: 30,
          sixes: 10,
          wickets: 5,
        },
      });

      const topRuns = await getTopRunScorers(tournamentId);
      const a1 = topRuns.find((p) => p.playerId === playerA1Id);
      // Still 75 runs, NOT 175 runs!
      expect(a1!.runs).toBe(75);
    });

    it("safely guards against division-by-zero for strike rate and economy", async () => {
      // Create a player who faced 0 balls and bowled 0 balls
      const zeroPlayer = await db.player.create({
        data: {
          name: "শূন্য খেলোয়াড়",
          khelaghorId: generateKhelaghorId(testSeqCounter++),
        },
      });

      // Match with 0 balls faced / 0 balls bowled
      const zeroMatch = await db.match.create({
        data: {
          tournamentId,
          matchNo: 99,
          roundNumber: 1,
          roundName: "টেস্ট রাউন্ড",
          status: MatchStatus.COMPLETED,
          completedAt: new Date(),
        },
      });

      await db.playerMatchStats.create({
        data: {
          matchId: zeroMatch.id,
          playerId: zeroPlayer.id,
          teamId: teamAId,
          runs: 0,
          ballsFaced: 0,
          wickets: 0,
          ballsBowled: 0,
          runsConceded: 0,
        },
      });

      const topRuns = await getTopRunScorers(tournamentId);
      // 0 runs -> filtered out from top run scorers
      const zeroRuns = topRuns.find((p) => p.playerId === zeroPlayer.id);
      expect(zeroRuns).toBeUndefined();

      const topWkts = await getTopWicketTakers(tournamentId);
      const zeroWkts = topWkts.find((p) => p.playerId === zeroPlayer.id);
      expect(zeroWkts).toBeUndefined();
    });

    it("throws a 404 LeaderboardServiceError if tournament does not exist or is soft-deleted", async () => {
      await expect(getTournamentLeaderboards("non-existent-id")).rejects.toThrow(
        LeaderboardServiceError
      );

      // Soft-delete Tournament 1
      await db.tournament.update({
        where: { id: tournamentId },
        data: { deletedAt: new Date() },
      });

      await expect(getTournamentLeaderboards(tournamentId)).rejects.toThrow(
        LeaderboardServiceError
      );
    });
  });
});

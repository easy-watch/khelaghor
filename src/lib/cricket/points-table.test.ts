import { describe, it, expect } from "vitest";
import {
  oversToBalls,
  ballsToDecimalOvers,
  oversNotationToDecimal,
  ballsToOvers,
  formatBanglaNrr,
  calculatePointsTable,
  PointsTableRules,
  TeamPointsInput,
  RawMatchData,
} from "./points-table";

describe("ICC Net Run Rate (NRR) & Points Table Engine", () => {
  const defaultRules: PointsTableRules = {
    oversPerInnings: 8,
    ballsPerOver: 6,
    playersPerTeam: 9, // maxWickets = 8 (without LMS)
    lastManStands: false,
    pointsWin: 2,
    pointsTie: 1,
    pointsAbandoned: 1,
    pointsLoss: 0,
  };

  describe("Overs to Deliveries & Decimal Conversion", () => {
    it("converts cricket overs notation to balls accurately", () => {
      expect(oversToBalls("7.3", 6)).toBe(45); // 7*6 + 3 = 45
      expect(oversToBalls(7.3, 6)).toBe(45);
      expect(oversToBalls("8.0", 6)).toBe(48);
      expect(oversToBalls("0.0", 6)).toBe(0);
      expect(oversToBalls("5.5", 6)).toBe(35);
      expect(oversToBalls(null, 6)).toBe(0);
    });

    it("converts total balls to decimal overs accurately", () => {
      expect(ballsToDecimalOvers(45, 6)).toBe(7.5);
      expect(ballsToDecimalOvers(48, 6)).toBe(8.0);
      expect(ballsToDecimalOvers(30, 6)).toBe(5.0);
    });

    it("converts cricket overs notation directly to decimal overs", () => {
      // 7.3 overs = 7 + 3/6 = 7.5 decimal overs
      expect(oversNotationToDecimal("7.3", 6)).toBe(7.5);
      expect(oversNotationToDecimal(7.3, 6)).toBe(7.5);
      // 4.2 overs = 4 + 2/6 = 4.3333...
      expect(oversNotationToDecimal("4.2", 6)).toBeCloseTo(4.3333, 3);
    });

    it("converts balls back to cricket overs string notation", () => {
      expect(ballsToOvers(45, 6)).toBe("7.3");
      expect(ballsToOvers(48, 6)).toBe("8.0");
      expect(ballsToOvers(26, 6)).toBe("4.2");
    });

    it("formats signed NRR into crisp Bengali numerals", () => {
      expect(formatBanglaNrr(0.75)).toBe("+০.৭৫০");
      expect(formatBanglaNrr(-1.25)).toBe("-১.২৫০");
      expect(formatBanglaNrr(0.0)).toBe("০.০০০");
    });
  });

  describe("Official ICC All-Out Invariant", () => {
    it("counts full innings quota (8.0 overs) when a team is bowled all-out before finishing overs", () => {
      // In an 8-over match (9 players, 8 wickets to all-out):
      // Team A is bowled all out for 48 runs in 4.2 overs (26 balls, 8 wickets).
      // Team B chases and scores 49/2 in 5.0 overs (30 balls) to win.
      const teams: TeamPointsInput[] = [
        { id: "team-a", name: "ধানমন্ডি ওয়ারিয়র্স", shortName: "DW" },
        { id: "team-b", name: "মোহাম্মদপুর কিংস", shortName: "MK" },
      ];

      const matches: RawMatchData[] = [
        {
          id: "m1",
          matchNo: 1,
          status: "COMPLETED",
          winnerTeamId: "team-b",
          teamAId: "team-a",
          teamBId: "team-b",
          innings: [
            {
              inningsNo: 1,
              battingTeamId: "team-a",
              bowlingTeamId: "team-b",
              runs: 48,
              wickets: 8, // All out!
              legalBalls: 26,
            },
            {
              inningsNo: 2,
              battingTeamId: "team-b",
              bowlingTeamId: "team-a",
              runs: 49,
              wickets: 2, // Not all out
              legalBalls: 30, // 5.0 overs
            },
          ],
        },
      ];

      const tables = calculatePointsTable({
        teams,
        matches,
        rules: defaultRules,
      });

      const standings = tables[0].standings;
      const teamB = standings.find((s) => s.teamId === "team-b")!;
      const teamA = standings.find((s) => s.teamId === "team-a")!;

      // Team B:
      // Runs For = 49 in 5.0 overs (30 balls) -> RR For = 49 / 5.0 = 9.800
      // Runs Against = 48. Because Team A was all-out, overs against = full quota 8.0 overs (48 balls)!
      // -> RR Against = 48 / 8.0 = 6.000
      // Team B NRR = 9.800 - 6.000 = +3.800
      expect(teamB.points).toBe(2);
      expect(teamB.won).toBe(1);
      expect(teamB.oversForFormatted).toBe("5.0");
      expect(teamB.oversAgainstFormatted).toBe("8.0");
      expect(teamB.runRateFor).toBe(9.8);
      expect(teamB.runRateAgainst).toBe(6.0);
      expect(teamB.nrr).toBeCloseTo(3.8, 3);
      expect(teamB.formattedNrr).toBe("+৩.৮০০");

      // Team A:
      // Because Team A was all-out, overs faced = full quota 8.0 overs!
      // -> RR For = 48 / 8.0 = 6.000
      // Runs Against = 49 in 5.0 overs -> RR Against = 49 / 5.0 = 9.800
      // Team A NRR = 6.000 - 9.800 = -3.800
      expect(teamA.points).toBe(0);
      expect(teamA.lost).toBe(1);
      expect(teamA.oversForFormatted).toBe("8.0");
      expect(teamA.oversAgainstFormatted).toBe("5.0");
      expect(teamA.runRateFor).toBe(6.0);
      expect(teamA.runRateAgainst).toBe(9.8);
      expect(teamA.nrr).toBeCloseTo(-3.8, 3);
      expect(teamA.formattedNrr).toBe("-৩.৮০০");
    });

    it("handles shortened matches: applies shortened quota (allottedBalls) on all-out", () => {
      // 5-over rain-reduced match: allottedBalls = 30 (5.0 overs)
      // Team A is bowled all out for 35 runs in 3.1 overs (19 balls, 8 wickets).
      // Overs counted should be 5.0 overs (30 balls), NOT tournament default 8.0 overs!
      const teams: TeamPointsInput[] = [
        { id: "team-a", name: "টিম এ", shortName: "TA" },
        { id: "team-b", name: "টিম বি", shortName: "TB" },
      ];

      const matches: RawMatchData[] = [
        {
          id: "m-rain",
          matchNo: 1,
          status: "COMPLETED",
          winnerTeamId: "team-b",
          teamAId: "team-a",
          teamBId: "team-b",
          innings: [
            {
              inningsNo: 1,
              battingTeamId: "team-a",
              bowlingTeamId: "team-b",
              runs: 35,
              wickets: 8, // All out
              legalBalls: 19,
              allottedBalls: 30, // 5.0 overs quota
            },
            {
              inningsNo: 2,
              battingTeamId: "team-b",
              bowlingTeamId: "team-a",
              runs: 36,
              wickets: 1,
              legalBalls: 24, // 4.0 overs
              allottedBalls: 30,
            },
          ],
        },
      ];

      const tables = calculatePointsTable({
        teams,
        matches,
        rules: defaultRules,
      });

      const teamA = tables[0].standings.find((s) => s.teamId === "team-a")!;
      // Team A overs for should be 5.0 overs (30 balls) due to shortened quota
      expect(teamA.oversForFormatted).toBe("5.0");
      expect(teamA.oversForDecimal).toBe(5.0);
      // RR For = 35 / 5.0 = 7.0
      expect(teamA.runRateFor).toBe(7.0);
    });
  });

  describe("Exclusions & Special Match Types", () => {
    it("excludes Super Over innings from NRR calculations", () => {
      const teams: TeamPointsInput[] = [
        { id: "team-a", name: "টিম এ", shortName: "TA" },
        { id: "team-b", name: "টিম বি", shortName: "TB" },
      ];

      const matches: RawMatchData[] = [
        {
          id: "m-super",
          matchNo: 1,
          status: "COMPLETED",
          resultType: "SUPER_OVER",
          winnerTeamId: "team-a",
          teamAId: "team-a",
          teamBId: "team-b",
          innings: [
            {
              inningsNo: 1,
              battingTeamId: "team-a",
              bowlingTeamId: "team-b",
              runs: 60,
              wickets: 4,
              legalBalls: 48,
              isSuperOver: false,
            },
            {
              inningsNo: 2,
              battingTeamId: "team-b",
              bowlingTeamId: "team-a",
              runs: 60,
              wickets: 5,
              legalBalls: 48,
              isSuperOver: false,
            },
            // Super Over innings (Must be excluded!)
            {
              inningsNo: 3,
              battingTeamId: "team-a",
              bowlingTeamId: "team-b",
              runs: 15,
              wickets: 1,
              legalBalls: 6,
              isSuperOver: true,
            },
            {
              inningsNo: 4,
              battingTeamId: "team-b",
              bowlingTeamId: "team-a",
              runs: 10,
              wickets: 2,
              legalBalls: 6,
              isSuperOver: true,
            },
          ],
        },
      ];

      const tables = calculatePointsTable({
        teams,
        matches,
        rules: defaultRules,
      });

      const teamA = tables[0].standings.find((s) => s.teamId === "team-a")!;
      // Only regular runs (60) and overs (8.0) should be included
      expect(teamA.runsFor).toBe(60);
      expect(teamA.oversForFormatted).toBe("8.0");
      expect(teamA.runsAgainst).toBe(60);
      expect(teamA.nrr).toBe(0);
      expect(teamA.won).toBe(1);
      expect(teamA.points).toBe(2);
    });

    it("awards walkover win/loss points while excluding walkovers from NRR", () => {
      const teams: TeamPointsInput[] = [
        { id: "team-a", name: "টিম এ", shortName: "TA" },
        { id: "team-b", name: "টিম বি", shortName: "TB" },
      ];

      const matches: RawMatchData[] = [
        {
          id: "m-wo",
          matchNo: 1,
          status: "WALKOVER",
          resultType: "WALKOVER",
          winnerTeamId: "team-a",
          teamAId: "team-a",
          teamBId: "team-b",
          innings: [],
        },
      ];

      const tables = calculatePointsTable({
        teams,
        matches,
        rules: defaultRules,
      });

      const teamA = tables[0].standings.find((s) => s.teamId === "team-a")!;
      const teamB = tables[0].standings.find((s) => s.teamId === "team-b")!;

      expect(teamA.won).toBe(1);
      expect(teamA.points).toBe(2);
      expect(teamA.nrr).toBe(0);

      expect(teamB.lost).toBe(1);
      expect(teamB.points).toBe(0);
      expect(teamB.nrr).toBe(0);
    });

    it("splits points on abandoned match and excludes from NRR", () => {
      const teams: TeamPointsInput[] = [
        { id: "team-a", name: "টিম এ", shortName: "TA" },
        { id: "team-b", name: "টিম বি", shortName: "TB" },
      ];

      const matches: RawMatchData[] = [
        {
          id: "m-ab",
          matchNo: 1,
          status: "ABANDONED",
          resultType: "ABANDONED",
          teamAId: "team-a",
          teamBId: "team-b",
          innings: [],
        },
      ];

      const tables = calculatePointsTable({
        teams,
        matches,
        rules: defaultRules,
      });

      const teamA = tables[0].standings.find((s) => s.teamId === "team-a")!;
      const teamB = tables[0].standings.find((s) => s.teamId === "team-b")!;

      expect(teamA.noResult).toBe(1);
      expect(teamA.points).toBe(1);
      expect(teamB.noResult).toBe(1);
      expect(teamB.points).toBe(1);
    });

    it("completely excludes soft-deleted matches (deletedAt guard)", () => {
      const teams: TeamPointsInput[] = [
        { id: "team-a", name: "টিম এ", shortName: "TA" },
        { id: "team-b", name: "টিম বি", shortName: "TB" },
      ];

      const matches: RawMatchData[] = [
        {
          id: "m-del",
          matchNo: 1,
          status: "COMPLETED",
          winnerTeamId: "team-a",
          teamAId: "team-a",
          teamBId: "team-b",
          deletedAt: new Date(),
          innings: [
            {
              inningsNo: 1,
              battingTeamId: "team-a",
              bowlingTeamId: "team-b",
              runs: 100,
              wickets: 0,
              legalBalls: 48,
            },
          ],
        },
      ];

      const tables = calculatePointsTable({
        teams,
        matches,
        rules: defaultRules,
      });

      const teamA = tables[0].standings.find((s) => s.teamId === "team-a")!;
      expect(teamA.played).toBe(0);
      expect(teamA.points).toBe(0);
      expect(teamA.runsFor).toBe(0);
    });
  });

  describe("Sorting, Ties & Committee Overrides", () => {
    it("sorts by Points -> Wins -> NRR -> Team Name", () => {
      const teams: TeamPointsInput[] = [
        { id: "t1", name: "টিম ১ (High NRR, Low Pts)", shortName: "T1" },
        { id: "t2", name: "টিম ২ (High Pts)", shortName: "T2" },
        { id: "t3", name: "টিম ৩ (Same Pts as T2, Lower NRR)", shortName: "T3" },
      ];

      // t2 beat t1 (t2 has 2 pts)
      // t3 beat t1 (t3 has 2 pts, but lower margin than t2)
      const matches: RawMatchData[] = [
        {
          id: "m1",
          matchNo: 1,
          status: "COMPLETED",
          winnerTeamId: "t2",
          teamAId: "t2",
          teamBId: "t1",
          innings: [
            { inningsNo: 1, battingTeamId: "t2", bowlingTeamId: "t1", runs: 80, wickets: 2, legalBalls: 48 },
            { inningsNo: 2, battingTeamId: "t1", bowlingTeamId: "t2", runs: 40, wickets: 5, legalBalls: 48 },
          ],
        },
        {
          id: "m2",
          matchNo: 2,
          status: "COMPLETED",
          winnerTeamId: "t3",
          teamAId: "t3",
          teamBId: "t1",
          innings: [
            { inningsNo: 1, battingTeamId: "t3", bowlingTeamId: "t1", runs: 60, wickets: 2, legalBalls: 48 },
            { inningsNo: 2, battingTeamId: "t1", bowlingTeamId: "t3", runs: 50, wickets: 5, legalBalls: 48 },
          ],
        },
      ];

      const tables = calculatePointsTable({ teams, matches, rules: defaultRules });
      const standings = tables[0].standings;

      // Rank 1: t2 (2 pts, +5.000 NRR)
      // Rank 2: t3 (2 pts, +1.250 NRR)
      // Rank 3: t1 (0 pts)
      expect(standings[0].teamId).toBe("t2");
      expect(standings[0].rank).toBe(1);
      expect(standings[1].teamId).toBe("t3");
      expect(standings[1].rank).toBe(2);
      expect(standings[2].teamId).toBe("t1");
      expect(standings[2].rank).toBe(3);
    });

    it("respects manualRank committee override ahead of mathematical rank", () => {
      const teams: TeamPointsInput[] = [
        { id: "t1", name: "টিম ১", shortName: "T1", manualRank: 2 },
        { id: "t2", name: "টিম ২", shortName: "T2", manualRank: 1 }, // Committee ranked 1
      ];

      // Even if t1 has more points, t2 has manualRank = 1
      const matches: RawMatchData[] = [
        {
          id: "m1",
          matchNo: 1,
          status: "COMPLETED",
          winnerTeamId: "t1",
          teamAId: "t1",
          teamBId: "t2",
          innings: [
            { inningsNo: 1, battingTeamId: "t1", bowlingTeamId: "t2", runs: 70, wickets: 2, legalBalls: 48 },
            { inningsNo: 2, battingTeamId: "t2", bowlingTeamId: "t1", runs: 50, wickets: 3, legalBalls: 48 },
          ],
        },
      ];

      const tables = calculatePointsTable({ teams, matches, rules: defaultRules });
      const standings = tables[0].standings;

      expect(standings[0].teamId).toBe("t2");
      expect(standings[0].rank).toBe(1);
      expect(standings[1].teamId).toBe("t1");
      expect(standings[1].rank).toBe(2);
    });

    it("Batch 2: pins a single manualRank = 3 team at #3 without promoting it above #1 and #2", () => {
      const teams: TeamPointsInput[] = [
        { id: "t1", name: "টিম ১ (Top Pts)", shortName: "T1" },
        { id: "t2", name: "টিম ২ (Second Pts)", shortName: "T2" },
        { id: "t3", name: "টিম ৩ (Third)", shortName: "T3" },
        { id: "t4", name: "টিম ৪ (Manual 3)", shortName: "T4", manualRank: 3 },
      ];

      const matches: RawMatchData[] = [
        {
          id: "m1",
          matchNo: 1,
          status: "COMPLETED",
          winnerTeamId: "t1",
          teamAId: "t1",
          teamBId: "t3",
          innings: [
            { inningsNo: 1, battingTeamId: "t1", bowlingTeamId: "t3", runs: 80, wickets: 1, legalBalls: 48 },
            { inningsNo: 2, battingTeamId: "t3", bowlingTeamId: "t1", runs: 40, wickets: 5, legalBalls: 48 },
          ],
        },
        {
          id: "m2",
          matchNo: 2,
          status: "COMPLETED",
          winnerTeamId: "t2",
          teamAId: "t2",
          teamBId: "t4",
          innings: [
            { inningsNo: 1, battingTeamId: "t2", bowlingTeamId: "t4", runs: 70, wickets: 2, legalBalls: 48 },
            { inningsNo: 2, battingTeamId: "t4", bowlingTeamId: "t2", runs: 50, wickets: 4, legalBalls: 48 },
          ],
        },
      ];

      const tables = calculatePointsTable({ teams, matches, rules: defaultRules });
      const standings = tables[0].standings;

      expect(standings.map((s) => s.teamId)).toEqual(["t1", "t2", "t4", "t3"]);
      expect(standings.map((s) => s.rank)).toEqual([1, 2, 3, 4]);
    });

    it("keeps unique, complete standings when multiple teams collide on a manual rank", () => {
      const teams: TeamPointsInput[] = [
        { id: "t1", name: "Alpha", shortName: "A", manualRank: 1 },
        { id: "t2", name: "Bravo", shortName: "B", manualRank: 1 },
        { id: "t3", name: "Charlie", shortName: "C" },
        { id: "t4", name: "Delta", shortName: "D" },
      ];

      const standings = calculatePointsTable({ teams, matches: [], rules: defaultRules })[0].standings;
      expect(standings).toHaveLength(teams.length);
      expect(new Set(standings.map((standing) => standing.teamId)).size).toBe(teams.length);
      expect(standings.map((standing) => standing.rank)).toEqual([1, 2, 3, 4]);
      expect(standings.every((standing) => Number.isFinite(standing.points))).toBe(true);
    });
  });

  describe("Multi-Group Standings (Group A & Group B)", () => {
    it("separates teams and standings by groupName", () => {
      const teams: TeamPointsInput[] = [
        { id: "a1", name: "দল A1", shortName: "A1", groupName: "A" },
        { id: "a2", name: "দল A2", shortName: "A2", groupName: "A" },
        { id: "b1", name: "দল B1", shortName: "B1", groupName: "B" },
        { id: "b2", name: "দল B2", shortName: "B2", groupName: "B" },
      ];

      const matches: RawMatchData[] = [
        // Group A match
        {
          id: "ma",
          matchNo: 1,
          status: "COMPLETED",
          winnerTeamId: "a1",
          teamAId: "a1",
          teamBId: "a2",
          innings: [
            { inningsNo: 1, battingTeamId: "a1", bowlingTeamId: "a2", runs: 65, wickets: 2, legalBalls: 48 },
            { inningsNo: 2, battingTeamId: "a2", bowlingTeamId: "a1", runs: 55, wickets: 4, legalBalls: 48 },
          ],
        },
        // Group B match
        {
          id: "mb",
          matchNo: 2,
          status: "COMPLETED",
          winnerTeamId: "b1",
          teamAId: "b1",
          teamBId: "b2",
          innings: [
            { inningsNo: 1, battingTeamId: "b1", bowlingTeamId: "b2", runs: 80, wickets: 1, legalBalls: 48 },
            { inningsNo: 2, battingTeamId: "b2", bowlingTeamId: "b1", runs: 40, wickets: 5, legalBalls: 48 },
          ],
        },
      ];

      const tables = calculatePointsTable({ teams, matches, rules: defaultRules });
      expect(tables.length).toBe(2);

      const groupA = tables.find((g) => g.groupName === "A")!;
      expect(groupA.formattedGroupName).toBe("গ্রুপ A");
      expect(groupA.standings[0].teamId).toBe("a1");
      expect(groupA.standings[0].rank).toBe(1);
      expect(groupA.standings[1].teamId).toBe("a2");
      expect(groupA.standings[1].rank).toBe(2);

      const groupB = tables.find((g) => g.groupName === "B")!;
      expect(groupB.formattedGroupName).toBe("গ্রুপ B");
      expect(groupB.standings[0].teamId).toBe("b1");
      expect(groupB.standings[0].rank).toBe(1);
      expect(groupB.standings[1].teamId).toBe("b2");
      expect(groupB.standings[1].rank).toBe(2);
    });
  });
});

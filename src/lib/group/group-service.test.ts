import { describe, it, expect, beforeEach } from "vitest";
import { db } from "@/lib/db";
import {
  generateRoundRobinPairs,
  assignTournamentGroups,
  autoDrawGroups,
  generateGroupFixtures,
  getTournamentGroupsAndPointsTable,
  seedCrossKnockoutMatches,
  GroupServiceError,
} from "./group-service";
import { MatchStatus, MatchResultType } from "@prisma/client";

describe("Phase 2B / Task P.4: Group Stage + Automatic Points Table + Cross Knockout Advancement", () => {
  let organizerUserId: string;
  let nonStaffUserId: string;
  let tournamentId: string;
  const teamIds: string[] = [];

  beforeEach(async () => {
    // 1. Create organizer and non-staff
    const organizer = await db.user.create({
      data: {
        name: "গ্রুপ আয়োজক",
        email: `group-org-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    organizerUserId = organizer.id;

    const nonStaff = await db.user.create({
      data: {
        name: "সাধারণ ইউজার",
        email: `group-nonstaff-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    nonStaffUserId = nonStaff.id;

    // 2. Create tournament with format GROUP_KNOCKOUT
    const tournament = await db.tournament.create({
      data: {
        name: "বিশ্বকাপ কাপ ২০২৬",
        slug: `world-cup-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        organizerId: organizerUserId,
        format: "GROUP_KNOCKOUT",
        venue: "মিরপুর ক্রিকেট গ্রাউন্ড",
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

    // 3. Create 6 approved teams (3 for Group A, 3 for Group B)
    teamIds.length = 0;
    for (let i = 1; i <= 6; i++) {
      const team = await db.tournamentTeam.create({
        data: {
          tournamentId,
          name: `দল ${i}`,
          shortName: `T${i}`,
          approvalStatus: "APPROVED",
          registrationOrder: i,
          joinCode: `grp-team-${i}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        },
      });
      teamIds.push(team.id);
    }
  });

  describe("1. Round Robin Pairings Generator", () => {
    it("generates N * (N - 1) / 2 pairings where each team plays every other team once", () => {
      const fourTeams = ["T1", "T2", "T3", "T4"];
      const pairs = generateRoundRobinPairs(fourTeams);

      expect(pairs).toHaveLength(6); // 4 * 3 / 2 = 6
      expect(pairs).toEqual([
        { teamAId: "T1", teamBId: "T2" },
        { teamAId: "T1", teamBId: "T3" },
        { teamAId: "T1", teamBId: "T4" },
        { teamAId: "T2", teamBId: "T3" },
        { teamAId: "T2", teamBId: "T4" },
        { teamAId: "T3", teamBId: "T4" },
      ]);

      const threeTeams = ["A", "B", "C"];
      const pairs3 = generateRoundRobinPairs(threeTeams);
      expect(pairs3).toHaveLength(3); // 3 * 2 / 2 = 3
    });
  });

  describe("2. Group Assignment & Auto-Draw", () => {
    it("assigns teams into Group A and Group B with staff authorization", async () => {
      const assignments = [
        { teamId: teamIds[0], groupName: "A" },
        { teamId: teamIds[1], groupName: "A" },
        { teamId: teamIds[2], groupName: "A" },
        { teamId: teamIds[3], groupName: "B" },
        { teamId: teamIds[4], groupName: "B" },
        { teamId: teamIds[5], groupName: "B" },
      ];

      const res = await assignTournamentGroups({
        tournamentId,
        userId: organizerUserId,
        assignments,
      });

      expect(res.success).toBe(true);

      const updatedTeams = await db.tournamentTeam.findMany({
        where: { tournamentId },
        select: { id: true, groupName: true },
      });

      const groupACount = updatedTeams.filter((t) => t.groupName === "A").length;
      const groupBCount = updatedTeams.filter((t) => t.groupName === "B").length;
      expect(groupACount).toBe(3);
      expect(groupBCount).toBe(3);
    });

    it("rejects group assignment by non-staff user", async () => {
      await expect(
        assignTournamentGroups({
          tournamentId,
          userId: nonStaffUserId,
          assignments: [{ teamId: teamIds[0], groupName: "A" }],
        })
      ).rejects.toThrow(GroupServiceError);
    });

    it("autoDrawGroups performs balanced snake distribution evenly", async () => {
      const res = await autoDrawGroups({
        tournamentId,
        userId: organizerUserId,
        groupCount: 2,
        mode: "BALANCED",
      });

      expect(res.success).toBe(true);

      const updatedTeams = await db.tournamentTeam.findMany({
        where: { tournamentId },
        select: { id: true, groupName: true },
      });

      const groupA = updatedTeams.filter((t) => t.groupName === "A");
      const groupB = updatedTeams.filter((t) => t.groupName === "B");

      expect(groupA.length).toBe(3);
      expect(groupB.length).toBe(3);
    });

    it("autoDrawGroups throws if not enough teams", async () => {
      // Create a tournament with only 2 teams
      const tinyTournament = await db.tournament.create({
        data: {
          name: "ছোট টুর্নামেন্ট",
          slug: `tiny-${Date.now()}`,
          organizerId: organizerUserId,
          rulesJson: {
            schemaVersion: 1,
            playersPerTeam: 9,
            oversPerInnings: 8,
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

      await expect(
        autoDrawGroups({
          tournamentId: tinyTournament.id,
          userId: organizerUserId,
          groupCount: 2,
        })
      ).rejects.toThrow(GroupServiceError);
    });
  });

  describe("3. Round-Robin Group Fixtures Generation", () => {
    beforeEach(async () => {
      // Assign teams into 2 groups: [0, 1, 2] -> A, [3, 4, 5] -> B
      await assignTournamentGroups({
        tournamentId,
        userId: organizerUserId,
        assignments: [
          { teamId: teamIds[0], groupName: "A" },
          { teamId: teamIds[1], groupName: "A" },
          { teamId: teamIds[2], groupName: "A" },
          { teamId: teamIds[3], groupName: "B" },
          { teamId: teamIds[4], groupName: "B" },
          { teamId: teamIds[5], groupName: "B" },
        ],
      });
    });

    it("generates round-robin fixtures: 3 matches per group = 6 total matches in Round 1", async () => {
      const res = await generateGroupFixtures({
        tournamentId,
        userId: organizerUserId,
        groundName: "মাঠ ১",
      });

      expect(res.success).toBe(true);
      expect(res.matchesCount).toBe(6); // 3 from Group A + 3 from Group B

      const matches = await db.match.findMany({
        where: { tournamentId, deletedAt: null },
        orderBy: { matchNo: "asc" },
      });

      expect(matches).toHaveLength(6);
      expect(matches.every((m) => m.roundNumber === 1)).toBe(true);

      const groupAMatches = matches.filter((m) => m.roundName.includes("গ্রুপ A"));
      const groupBMatches = matches.filter((m) => m.roundName.includes("গ্রুপ B"));

      expect(groupAMatches).toHaveLength(3);
      expect(groupBMatches).toHaveLength(3);
    });

    it("blocks modifying groups once group matches are LIVE or COMPLETED", async () => {
      // Generate fixtures
      await generateGroupFixtures({
        tournamentId,
        userId: organizerUserId,
      });

      const firstMatch = await db.match.findFirst({
        where: { tournamentId, roundNumber: 1 },
      });

      // Mark first match as LIVE
      await db.match.update({
        where: { id: firstMatch!.id },
        data: { status: MatchStatus.LIVE },
      });

      await expect(
        assignTournamentGroups({
          tournamentId,
          userId: organizerUserId,
          assignments: [{ teamId: teamIds[0], groupName: "B" }],
        })
      ).rejects.toThrow(GroupServiceError);
    });
  });

  describe("4. Points Table Calculations & Soft-Delete Safety", () => {
    beforeEach(async () => {
      // Assign teams into 2 groups
      await assignTournamentGroups({
        tournamentId,
        userId: organizerUserId,
        assignments: [
          { teamId: teamIds[0], groupName: "A" },
          { teamId: teamIds[1], groupName: "A" },
          { teamId: teamIds[2], groupName: "A" },
          { teamId: teamIds[3], groupName: "B" },
          { teamId: teamIds[4], groupName: "B" },
          { teamId: teamIds[5], groupName: "B" },
        ],
      });

      await generateGroupFixtures({
        tournamentId,
        userId: organizerUserId,
      });
    });

    it("calculates standings and respects soft-delete on matches", async () => {
      const match = await db.match.findFirst({
        where: { tournamentId, teamAId: teamIds[0], teamBId: teamIds[1] },
      });

      // Complete match with Team A winning
      await db.match.update({
        where: { id: match!.id },
        data: {
          status: MatchStatus.COMPLETED,
          resultType: MatchResultType.BY_RUNS,
          winnerTeamId: teamIds[0],
        },
      });

      await db.inningsSummary.create({
        data: {
          matchId: match!.id,
          inningsNo: 1,
          battingTeamId: teamIds[0],
          bowlingTeamId: teamIds[1],
          runs: 80,
          wickets: 3,
          legalBalls: 48,
        },
      });

      await db.inningsSummary.create({
        data: {
          matchId: match!.id,
          inningsNo: 2,
          battingTeamId: teamIds[1],
          bowlingTeamId: teamIds[0],
          runs: 60,
          wickets: 5,
          legalBalls: 48,
        },
      });

      const res1 = await getTournamentGroupsAndPointsTable(tournamentId);
      const groupA = res1.groups.find((g) => g.groupName === "A");
      expect(groupA).toBeDefined();

      const teamAStanding = groupA!.standings.find((s) => s.teamId === teamIds[0]);
      expect(teamAStanding?.points).toBe(2);
      expect(teamAStanding?.won).toBe(1);

      // Now soft-delete this match
      await db.match.update({
        where: { id: match!.id },
        data: { deletedAt: new Date() },
      });

      const res2 = await getTournamentGroupsAndPointsTable(tournamentId);
      const groupAAfterDelete = res2.groups.find((g) => g.groupName === "A");
      const teamAAfter = groupAAfterDelete!.standings.find((s) => s.teamId === teamIds[0]);

      // Match deleted, points should revert to 0
      expect(teamAAfter?.points).toBe(0);
      expect(teamAAfter?.won).toBe(0);
      expect(teamAAfter?.played).toBe(0);
    });
  });

  describe("5. Cross Semi-Finals Advancement (A1 vs B2, B1 vs A2)", () => {
    beforeEach(async () => {
      // Assign teams
      await assignTournamentGroups({
        tournamentId,
        userId: organizerUserId,
        assignments: [
          { teamId: teamIds[0], groupName: "A" },
          { teamId: teamIds[1], groupName: "A" },
          { teamId: teamIds[2], groupName: "A" },
          { teamId: teamIds[3], groupName: "B" },
          { teamId: teamIds[4], groupName: "B" },
          { teamId: teamIds[5], groupName: "B" },
        ],
      });

      await generateGroupFixtures({
        tournamentId,
        userId: organizerUserId,
      });

      // Group A: Team 0 beats Team 1, Team 1 beats Team 2
      // Resulting standings in A: 1st = teamIds[0], 2nd = teamIds[1], 3rd = teamIds[2]
      const matchA1 = await db.match.findFirst({
        where: { tournamentId, teamAId: teamIds[0], teamBId: teamIds[1] },
      });
      await db.match.update({
        where: { id: matchA1!.id },
        data: { status: MatchStatus.COMPLETED, winnerTeamId: teamIds[0] },
      });

      const matchA2 = await db.match.findFirst({
        where: { tournamentId, teamAId: teamIds[1], teamBId: teamIds[2] },
      });
      await db.match.update({
        where: { id: matchA2!.id },
        data: { status: MatchStatus.COMPLETED, winnerTeamId: teamIds[1] },
      });

      // Group B: Team 3 beats Team 4, Team 4 beats Team 5
      // Resulting standings in B: 1st = teamIds[3], 2nd = teamIds[4], 3rd = teamIds[5]
      const matchB1 = await db.match.findFirst({
        where: { tournamentId, teamAId: teamIds[3], teamBId: teamIds[4] },
      });
      await db.match.update({
        where: { id: matchB1!.id },
        data: { status: MatchStatus.COMPLETED, winnerTeamId: teamIds[3] },
      });

      const matchB2 = await db.match.findFirst({
        where: { tournamentId, teamAId: teamIds[4], teamBId: teamIds[5] },
      });
      await db.match.update({
        where: { id: matchB2!.id },
        data: { status: MatchStatus.COMPLETED, winnerTeamId: teamIds[4] },
      });
    });

    it("seeds Semi-Final 1 (A1 vs B2) and Semi-Final 2 (B1 vs A2) in Round 2", async () => {
      const res = await seedCrossKnockoutMatches({
        tournamentId,
        userId: organizerUserId,
      });

      expect(res.success).toBe(true);
      expect(res.semiFinals).toHaveLength(2);

      // Verify Semi-Final 1: A1 vs B2
      const sf1 = res.semiFinals[0];
      expect(sf1.roundNumber).toBe(2);
      expect(sf1.roundName).toBe("১ম সেমিফাইনাল");
      expect(sf1.teamAId).toBe(teamIds[0]); // A1
      expect(sf1.teamBId).toBe(teamIds[4]); // B2

      // Verify Semi-Final 2: B1 vs A2
      const sf2 = res.semiFinals[1];
      expect(sf2.roundNumber).toBe(2);
      expect(sf2.roundName).toBe("২য় সেমিফাইনাল");
      expect(sf2.teamAId).toBe(teamIds[3]); // B1
      expect(sf2.teamBId).toBe(teamIds[1]); // A2

      // Verify non-qualifiers (teamIds[2] from A, teamIds[5] from B) are eliminated
      const eliminatedTeams = await db.tournamentTeam.findMany({
        where: {
          tournamentId,
          isEliminated: true,
        },
        select: { id: true },
      });

      const eliminatedIds = eliminatedTeams.map((t) => t.id);
      expect(eliminatedIds).toContain(teamIds[2]);
      expect(eliminatedIds).toContain(teamIds[5]);
      expect(eliminatedIds).not.toContain(teamIds[0]);
      expect(eliminatedIds).not.toContain(teamIds[3]);
    });

    it("blocks re-seeding once knockout matches are LIVE or COMPLETED", async () => {
      await seedCrossKnockoutMatches({
        tournamentId,
        userId: organizerUserId,
      });

      const sf1 = await db.match.findFirst({
        where: { tournamentId, roundNumber: 2 },
      });

      // Mark sf1 as LIVE
      await db.match.update({
        where: { id: sf1!.id },
        data: { status: MatchStatus.LIVE },
      });

      await expect(
        seedCrossKnockoutMatches({
          tournamentId,
          userId: organizerUserId,
        })
      ).rejects.toThrow(GroupServiceError);
    });
  });
});

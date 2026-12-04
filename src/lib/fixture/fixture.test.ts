import { describe, it, expect, beforeEach } from "vitest";
import { db } from "@/lib/db";
import {
  generateFixtures,
  updateMatchSchedule,
  recordWalkover,
  getTournamentFixtures,
  getEligibleTeamsForRound,
} from "./fixture-service";
import { MatchStatus, MatchResultType } from "@prisma/client";

describe("Task 2.3: 3-Mode Fixtures, Schedule/Ground & Round-by-Round Progression", () => {
  let organizerUserId: string;
  let nonStaffUserId: string;
  let tournamentId: string;

  beforeEach(async () => {
    // 1. Create organizer user and non-staff user
    const organizer = await db.user.create({
      data: {
        name: "টেস্ট আয়োজক",
        email: `organizer-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    organizerUserId = organizer.id;

    const nonStaff = await db.user.create({
      data: {
        name: "সাধারণ ব্যবহারকারী",
        email: `nonstaff-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    nonStaffUserId = nonStaff.id;

    // 2. Create tournament with organizer as OWNER
    const tournament = await db.tournament.create({
      data: {
        name: "বিজয় দিবস নকআউট কাপ ২০২৬",
        slug: `bijoy-cup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
  });

  describe("1. 3 Fixture Generation Modes (Approved Teams Only, 0 Players Supported)", () => {
    it("generates fixtures via REGISTRATION_ORDER pairing sequential 1-2, 3-4", async () => {
      // Create 4 approved teams with registrationOrder 1, 2, 3, 4
      const teams = await Promise.all([
        db.tournamentTeam.create({
          data: {
            tournamentId,
            name: "টিম ১",
            shortName: "TM1",
            joinCode: `tm1-${Date.now()}`,
            registrationOrder: 1,
            approvalStatus: "APPROVED",
          },
        }),
        db.tournamentTeam.create({
          data: {
            tournamentId,
            name: "টিম ২",
            shortName: "TM2",
            joinCode: `tm2-${Date.now()}`,
            registrationOrder: 2,
            approvalStatus: "APPROVED",
          },
        }),
        db.tournamentTeam.create({
          data: {
            tournamentId,
            name: "টিম ৩",
            shortName: "TM3",
            joinCode: `tm3-${Date.now()}`,
            registrationOrder: 3,
            approvalStatus: "APPROVED",
          },
        }),
        db.tournamentTeam.create({
          data: {
            tournamentId,
            name: "টিম ৪",
            shortName: "TM4",
            joinCode: `tm4-${Date.now()}`,
            registrationOrder: 4,
            approvalStatus: "APPROVED",
          },
        }),
      ]);

      const result = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 1,
          mode: "REGISTRATION_ORDER",
        },
      });

      expect(result.roundNumber).toBe(1);
      expect(result.matchCount).toBe(2);
      expect(result.byeCount).toBe(0);

      // Match 1 should be Team 1 vs Team 2
      expect(result.matches[0].teamAId).toBe(teams[0].id);
      expect(result.matches[0].teamBId).toBe(teams[1].id);
      expect(result.matches[0].matchNo).toBe(1);

      // Match 2 should be Team 3 vs Team 4
      expect(result.matches[1].teamAId).toBe(teams[2].id);
      expect(result.matches[1].teamBId).toBe(teams[3].id);
      expect(result.matches[1].matchNo).toBe(2);
    });

    it("generates fixtures via DIGITAL_LOTTERY shuffling all approved teams", async () => {
      for (let i = 1; i <= 6; i++) {
        await db.tournamentTeam.create({
          data: {
            tournamentId,
            name: `লটারি টিম ${i}`,
            shortName: `LT${i}`,
            joinCode: `lottery-${i}-${Date.now()}`,
            registrationOrder: i,
            approvalStatus: "APPROVED",
          },
        });
      }

      const result = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 1,
          mode: "DIGITAL_LOTTERY",
        },
      });

      expect(result.matchCount).toBe(3);
      expect(result.byeCount).toBe(0);

      // All 6 teams must be present exactly once across the 3 matches
      const scheduledTeamIds = new Set<string>();
      for (const m of result.matches) {
        expect(m.teamAId).toBeTruthy();
        expect(m.teamBId).toBeTruthy();
        scheduledTeamIds.add(m.teamAId!);
        scheduledTeamIds.add(m.teamBId!);
      }
      expect(scheduledTeamIds.size).toBe(6);
    });

    it("generates fixtures via MANUAL pick with organizer-specified pairings", async () => {
      const t1 = await db.tournamentTeam.create({
        data: {
          tournamentId,
          name: "ম্যানুয়াল টিম ক",
          shortName: "MT1",
          joinCode: `m1-${Date.now()}`,
          approvalStatus: "APPROVED",
        },
      });
      const t2 = await db.tournamentTeam.create({
        data: {
          tournamentId,
          name: "ম্যানুয়াল টিম খ",
          shortName: "MT2",
          joinCode: `m2-${Date.now()}`,
          approvalStatus: "APPROVED",
        },
      });

      const result = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 1,
          mode: "MANUAL",
          manualPairs: [{ teamAId: t1.id, teamBId: t2.id }],
        },
      });

      expect(result.matchCount).toBe(1);
      expect(result.matches[0].teamAId).toBe(t1.id);
      expect(result.matches[0].teamBId).toBe(t2.id);
    });

    it("strictly excludes PENDING and REJECTED teams from fixture generation", async () => {
      await db.tournamentTeam.create({
        data: {
          tournamentId,
          name: "পেন্ডিং টিম",
          shortName: "PND",
          joinCode: `pnd-${Date.now()}`,
          approvalStatus: "PENDING",
        },
      });
      await db.tournamentTeam.create({
        data: {
          tournamentId,
          name: "রিজেক্টেড টিম",
          shortName: "REJ",
          joinCode: `rej-${Date.now()}`,
          approvalStatus: "REJECTED",
        },
      });
      await db.tournamentTeam.create({
        data: {
          tournamentId,
          name: "অনুমোদিত টিম ১",
          shortName: "APP1",
          joinCode: `app1-${Date.now()}`,
          approvalStatus: "APPROVED",
        },
      });
      await db.tournamentTeam.create({
        data: {
          tournamentId,
          name: "অনুমোদিত টিম ২",
          shortName: "APP2",
          joinCode: `app2-${Date.now()}`,
          approvalStatus: "APPROVED",
        },
      });

      const { eligibleTeams } = await getEligibleTeamsForRound(tournamentId, 1);
      expect(eligibleTeams.length).toBe(2);
      expect(eligibleTeams.map((t) => t.name)).toEqual([
        "অনুমোদিত টিম ১",
        "অনুমোদিত টিম ২",
      ]);
    });

    it("works cleanly when teams have 0 players in their squad (Zero-Squad Rule)", async () => {
      await db.tournamentTeam.create({
        data: {
          tournamentId,
          name: "জিরো প্লেয়ার টিম ক",
          shortName: "Z1",
          joinCode: `z1-${Date.now()}`,
          approvalStatus: "APPROVED",
        },
      });
      await db.tournamentTeam.create({
        data: {
          tournamentId,
          name: "জিরো প্লেয়ার টিম খ",
          shortName: "Z2",
          joinCode: `z2-${Date.now()}`,
          approvalStatus: "APPROVED",
        },
      });

      // No squad members added!
      const result = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 1,
          mode: "REGISTRATION_ORDER",
        },
      });

      expect(result.matchCount).toBe(1);
      expect(result.matches[0].status).toBe(MatchStatus.SCHEDULED);

      const fixturesView = await getTournamentFixtures({
        tournamentId,
        userId: organizerUserId,
      });
      expect(fixturesView.rounds[0].matches[0].teamA?._count.squad).toBe(0);
      expect(fixturesView.rounds[0].matches[0].teamB?._count.squad).toBe(0);
    });

    it("rejects unauthorized non-staff with 403", async () => {
      await expect(
        generateFixtures({
          tournamentId,
          userId: nonStaffUserId,
          input: {
            roundNumber: 1,
            mode: "REGISTRATION_ORDER",
          },
        })
      ).rejects.toThrow();
    });
  });

  it("keeps fixture management data behind active staff authorization", async () => {
    await expect(getTournamentFixtures({ tournamentId })).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });

    await expect(
      getTournamentFixtures({ tournamentId, userId: nonStaffUserId })
    ).rejects.toMatchObject({ status: 403, code: "NOT_STAFF" });

    await expect(
      getTournamentFixtures({ tournamentId, userId: organizerUserId })
    ).resolves.toMatchObject({ tournament: { id: tournamentId } });
  });

  describe("2. Schedule & Ground Editor + 1-Tap Walkover", () => {
    it("allows organizer to set match time and ground name", async () => {
      await db.tournamentTeam.create({
        data: {
          tournamentId,
          name: "উত্তরা কিংস",
          shortName: "UK",
          joinCode: `uk-${Date.now()}`,
          approvalStatus: "APPROVED",
        },
      });
      await db.tournamentTeam.create({
        data: {
          tournamentId,
          name: "মিরপুর রাইডার্স",
          shortName: "MR",
          joinCode: `mr-${Date.now()}`,
          approvalStatus: "APPROVED",
        },
      });

      const fixtureRes = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 1,
          mode: "REGISTRATION_ORDER",
        },
      });

      const matchId = fixtureRes.matches[0].id;
      const scheduledTime = new Date("2026-12-16T15:00:00.000Z");

      const updated = await updateMatchSchedule({
        tournamentId,
        matchId,
        userId: organizerUserId,
        input: {
          groundName: "মিরপুর ক্লাব মাঠ ২",
          scheduledAt: scheduledTime,
        },
      });

      expect(updated.groundName).toBe("মিরপুর ক্লাব মাঠ ২");
      expect(updated.scheduledAt?.toISOString()).toBe(scheduledTime.toISOString());
    });

    it("records a 1-tap Walkover, sets status WALKOVER, and marks loser isEliminated = true", async () => {
      const t1 = await db.tournamentTeam.create({
        data: {
          tournamentId,
          name: "গুলশান ফাইটার্স",
          shortName: "GF",
          joinCode: `gf-${Date.now()}`,
          approvalStatus: "APPROVED",
        },
      });
      const t2 = await db.tournamentTeam.create({
        data: {
          tournamentId,
          name: "বনানী ব্লাস্টার্স",
          shortName: "BB",
          joinCode: `bb-${Date.now()}`,
          approvalStatus: "APPROVED",
        },
      });

      const fixtureRes = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 1,
          mode: "REGISTRATION_ORDER",
        },
      });

      const matchId = fixtureRes.matches[0].id;

      // 1-tap Walkover: t1 wins, t2 failed to show up
      const walkoverMatch = await recordWalkover({
        tournamentId,
        matchId,
        userId: organizerUserId,
        input: {
          winnerTeamId: t1.id,
        },
      });

      expect(walkoverMatch.status).toBe(MatchStatus.WALKOVER);
      expect(walkoverMatch.resultType).toBe(MatchResultType.WALKOVER);
      expect(walkoverMatch.winnerTeamId).toBe(t1.id);

      // Verify loser is marked eliminated
      const loserTeam = await db.tournamentTeam.findUnique({
        where: { id: t2.id },
      });
      expect(loserTeam?.isEliminated).toBe(true);

      const winnerTeam = await db.tournamentTeam.findUnique({
        where: { id: t1.id },
      });
      expect(winnerTeam?.isEliminated).toBe(false);
    });
  });

  describe("3. 24-Team Mock Flow: 24 -> 12 -> 6 and Bridging 6 -> 4 via Bye", () => {
    it(
      "runs 24 -> 12 -> 6 and bridges 6 -> 4 via 2 Byes cleanly into Semi-Finals",
      async () => {
        // Create 24 approved teams
        const teamList = [];
        for (let i = 1; i <= 24; i++) {
          const team = await db.tournamentTeam.create({
            data: {
              tournamentId,
              name: `টিম ${i}`,
              shortName: `T${i}`,
              joinCode: `t24-${i}-${Date.now()}`,
              registrationOrder: i,
              approvalStatus: "APPROVED",
            },
          });
          teamList.push(team);
        }

        // Step 1: Round 1 (24 teams -> 12 matches)
        const r1 = await generateFixtures({
          tournamentId,
          userId: organizerUserId,
          input: {
            roundNumber: 1,
            mode: "REGISTRATION_ORDER",
          },
        });
        expect(r1.matchCount).toBe(12);

        // Simulate match completion for Round 1: first team in each pair wins
        for (const m of r1.matches) {
          await db.match.update({
            where: { id: m.id },
            data: {
              status: MatchStatus.COMPLETED,
              winnerTeamId: m.teamAId,
            },
          });
          await db.tournamentTeam.update({
            where: { id: m.teamBId! },
            data: { isEliminated: true },
          });
        }

        // Step 2: Round 2 (12 teams -> 6 matches)
        const eligibleR2 = await getEligibleTeamsForRound(tournamentId, 2);
        expect(eligibleR2.eligibleTeams.length).toBe(12);

        const r2 = await generateFixtures({
          tournamentId,
          userId: organizerUserId,
          input: {
            roundNumber: 2,
            mode: "REGISTRATION_ORDER",
          },
        });
        expect(r2.matchCount).toBe(6);

        // Simulate match completion for Round 2: first team in each pair wins
        for (const m of r2.matches) {
          await db.match.update({
            where: { id: m.id },
            data: {
              status: MatchStatus.COMPLETED,
              winnerTeamId: m.teamAId,
            },
          });
          await db.tournamentTeam.update({
            where: { id: m.teamBId! },
            data: { isEliminated: true },
          });
        }

        // Step 3: Round 3 (6 teams remain!)
        const eligibleR3 = await getEligibleTeamsForRound(tournamentId, 3);
        expect(eligibleR3.eligibleTeams.length).toBe(6);

        // Bridge 6 -> 4 via Bye:
        // Give Byes to the first 2 teams, and the other 4 teams play 2 matches!
        const byeTeam1 = eligibleR3.eligibleTeams[0].id;
        const byeTeam2 = eligibleR3.eligibleTeams[1].id;

        const r3 = await generateFixtures({
          tournamentId,
          userId: organizerUserId,
          input: {
            roundNumber: 3,
            mode: "REGISTRATION_ORDER",
            byeTeamIds: [byeTeam1, byeTeam2],
          },
        });

        expect(r3.byeCount).toBe(2);
        expect(r3.matchCount).toBe(2); // 4 teams playing 2 matches

        // Complete the 2 regular matches in Round 3
        const regularMatchesR3 = r3.matches.filter((m) => !m.isBye);
        for (const m of regularMatchesR3) {
          await db.match.update({
            where: { id: m.id },
            data: {
              status: MatchStatus.COMPLETED,
              winnerTeamId: m.teamAId,
            },
          });
          await db.tournamentTeam.update({
            where: { id: m.teamBId! },
            data: { isEliminated: true },
          });
        }

        // Step 4: Round 4 (Semi-Finals: exactly 4 teams!)
        // 2 Bye teams + 2 Match winners = 4 Semi-Finalists
        const eligibleR4 = await getEligibleTeamsForRound(tournamentId, 4);
        expect(eligibleR4.eligibleTeams.length).toBe(4);

        const r4 = await generateFixtures({
          tournamentId,
          userId: organizerUserId,
          input: {
            roundNumber: 4,
            mode: "REGISTRATION_ORDER",
          },
        });

        expect(r4.roundName).toBe("সেমি ফাইনাল");
        expect(r4.matchCount).toBe(2);
        expect(r4.byeCount).toBe(0);
      },
      30000
    );
  });

  describe("4. 24-Team Mock Flow: Bridging 6 -> 4 via Lucky Loser", () => {
    it("runs 6 teams in 3 matches and selects 1 Lucky Loser to create 4 Semi-Finalists", async () => {
      // 6 teams in Round 1 (simulating remaining 6 teams)
      const teams = [];
      for (let i = 1; i <= 6; i++) {
        const team = await db.tournamentTeam.create({
          data: {
            tournamentId,
            name: `টিম ৬-${i}`,
            shortName: `S${i}`,
            joinCode: `s6-${i}-${Date.now()}`,
            registrationOrder: i,
            approvalStatus: "APPROVED",
          },
        });
        teams.push(team);
      }

      // Round 1: 6 teams play 3 matches (no byes)
      const r1 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 1,
          mode: "REGISTRATION_ORDER",
        },
      });
      expect(r1.matchCount).toBe(3);

      // Simulate completion: 3 winners, 3 eliminated
      for (const m of r1.matches) {
        await db.match.update({
          where: { id: m.id },
          data: {
            status: MatchStatus.COMPLETED,
            winnerTeamId: m.teamAId,
          },
        });
        await db.tournamentTeam.update({
          where: { id: m.teamBId! },
          data: { isEliminated: true },
        });
      }

      // Check eliminated candidates from Round 1 for Lucky Loser in Round 2
      const r2Candidates = await getEligibleTeamsForRound(tournamentId, 2);
      expect(r2Candidates.eligibleTeams.length).toBe(3); // 3 winners
      expect(r2Candidates.eliminatedTeamsFromPriorRound.length).toBe(3); // 3 losers

      // Select 1 Lucky Loser from the eliminated teams
      const chosenLuckyLoser = r2Candidates.eliminatedTeamsFromPriorRound[0];

      // Generate Round 2 (Semi-Finals) with the Lucky Loser promoted
      const r2 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 2,
          mode: "REGISTRATION_ORDER",
          luckyLoserTeamIds: [chosenLuckyLoser.id],
        },
      });

      expect(r2.totalTeams).toBe(4);
      expect(r2.matchCount).toBe(2);
      expect(r2.roundName).toBe("সেমি ফাইনাল");

      // Verify the Lucky Loser is reinstated
      const updatedLuckyLoser = await db.tournamentTeam.findUnique({
        where: { id: chosenLuckyLoser.id },
      });
      expect(updatedLuckyLoser?.isEliminated).toBe(false);
      expect(updatedLuckyLoser?.luckyLoserRound).toBe(2);
    });
  });

  describe("5. 3-Team Semi-Final Handling (24 -> 12 -> 6 -> 3 -> Final)", () => {
    it("cleanly handles 3 remaining teams: 1 Bye to Final and 2 teams play Semi-Final", async () => {
      // 6 teams in Round 1 -> 3 winners advance to Round 2 (3-team Semi-Final)
      for (let i = 1; i <= 6; i++) {
        await db.tournamentTeam.create({
          data: {
            tournamentId,
            name: `সেমি দল ${i}`,
            shortName: `SD${i}`,
            joinCode: `sd-${i}-${Date.now()}`,
            registrationOrder: i,
            approvalStatus: "APPROVED",
          },
        });
      }

      // Round 1: 6 teams play 3 matches
      const r1 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 1,
          mode: "REGISTRATION_ORDER",
        },
      });
      expect(r1.matchCount).toBe(3);

      // Complete Round 1 matches: 3 winners, 3 eliminated
      for (const m of r1.matches) {
        await db.match.update({
          where: { id: m.id },
          data: {
            status: MatchStatus.COMPLETED,
            winnerTeamId: m.teamAId,
          },
        });
        await db.tournamentTeam.update({
          where: { id: m.teamBId! },
          data: { isEliminated: true },
        });
      }

      // Now 3 winners remain for Round 2 (Semi-Final)
      const r2Eligible = await getEligibleTeamsForRound(tournamentId, 2);
      expect(r2Eligible.eligibleTeams.length).toBe(3);

      const [byeTeam, team2, team3] = r2Eligible.eligibleTeams;

      // In Round 2 (Semi-Final with 3 teams):
      // Organizer assigns Bye to 1 team directly to Final (via lottery/manual selection)
      const r2 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 2,
          roundName: "সেমি ফাইনাল",
          mode: "REGISTRATION_ORDER",
          byeTeamIds: [byeTeam.id],
        },
      });

      // 1 Bye match (byeTeam advances directly to Final) + 1 Semi-Final match (team2 vs team3)
      expect(r2.byeCount).toBe(1);
      expect(r2.matchCount).toBe(1);

      const byeMatch = r2.matches.find((m) => m.isBye);
      expect(byeMatch?.winnerTeamId).toBe(byeTeam.id);
      expect(byeMatch?.status).toBe(MatchStatus.COMPLETED);
      expect(byeMatch?.resultType).toBe(MatchResultType.BYE);

      const semiMatch = r2.matches.find((m) => !m.isBye);
      expect(semiMatch?.teamAId).toBe(team2.id);
      expect(semiMatch?.teamBId).toBe(team3.id);
      expect(semiMatch?.status).toBe(MatchStatus.SCHEDULED);

      // Simulate Semi-Final match completion: team2 wins, team3 eliminated
      await db.match.update({
        where: { id: semiMatch!.id },
        data: {
          status: MatchStatus.COMPLETED,
          winnerTeamId: team2.id,
        },
      });
      await db.tournamentTeam.update({
        where: { id: team3.id },
        data: { isEliminated: true },
      });

      // Now for Round 3 (Final):
      // Eligible teams must be exactly 2: byeTeam (from Bye) and team2 (Semi-Final winner)
      const r3Eligible = await getEligibleTeamsForRound(tournamentId, 3);
      expect(r3Eligible.eligibleTeams.length).toBe(2);
      expect(new Set(r3Eligible.eligibleTeams.map((t) => t.id))).toEqual(
        new Set([byeTeam.id, team2.id])
      );

      // Generate Final
      const r3 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 3,
          mode: "REGISTRATION_ORDER",
        },
      });

      expect(r3.roundName).toBe("ফাইনাল");
      expect(r3.matchCount).toBe(1);
      expect(r3.byeCount).toBe(0);
      expect(
        (r3.matches[0].teamAId === byeTeam.id && r3.matches[0].teamBId === team2.id) ||
        (r3.matches[0].teamAId === team2.id && r3.matches[0].teamBId === byeTeam.id)
      ).toBe(true);
    });
  });

  describe("6. H7 Tournament Integrity: Concurrency, Prior-Round Completion, Target Size & Lucky Loser Recreate", () => {
    it("prevents duplicate matchNo or duplicate teams under concurrent double-tap generateFixtures calls", async () => {
      for (let i = 1; i <= 4; i++) {
        await db.tournamentTeam.create({
          data: {
            tournamentId,
            name: `কনকারেন্ট দল ${i}`,
            shortName: `CD${i}`,
            joinCode: `cd-${i}-${Date.now()}`,
            registrationOrder: i,
            approvalStatus: "APPROVED",
          },
        });
      }

      const [res1, res2] = await Promise.allSettled([
        generateFixtures({
          tournamentId,
          userId: organizerUserId,
          input: { roundNumber: 1, mode: "REGISTRATION_ORDER" },
        }),
        generateFixtures({
          tournamentId,
          userId: organizerUserId,
          input: { roundNumber: 1, mode: "REGISTRATION_ORDER" },
        }),
      ]);

      const fulfilled = [res1, res2].filter((r) => r.status === "fulfilled");
      const rejected = [res1, res2].filter((r) => r.status === "rejected");

      expect(fulfilled.length).toBe(1);
      expect(rejected.length).toBe(1);

      const matches = await db.match.findMany({
        where: { tournamentId, roundNumber: 1, deletedAt: null },
        orderBy: { matchNo: "asc" },
      });
      expect(matches.length).toBe(2);
      expect(matches.map((m) => m.matchNo)).toEqual([1, 2]);
    });

    it("blocks advancing to Round 2 while Round 1 still has unfinished matches (PRIOR_ROUND_INCOMPLETE)", async () => {
      for (let i = 1; i <= 4; i++) {
        await db.tournamentTeam.create({
          data: {
            tournamentId,
            name: `গার্ড দল ${i}`,
            shortName: `GD${i}`,
            joinCode: `gd-${i}-${Date.now()}`,
            registrationOrder: i,
            approvalStatus: "APPROVED",
          },
        });
      }

      const r1 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: { roundNumber: 1, mode: "REGISTRATION_ORDER" },
      });

      // Complete only 1 of 2 matches
      await db.match.update({
        where: { id: r1.matches[0].id },
        data: { status: MatchStatus.COMPLETED, winnerTeamId: r1.matches[0].teamAId },
      });

      await expect(
        generateFixtures({
          tournamentId,
          userId: organizerUserId,
          input: { roundNumber: 2, mode: "REGISTRATION_ORDER" },
        })
      ).rejects.toMatchObject({ code: "PRIOR_ROUND_INCOMPLETE" });

      // Finish second match via WALKOVER -> now advancing succeeds
      await recordWalkover({
        tournamentId,
        matchId: r1.matches[1].id,
        userId: organizerUserId,
        input: { winnerTeamId: r1.matches[1].teamAId! },
      });

      const r2 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: { roundNumber: 2, mode: "REGISTRATION_ORDER" },
      });
      expect(r2.matchCount).toBe(1);
    });

    it("auto-assigns exact Byes when targetSize is specified (e.g., 6 teams -> targetSize 4 gives 2 Byes + 2 matches)", async () => {
      for (let i = 1; i <= 6; i++) {
        await db.tournamentTeam.create({
          data: {
            tournamentId,
            name: `টার্গেট দল ${i}`,
            shortName: `TD${i}`,
            joinCode: `td-${i}-${Date.now()}`,
            registrationOrder: i,
            approvalStatus: "APPROVED",
          },
        });
      }

      const r1 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 1,
          mode: "REGISTRATION_ORDER",
          targetSize: 4,
        },
      });

      expect(r1.byeCount).toBe(2);
      expect(r1.matchCount).toBe(2);
    });

    it(
      "clears stale luckyLoserRound and recomputes isEliminated when recreating a round without that lucky loser",
      async () => {
      for (let i = 1; i <= 6; i++) {
        await db.tournamentTeam.create({
          data: {
            tournamentId,
            name: `রিক্রিয়েট দল ${i}`,
            shortName: `RC${i}`,
            joinCode: `rc-${i}-${Date.now()}`,
            registrationOrder: i,
            approvalStatus: "APPROVED",
          },
        });
      }

      const r1 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: { roundNumber: 1, mode: "REGISTRATION_ORDER" },
      });

      for (const m of r1.matches) {
        await recordWalkover({
          tournamentId,
          matchId: m.id,
          userId: organizerUserId,
          input: { winnerTeamId: m.teamAId! },
        });
      }

      const r2Candidates = await getEligibleTeamsForRound(tournamentId, 2);
      const ll1 = r2Candidates.eliminatedTeamsFromPriorRound[0];
      const ll2 = r2Candidates.eliminatedTeamsFromPriorRound[1];

      // Create Round 2 with ll1 as lucky loser
      await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 2,
          mode: "REGISTRATION_ORDER",
          luckyLoserTeamIds: [ll1.id],
        },
      });

      let ll1Row = await db.tournamentTeam.findUnique({ where: { id: ll1.id } });
      expect(ll1Row?.luckyLoserRound).toBe(2);
      expect(ll1Row?.isEliminated).toBe(false);

      // Recreate Round 2 with ll2 instead of ll1
      await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 2,
          mode: "REGISTRATION_ORDER",
          luckyLoserTeamIds: [ll2.id],
          recreate: true,
        },
      });

      ll1Row = await db.tournamentTeam.findUnique({ where: { id: ll1.id } });
      const ll2Row = await db.tournamentTeam.findUnique({ where: { id: ll2.id } });

      expect(ll1Row?.luckyLoserRound).toBeNull();
      expect(ll1Row?.isEliminated).toBe(true);
      expect(ll2Row?.luckyLoserRound).toBe(2);
      expect(ll2Row?.isEliminated).toBe(false);
    }, 20000);
  });

  describe("7. Batch 2: Lottery Transparency, PRNG Seed/Audit, Manual Mode Coverage & Knockout Unresolved Guards", () => {
    it("guarantees deterministic lottery pairings with identical drawSeed and logs fixtures_generated audit event", async () => {
      const teams = [];
      for (let i = 1; i <= 6; i++) {
        teams.push(
          await db.tournamentTeam.create({
            data: {
              tournamentId,
              name: `লটারি দল ${i}`,
              shortName: `LOT${i}`,
              joinCode: `lot-${i}-${Date.now()}`,
              registrationOrder: i,
              approvalStatus: "APPROVED",
            },
          })
        );
      }

      const seed = "audit-draw-seed-2026-xyz";
      const gen1 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 1,
          mode: "DIGITAL_LOTTERY",
          drawSeed: seed,
        },
      });

      expect(gen1.drawSeed).toBe(seed);
      expect(gen1.drawSummary).toBeDefined();
      expect(gen1.drawSummary?.totalTeams).toBe(6);
      expect(gen1.drawSummary?.matchCount).toBe(3);
      expect(gen1.drawSummary?.byeTeamsCount).toBe(0);
      expect(gen1.byeCount).toBe(0);

      const pairings1 = gen1.matches.map((m) => `${m.teamAId}_vs_${m.teamBId}`).sort();

      // Recreate with identical seed
      const gen2 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 1,
          mode: "DIGITAL_LOTTERY",
          drawSeed: seed,
          recreate: true,
        },
      });

      const pairings2 = gen2.matches.map((m) => `${m.teamAId}_vs_${m.teamBId}`).sort();
      expect(pairings2).toEqual(pairings1);

      // Verify AnalyticsEvent was created for audit
      const auditLog = await db.analyticsEvent.findFirst({
        where: {
          tournamentId,
          eventName: "fixtures_generated",
        },
        orderBy: { createdAt: "desc" },
      });

      expect(auditLog).not.toBeNull();
      const meta = auditLog?.metaJson as Record<string, unknown>;
      expect(meta?.drawSeed).toBe(seed);
      expect(meta?.mode).toBe("DIGITAL_LOTTERY");
      expect(meta?.roundNumber).toBe(1);
    }, 20000);

    it("blocks recreation when downstream rounds already exist (DOWNSTREAM_ROUNDS_EXIST)", async () => {
      for (let i = 1; i <= 4; i++) {
        await db.tournamentTeam.create({
          data: {
            tournamentId,
            name: `ডাউনস্ট্রিম দল ${i}`,
            shortName: `DS${i}`,
            joinCode: `ds-${i}-${Date.now()}`,
            registrationOrder: i,
            approvalStatus: "APPROVED",
          },
        });
      }

      const r1 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: { roundNumber: 1, mode: "REGISTRATION_ORDER" },
      });

      for (const m of r1.matches) {
        await recordWalkover({
          tournamentId,
          matchId: m.id,
          userId: organizerUserId,
          input: { winnerTeamId: m.teamAId! },
        });
      }

      // Generate round 2
      await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: { roundNumber: 2, mode: "REGISTRATION_ORDER" },
      });

      // Now attempting to recreate round 1 must fail
      await expect(
        generateFixtures({
          tournamentId,
          userId: organizerUserId,
          input: { roundNumber: 1, mode: "REGISTRATION_ORDER", recreate: true },
        })
      ).rejects.toMatchObject({ code: "DOWNSTREAM_ROUNDS_EXIST" });
    }, 20000);

    it("blocks recreation when round has active or finished matches (ROUND_ALREADY_ACTIVE)", async () => {
      for (let i = 1; i <= 4; i++) {
        await db.tournamentTeam.create({
          data: {
            tournamentId,
            name: `অ্যাক্টিভ দল ${i}`,
            shortName: `ACT${i}`,
            joinCode: `act-${i}-${Date.now()}`,
            registrationOrder: i,
            approvalStatus: "APPROVED",
          },
        });
      }

      const r1 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: { roundNumber: 1, mode: "REGISTRATION_ORDER" },
      });

      // Mark one match FINISHED via walkover
      await recordWalkover({
        tournamentId,
        matchId: r1.matches[0].id,
        userId: organizerUserId,
        input: { winnerTeamId: r1.matches[0].teamAId! },
      });

      await expect(
        generateFixtures({
          tournamentId,
          userId: organizerUserId,
          input: { roundNumber: 1, mode: "REGISTRATION_ORDER", recreate: true },
        })
      ).rejects.toMatchObject({ code: "ROUND_ALREADY_ACTIVE" });
    }, 20000);

    it("enforces full team coverage in MANUAL mode (rejects uncovered teams, succeeds when covered)", async () => {
      const teams = [];
      for (let i = 1; i <= 4; i++) {
        teams.push(
          await db.tournamentTeam.create({
            data: {
              tournamentId,
              name: `ম্যানুয়াল কভারেজ দল ${i}`,
              shortName: `MC${i}`,
              joinCode: `mc-${i}-${Date.now()}`,
              registrationOrder: i,
              approvalStatus: "APPROVED",
            },
          })
        );
      }

      // 1. Only pair teams 0 and 1, leaving teams 2 and 3 omitted -> fails
      await expect(
        generateFixtures({
          tournamentId,
          userId: organizerUserId,
          input: {
            roundNumber: 1,
            mode: "MANUAL",
            manualPairs: [{ teamAId: teams[0].id, teamBId: teams[1].id }],
          },
        })
      ).rejects.toMatchObject({
        code: "UNCOVERED_TEAMS_IN_MANUAL_MODE",
      });

      // 2. Pair teams 0 and 1, and assign byes to teams 2 and 3 -> succeeds
      const result = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: {
          roundNumber: 1,
          mode: "MANUAL",
          manualPairs: [{ teamAId: teams[0].id, teamBId: teams[1].id }],
          byeTeamIds: [teams[2].id, teams[3].id],
        },
      });

      expect(result.matchCount).toBe(1);
      expect(result.byeCount).toBe(2);
      const regularMatch = result.matches.find((m) => !m.isBye);
      expect(regularMatch?.teamAId).toBe(teams[0].id);
      expect(regularMatch?.teamBId).toBe(teams[1].id);
      const byeMatches = result.matches.filter((m) => m.isBye);
      expect(byeMatches.map((b) => b.teamAId).sort()).toEqual([teams[2].id, teams[3].id].sort());
    }, 20000);

    it("enforces TARGET_SIZE_MISMATCH when manual/custom advancing count does not equal targetSize", async () => {
      const teams = [];
      for (let i = 1; i <= 6; i++) {
        teams.push(
          await db.tournamentTeam.create({
            data: {
              tournamentId,
              name: `টার্গেট মিসম্যাচ দল ${i}`,
              shortName: `TM${i}`,
              joinCode: `tm-mis-${i}-${Date.now()}`,
              registrationOrder: i,
              approvalStatus: "APPROVED",
            },
          })
        );
      }

      // 6 teams: If targetSize is 4, advancing teams must be exactly 4 (e.g. 2 matches + 2 byes = 4).
      // If manual mode configures 3 matches + 0 byes, advancing count is 3 != 4 -> TARGET_SIZE_MISMATCH
      await expect(
        generateFixtures({
          tournamentId,
          userId: organizerUserId,
          input: {
            roundNumber: 1,
            mode: "MANUAL",
            targetSize: 4,
            manualPairs: [
              { teamAId: teams[0].id, teamBId: teams[1].id },
              { teamAId: teams[2].id, teamBId: teams[3].id },
              { teamAId: teams[4].id, teamBId: teams[5].id },
            ],
          },
        })
      ).rejects.toMatchObject({
        code: "TARGET_SIZE_MISMATCH",
      });
    }, 20000);

    it("prevents advancing when prior round has an unresolved finished match (UNRESOLVED_KNOCKOUT_MATCH)", async () => {
      const teams = [];
      for (let i = 1; i <= 4; i++) {
        teams.push(
          await db.tournamentTeam.create({
            data: {
              tournamentId,
              name: `আনরিজলভড দল ${i}`,
              shortName: `UNR${i}`,
              joinCode: `unr-${i}-${Date.now()}`,
              registrationOrder: i,
              approvalStatus: "APPROVED",
            },
          })
        );
      }

      const r1 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: { roundNumber: 1, mode: "REGISTRATION_ORDER" },
      });

      // Match 0 finished with winner
      await recordWalkover({
        tournamentId,
        matchId: r1.matches[0].id,
        userId: organizerUserId,
        input: { winnerTeamId: r1.matches[0].teamAId! },
      });

      // Match 1 finished as ABANDONED without a winner (edge case in database)
      await db.match.update({
        where: { id: r1.matches[1].id },
        data: {
          status: MatchStatus.ABANDONED,
          resultType: MatchResultType.ABANDONED,
          winnerTeamId: null,
        },
      });

      // Check getEligibleTeamsForRound
      const eligible = await getEligibleTeamsForRound(tournamentId, 2);
      expect(eligible.priorRoundCompleted).toBe(false);
      expect(eligible.unresolvedMatches.length).toBe(1);
      expect(eligible.unresolvedMatches[0].id).toBe(r1.matches[1].id);

      // Attempting to generate Round 2 throws UNRESOLVED_KNOCKOUT_MATCH
      await expect(
        generateFixtures({
          tournamentId,
          userId: organizerUserId,
          input: { roundNumber: 2, mode: "REGISTRATION_ORDER" },
        })
      ).rejects.toMatchObject({
        code: "UNRESOLVED_KNOCKOUT_MATCH",
      });

      // Once Match 1 resolves a winner, Round 2 generation succeeds
      await db.match.update({
        where: { id: r1.matches[1].id },
        data: {
          winnerTeamId: r1.matches[1].teamAId!,
        },
      });

      const r2 = await generateFixtures({
        tournamentId,
        userId: organizerUserId,
        input: { roundNumber: 2, mode: "REGISTRATION_ORDER" },
      });

      expect(r2.matchCount).toBe(1);
    }, 20000);
  });
});


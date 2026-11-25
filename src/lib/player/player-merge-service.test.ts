import { describe, it, expect, beforeEach } from "vitest";
import { db } from "@/lib/db";
import {
  MatchStatus,
  TournamentStatus,
  TeamApprovalStatus,
  StaffRole,
} from "@prisma/client";
import { generateKhelaghorId } from "@/lib/security/khelaghor-id";
import {
  mergeDuplicatePlayers,
  searchPlayersForMerge,
  getPlayerMergePreview,
  PlayerMergeServiceError,
} from "./player-merge-service";

describe("Task P.2: Admin Duplicate-Player Merge Tool", () => {
  let ownerUserId: string;
  let scorerUserId: string;
  let strangerUserId: string;
  let tournamentId: string;
  let tournament2Id: string;
  let team1Id: string;
  let team2Id: string;
  let match1Id: string;
  let match2Id: string;

  beforeEach(async () => {
    // 1. Create Owner & Scorer users
    const owner = await db.user.create({
      data: {
        name: "আয়োজক প্রধান",
        email: `merge-owner-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    ownerUserId = owner.id;

    const scorer = await db.user.create({
      data: {
        name: "স্কোরার হাসান",
        email: `merge-scorer-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    scorerUserId = scorer.id;

    const stranger = await db.user.create({
      data: {
        name: "অপরিচিত দর্শক",
        email: `merge-stranger-${Date.now()}-${Math.random()}@khelaghor.test`,
      },
    });
    strangerUserId = stranger.id;

    // 2. Create Tournament 1
    const tournament = await db.tournament.create({
      data: {
        name: "বিজয় দিবস ক্রিকেট ২০২৬",
        slug: `bijoy-merge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        organizerId: ownerUserId,
        status: TournamentStatus.ONGOING,
        rulesJson: {
          teamsCount: 8,
          playersPerTeam: 9,
          oversPerInnings: 8,
          ballsPerOver: 6,
          maxOversPerBowler: 2,
          lastManStands: false,
          wideRuns: 1,
          noBallRuns: 1,
        },
        staff: {
          createMany: {
            data: [
              { userId: ownerUserId, role: StaffRole.OWNER, label: "Main Owner" },
              { userId: scorerUserId, role: StaffRole.SCORER, label: "Field Scorer" },
            ],
          },
        },
      },
    });
    tournamentId = tournament.id;

    // 3. Create Tournament 2 (for multi-tournament tests)
    const t2 = await db.tournament.create({
      data: {
        name: "বসন্ত কাপ ২০২৬",
        slug: `spring-merge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        organizerId: ownerUserId,
        status: TournamentStatus.ONGOING,
        rulesJson: {
          teamsCount: 8,
          playersPerTeam: 9,
          oversPerInnings: 8,
          ballsPerOver: 6,
          maxOversPerBowler: 2,
          lastManStands: false,
          wideRuns: 1,
          noBallRuns: 1,
        },
        staff: {
          create: {
            userId: ownerUserId,
            role: StaffRole.OWNER,
            label: "Main Owner",
          },
        },
      },
    });
    tournament2Id = t2.id;

    // 4. Create Teams
    const team1 = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "মিরপুর টাইগার্স",
        shortName: "MTG",
        joinCode: `mtg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        approvalStatus: TeamApprovalStatus.APPROVED,
      },
    });
    team1Id = team1.id;

    const team2 = await db.tournamentTeam.create({
      data: {
        tournamentId: tournament2Id,
        name: "গুলশান রাইডার্স",
        shortName: "GLS",
        joinCode: `gls-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        approvalStatus: TeamApprovalStatus.APPROVED,
      },
    });
    team2Id = team2.id;

    // 5. Create Matches
    const match1 = await db.match.create({
      data: {
        tournamentId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        teamAId: team1Id,
        status: MatchStatus.COMPLETED,
      },
    });
    match1Id = match1.id;

    const match2 = await db.match.create({
      data: {
        tournamentId: tournament2Id,
        matchNo: 1,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        teamAId: team2Id,
        status: MatchStatus.COMPLETED,
      },
    });
    match2Id = match2.id;
  });

  // Helper to create test player
  async function createTestPlayer(name: string, area = "মিরপুর", isMinor = false) {
    const tempId = `TEMP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const shadow = await db.player.create({
      data: {
        name,
        area,
        isMinor,
        khelaghorId: tempId,
      },
    });
    let seq = shadow.seqNo;
    let finalKhelaghorId = generateKhelaghorId(seq);
    let attempts = 0;
    while (attempts < 50) {
      const collision = await db.player.findUnique({
        where: { khelaghorId: finalKhelaghorId },
        select: { id: true },
      });
      if (!collision || collision.id === shadow.id) {
        break;
      }
      const nextSeqRes = await db.$queryRaw<Array<{ nextval: bigint }>>`
        SELECT nextval('"Player_seqNo_seq"')
      `;
      seq = Number(nextSeqRes[0].nextval);
      finalKhelaghorId = generateKhelaghorId(seq);
      attempts++;
    }
    return await db.player.update({
      where: { id: shadow.id },
      data: { khelaghorId: finalKhelaghorId },
    });
  }

  describe("1. Core Done Criteria: Same Team Collision Resolution", () => {
    it("merges two duplicate players in the same team with zero unique-constraint errors", async () => {
      // Create primary player A and duplicate player B
      const playerA = await createTestPlayer("রাকিব হাসান", "মিরপুর ১০");
      const playerB = await createTestPlayer("মোঃ রাকিব হাসান", "মিরপুর ১০");

      // Both players are enrolled in Team 1 (same team and same tournament)
      await db.squadMember.create({
        data: {
          tournamentId,
          teamId: team1Id,
          playerId: playerA.id,
          isCaptain: true,
        },
      });

      await db.squadMember.create({
        data: {
          tournamentId,
          teamId: team1Id,
          playerId: playerB.id,
          isCaptain: false,
        },
      });

      // Execute merge
      const result = await mergeDuplicatePlayers({
        tournamentId,
        primaryPlayerId: playerA.id,
        duplicatePlayerId: playerB.id,
        userId: ownerUserId,
      });

      expect(result.success).toBe(true);
      expect(result.statsPreserved.droppedSquadConflicts).toBe(1);

      // Verify Player A still has their SquadMember row in Team 1
      const aSquad = await db.squadMember.findUnique({
        where: {
          teamId_playerId: {
            teamId: team1Id,
            playerId: playerA.id,
          },
        },
      });
      expect(aSquad).not.toBeNull();
      expect(aSquad?.isCaptain).toBe(true);

      // Verify Player B's conflicting SquadMember row in Team 1 is removed
      const bSquad = await db.squadMember.findFirst({
        where: {
          teamId: team1Id,
          playerId: playerB.id,
        },
      });
      expect(bSquad).toBeNull();

      // Verify Player B is soft-deleted and marked as merged into Player A
      const bPlayer = await db.player.findFirst({
        where: { id: playerB.id, deletedAt: { not: null } },
      });
      expect(bPlayer).not.toBeNull();
      expect(bPlayer?.deletedAt).not.toBeNull();
      expect(bPlayer?.mergedIntoPlayerId).toBe(playerA.id);
    });
  });

  describe("2. Core Done Criteria: Same Match Collision & Preserving Primary Stats", () => {
    it("merges two duplicate players in the same match preserving primary stats", async () => {
      const playerA = await createTestPlayer("সাকিব আল হাসান", "মাগুরা");
      const playerB = await createTestPlayer("সাকিব হাসান", "মাগুরা");

      // Enroll both in Team 1
      await db.squadMember.create({
        data: {
          tournamentId,
          teamId: team1Id,
          playerId: playerA.id,
        },
      });
      await db.squadMember.create({
        data: {
          tournamentId,
          teamId: team1Id,
          playerId: playerB.id,
        },
      });

      // Both players appeared in Match 1's lineup
      await db.matchLineup.create({
        data: {
          matchId: match1Id,
          teamId: team1Id,
          playerId: playerA.id,
          battingOrder: 1,
          isPlayingXI: true,
        },
      });

      await db.matchLineup.create({
        data: {
          matchId: match1Id,
          teamId: team1Id,
          playerId: playerB.id,
          battingOrder: 2,
          isPlayingXI: true,
        },
      });

      // Both players recorded stats in Match 1:
      // Player A scored 52 runs, took 2 wickets
      await db.playerMatchStats.create({
        data: {
          matchId: match1Id,
          teamId: team1Id,
          playerId: playerA.id,
          runs: 52,
          ballsFaced: 25,
          fours: 6,
          sixes: 3,
          wickets: 2,
          ballsBowled: 12,
          runsConceded: 14,
          impactPoints: 78.5,
        },
      });

      // Player B recorded stats: 10 runs, 0 wickets
      await db.playerMatchStats.create({
        data: {
          matchId: match1Id,
          teamId: team1Id,
          playerId: playerB.id,
          runs: 10,
          ballsFaced: 12,
          fours: 1,
          sixes: 0,
          wickets: 0,
          ballsBowled: 6,
          runsConceded: 18,
          impactPoints: 10,
        },
      });

      // Execute merge
      const result = await mergeDuplicatePlayers({
        tournamentId,
        primaryPlayerId: playerA.id,
        duplicatePlayerId: playerB.id,
        userId: ownerUserId,
      });

      expect(result.success).toBe(true);
      expect(result.statsPreserved.droppedLineupConflicts).toBe(1);
      expect(result.statsPreserved.droppedStatConflicts).toBe(1);

      // Verify Player A's stats in Match 1 are strictly preserved
      const aStats = await db.playerMatchStats.findUnique({
        where: {
          matchId_playerId: {
            matchId: match1Id,
            playerId: playerA.id,
          },
        },
      });

      expect(aStats).not.toBeNull();
      expect(aStats?.runs).toBe(52); // PRESERVED!
      expect(aStats?.wickets).toBe(2); // PRESERVED!
      expect(aStats?.impactPoints).toBe(78.5); // PRESERVED!

      // Verify B's stats row in Match 1 was deleted to prevent unique-constraint clash
      const bStats = await db.playerMatchStats.findFirst({
        where: {
          matchId: match1Id,
          playerId: playerB.id,
        },
      });
      expect(bStats).toBeNull();
    });
  });

  describe("3. Non-Colliding Multi-Match, Multi-Team & MoM Reassignment", () => {
    it("cleanly reassigns distinct squads, lineups, stats, and MoM from B to A", async () => {
      const playerA = await createTestPlayer("মুশফিকুর রহিম", "বগুড়া");
      const playerB = await createTestPlayer("মুশফিক রহিম", "বগুড়া");

      // Player A is in Team 1 (Tournament 1)
      await db.squadMember.create({
        data: {
          tournamentId,
          teamId: team1Id,
          playerId: playerA.id,
        },
      });

      // Player B is in Team 1 (Tournament 1) AND Team 2 (Tournament 2, same owner)
      await db.squadMember.create({
        data: {
          tournamentId,
          teamId: team1Id,
          playerId: playerB.id,
        },
      });
      await db.squadMember.create({
        data: {
          tournamentId: tournament2Id,
          teamId: team2Id,
          playerId: playerB.id,
        },
      });

      // Player B played in Match 2 (where A did not play)
      await db.matchLineup.create({
        data: {
          matchId: match2Id,
          teamId: team2Id,
          playerId: playerB.id,
          battingOrder: 4,
          isPlayingXI: true,
        },
      });

      await db.playerMatchStats.create({
        data: {
          matchId: match2Id,
          teamId: team2Id,
          playerId: playerB.id,
          runs: 45,
          ballsFaced: 20,
          wickets: 3,
        },
      });

      // Player B was awarded MoM in Match 2
      await db.match.update({
        where: { id: match2Id },
        data: { momPlayerId: playerB.id },
      });

      // Execute merge
      const result = await mergeDuplicatePlayers({
        tournamentId,
        primaryPlayerId: playerA.id,
        duplicatePlayerId: playerB.id,
        userId: ownerUserId,
      });

      expect(result.success).toBe(true);
      expect(result.statsPreserved.reassignedSquads).toBe(1);
      expect(result.statsPreserved.reassignedLineups).toBe(1);
      expect(result.statsPreserved.reassignedStats).toBe(1);
      expect(result.statsPreserved.updatedMomMatches).toBe(1);

      // Verify Match 2 lineup is now assigned to Player A
      const reassignedLineup = await db.matchLineup.findUnique({
        where: {
          matchId_playerId: {
            matchId: match2Id,
            playerId: playerA.id,
          },
        },
      });
      expect(reassignedLineup).not.toBeNull();

      // Verify Match 2 stats are now assigned to Player A
      const reassignedStats = await db.playerMatchStats.findUnique({
        where: {
          matchId_playerId: {
            matchId: match2Id,
            playerId: playerA.id,
          },
        },
      });
      expect(reassignedStats).not.toBeNull();
      expect(reassignedStats?.runs).toBe(45);
      expect(reassignedStats?.wickets).toBe(3);

      // Verify Match 2 MoM now points to Player A
      const updatedMatch2 = await db.match.findUnique({
        where: { id: match2Id },
      });
      expect(updatedMatch2?.momPlayerId).toBe(playerA.id);

      // Verify Player A's career stats cache was updated
      const updatedA = await db.player.findUnique({
        where: { id: playerA.id },
      });
      const career = updatedA?.careerStatsJson as {
        matchesFromLineup: number;
        runs: number;
        wickets: number;
        momCount: number;
      };
      expect(career.runs).toBe(45);
      expect(career.wickets).toBe(3);
      expect(career.momCount).toBe(1);
    });
  });

  describe("4. Edge Cases: Self-Merge, Deleted & Already-Merged Rejection", () => {
    it("rejects merging player into self", async () => {
      const playerA = await createTestPlayer("তামিম ইকবাল");

      await expect(
        mergeDuplicatePlayers({
          tournamentId,
          primaryPlayerId: playerA.id,
          duplicatePlayerId: playerA.id,
          userId: ownerUserId,
        })
      ).rejects.toThrow(PlayerMergeServiceError);
    });

    it("rejects merging if duplicate player is already merged", async () => {
      const playerA = await createTestPlayer("মাহমুদুল্লাহ রিয়াদ");
      const playerB = await createTestPlayer("মাহমুদুল্লাহ");
      const playerC = await createTestPlayer("রিয়াদ");

      await db.squadMember.createMany({
        data: [
          { tournamentId, teamId: team1Id, playerId: playerA.id },
          { tournamentId, teamId: team1Id, playerId: playerB.id },
          { tournamentId, teamId: team1Id, playerId: playerC.id },
        ],
      });

      // Merge B into A first
      await mergeDuplicatePlayers({
        tournamentId,
        primaryPlayerId: playerA.id,
        duplicatePlayerId: playerB.id,
        userId: ownerUserId,
      });

      // Attempt to merge B into C (should fail because B is already merged)
      await expect(
        mergeDuplicatePlayers({
          tournamentId,
          primaryPlayerId: playerC.id,
          duplicatePlayerId: playerB.id,
          userId: ownerUserId,
        })
      ).rejects.toThrow(PlayerMergeServiceError);
    });

    it("blocks merging two distinct real claimed user accounts", async () => {
      const user1 = await db.user.create({
        data: {
          name: "রিয়েল ইউজার ১",
          email: `u1-${Date.now()}@khelaghor.test`,
        },
      });
      const user2 = await db.user.create({
        data: {
          name: "রিয়েল ইউজার ২",
          email: `u2-${Date.now()}@khelaghor.test`,
        },
      });

      const playerA = await db.player.create({
        data: {
          name: "প্লেয়ার ১",
          khelaghorId: `KG-U1-${Date.now()}`,
          userId: user1.id,
        },
      });

      const playerB = await db.player.create({
        data: {
          name: "প্লেয়ার ২",
          khelaghorId: `KG-U2-${Date.now()}`,
          userId: user2.id,
        },
      });

      await expect(
        mergeDuplicatePlayers({
          tournamentId,
          primaryPlayerId: playerA.id,
          duplicatePlayerId: playerB.id,
          userId: ownerUserId,
        })
      ).rejects.toThrow(PlayerMergeServiceError);
    });
  });

  describe("5. Staff Authority Guard", () => {
    it("rejects non-staff user with 403 NOT_STAFF", async () => {
      const playerA = await createTestPlayer("তাসকিন আহমেদ");
      const playerB = await createTestPlayer("তাসকিন");

      await expect(
        mergeDuplicatePlayers({
          tournamentId,
          primaryPlayerId: playerA.id,
          duplicatePlayerId: playerB.id,
          userId: strangerUserId,
        })
      ).rejects.toThrow(PlayerMergeServiceError);
    });
  });

  describe("6. Search & Preview API with Privacy Safeguards", () => {
    it("finds players associated with organizer's tournaments by name/area without leaking private fields", async () => {
      const playerA = await createTestPlayer("মেহেদী হাসান মিরাজ", "খুলনা");
      await db.squadMember.create({
        data: {
          tournamentId,
          teamId: team1Id,
          playerId: playerA.id,
        },
      });

      const results = await searchPlayersForMerge({
        tournamentId,
        query: "মিরাজ",
        userId: scorerUserId,
      });

      expect(results.length).toBeGreaterThan(0);
      const found = results.find((r) => r.id === playerA.id);
      expect(found).toBeDefined();
      expect(found?.name).toBe("মেহেদী হাসান মিরাজ");
      expect(found?.khelaghorId).toBe(playerA.khelaghorId);

      // Verify privacy invariants: no phone or private keys in search item
      const itemKeys = Object.keys(found || {});
      expect(itemKeys).not.toContain("phoneHmac");
      expect(itemKeys).not.toContain("captainPhoneHmac");
      expect(itemKeys).not.toContain("joinCode");
      expect(itemKeys).not.toContain("userId");
    });

    it("blocks name/area enumeration of unassociated players, minors, and non-public profiles, while allowing exact KG-ID lookup for adult public players", async () => {
      const outsiderPlayer = await createTestPlayer("আউটসাইডার খেলোয়াড় ইউনিক", "রাজশাহী");
      const minorPlayer = await createTestPlayer("অপ্রাপ্তবয়স্ক খেলোয়াড়", "ঢাকা");
      await db.player.update({
        where: { id: minorPlayer.id },
        data: { isMinor: true, hidePhotoPublicly: true },
      });
      await db.squadMember.create({
        data: {
          tournamentId,
          teamId: team1Id,
          playerId: minorPlayer.id,
        },
      });

      const privatePlayer = await createTestPlayer("গোপন খেলোয়াড় প্রাইভেট", "সিলেট");
      await db.player.update({
        where: { id: privatePlayer.id },
        data: { isPublic: false },
      });
      await db.squadMember.create({
        data: {
          tournamentId,
          teamId: team2Id,
          playerId: privatePlayer.id,
        },
      });

      // Outsider cannot be found by name
      const outsiderByName = await searchPlayersForMerge({
        tournamentId,
        query: "আউটসাইডার",
        userId: scorerUserId,
      });
      expect(outsiderByName.find((p) => p.id === outsiderPlayer.id)).toBeUndefined();

      // Outsider CAN be found by exact KG-ID
      const outsiderByKg = await searchPlayersForMerge({
        tournamentId,
        query: outsiderPlayer.khelaghorId,
        userId: scorerUserId,
      });
      expect(outsiderByKg.find((p) => p.id === outsiderPlayer.id)).toBeDefined();

      // Minor and private players are excluded even by name or exact KG-ID
      const minorByName = await searchPlayersForMerge({
        tournamentId,
        query: "অপ্রাপ্তবয়স্ক",
        userId: scorerUserId,
      });
      expect(minorByName.find((p) => p.id === minorPlayer.id)).toBeUndefined();

      const minorByKg = await searchPlayersForMerge({
        tournamentId,
        query: minorPlayer.khelaghorId,
        userId: scorerUserId,
      });
      expect(minorByKg.find((p) => p.id === minorPlayer.id)).toBeUndefined();

      const privateByKg = await searchPlayersForMerge({
        tournamentId,
        query: privatePlayer.khelaghorId,
        userId: scorerUserId,
      });
      expect(privateByKg.find((p) => p.id === privatePlayer.id)).toBeUndefined();
    });

    it("gets player merge preview with accurate stats counts", async () => {
      const playerA = await createTestPlayer("মুস্তাফিজুর রহমান", "সাতক্ষীরা");

      const preview = await getPlayerMergePreview({
        tournamentId,
        playerId: playerA.id,
        userId: scorerUserId,
      });

      expect(preview.id).toBe(playerA.id);
      expect(preview.name).toBe("মুস্তাফিজুর রহমান");
      expect(preview.matchesCount).toBe(0);
      expect(preview.totalRuns).toBe(0);
      expect(preview.totalWickets).toBe(0);
    });
  });

  describe("7. Cross-Tournament & Cross-Tenant IDOR Prevention", () => {
    it("rejects with 400 PLAYER_NOT_IN_TOURNAMENT when duplicatePlayerId is not an active SquadMember in tournamentId", async () => {
      const playerA = await createTestPlayer("লিটন দাস", "দিনাজপুর");
      const playerB = await createTestPlayer("লিটন কুমার", "দিনাজপুর");

      await db.squadMember.create({
        data: { tournamentId, teamId: team1Id, playerId: playerA.id },
      });
      // playerB is only in tournament2Id, NOT tournamentId
      await db.squadMember.create({
        data: { tournamentId: tournament2Id, teamId: team2Id, playerId: playerB.id },
      });

      await expect(
        mergeDuplicatePlayers({
          tournamentId,
          primaryPlayerId: playerA.id,
          duplicatePlayerId: playerB.id,
          userId: ownerUserId,
        })
      ).rejects.toMatchObject({
        status: 400,
        code: "PLAYER_NOT_IN_TOURNAMENT",
      });
    });

    it("rejects with 403 CROSS_TENANT_MERGE_FORBIDDEN when non-founder tries to merge duplicatePlayerId active in another organizer's tournament", async () => {
      const otherOrganizer = await db.user.create({
        data: {
          name: "অন্য আয়োজক",
          email: `other-org-${Date.now()}-${Math.random()}@khelaghor.test`,
        },
      });

      const victimTournament = await db.tournament.create({
        data: {
          name: "ভিকটিম টুর্নামেন্ট ২০২৬",
          slug: `victim-merge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          organizerId: otherOrganizer.id,
          status: TournamentStatus.ONGOING,
          rulesJson: {
            playersPerTeam: 9,
            oversPerInnings: 8,
            ballsPerOver: 6,
            maxOversPerBowler: 2,
          },
          staff: {
            create: {
              userId: otherOrganizer.id,
              role: StaffRole.OWNER,
              label: "Victim Owner",
            },
          },
        },
      });

      const victimTeam = await db.tournamentTeam.create({
        data: {
          tournamentId: victimTournament.id,
          name: "ভিকটিম একাদশ",
          shortName: "VCT",
          joinCode: `vct-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          approvalStatus: TeamApprovalStatus.APPROVED,
        },
      });

      const playerA = await createTestPlayer("নাজমুল হোসেন", "রাজশাহী");
      const playerB = await createTestPlayer("শান্ত", "রাজশাহী");

      // Both are in ownerUserId's tournamentId
      await db.squadMember.createMany({
        data: [
          { tournamentId, teamId: team1Id, playerId: playerA.id },
          { tournamentId, teamId: team1Id, playerId: playerB.id },
        ],
      });

      // playerB is ALSO active in otherOrganizer's tournament
      await db.squadMember.create({
        data: {
          tournamentId: victimTournament.id,
          teamId: victimTeam.id,
          playerId: playerB.id,
        },
      });

      await expect(
        mergeDuplicatePlayers({
          tournamentId,
          primaryPlayerId: playerA.id,
          duplicatePlayerId: playerB.id,
          userId: ownerUserId,
        })
      ).rejects.toMatchObject({
        status: 403,
        code: "CROSS_TENANT_MERGE_FORBIDDEN",
      });
    });
  });
});

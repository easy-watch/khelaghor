import { db } from "@/lib/db";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { bn } from "@/lib/i18n/bn";
import { MergePlayersInputSchema } from "./player-merge-schema";
import { parseKhelaghorId } from "@/lib/security/khelaghor-id";
import { isFounderEmail } from "@/lib/auth/founder";

export class PlayerMergeServiceError extends Error {
  readonly status: 400 | 401 | 403 | 404;
  readonly code: string;

  constructor(
    message: string,
    status: 400 | 401 | 403 | 404,
    code: string
  ) {
    super(message);
    this.name = "PlayerMergeServiceError";
    this.status = status;
    this.code = code;
  }
}

export interface PlayerSearchItem {
  id: string;
  name: string;
  khelaghorId: string;
  area: string | null;
  playingRole: string;
  isMinor: boolean;
  teams: {
    teamId: string;
    teamName: string;
    tournamentId: string;
    tournamentName: string;
    isCaptain: boolean;
  }[];
  matchesCount: number;
  totalRuns: number;
  totalWickets: number;
  momCount: number;
}

export interface MergeResultSummary {
  success: boolean;
  message: string;
  primaryPlayer: {
    id: string;
    name: string;
    khelaghorId: string;
  };
  mergedPlayer: {
    id: string;
    name: string;
    khelaghorId: string;
  };
  statsPreserved: {
    reassignedSquads: number;
    droppedSquadConflicts: number;
    reassignedLineups: number;
    droppedLineupConflicts: number;
    reassignedStats: number;
    droppedStatConflicts: number;
    updatedMomMatches: number;
  };
}

/**
 * Searches players available for merging within a tournament context.
 * Strictly avoids leaking raw phones, captainPhoneHmac, joinCode, or U18 photos.
 */
export async function searchPlayersForMerge({
  tournamentId,
  query,
  userId,
}: {
  tournamentId: string;
  query: string;
  userId: string | null | undefined;
}): Promise<PlayerSearchItem[]> {
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });
  if (!authCheck.authorized) {
    throw new PlayerMergeServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      authCheck.error?.status || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  const trimmed = query.trim();
  if (!trimmed || !userId) {
    return [];
  }

  const parsedKgId = parseKhelaghorId(trimmed);

  const players = await db.player.findMany({
    where: {
      deletedAt: null,
      mergedIntoPlayerId: null,
      isMinor: false,
      isPublic: true,
      ...(parsedKgId
        ? {
            khelaghorId: trimmed.toUpperCase(),
          }
        : {
            squadMemberships: {
              some: {
                isActive: true,
                tournament: {
                  deletedAt: null,
                  staff: {
                    some: {
                      userId,
                      isActive: true,
                    },
                  },
                },
              },
            },
            OR: [
              { name: { contains: trimmed, mode: "insensitive" } },
              { area: { contains: trimmed, mode: "insensitive" } },
            ],
          }),
    },
    take: 20,
    select: {
      id: true,
      name: true,
      khelaghorId: true,
      area: true,
      playingRole: true,
      isMinor: true,
      squadMemberships: {
        where: {
          isActive: true,
          tournament: {
            deletedAt: null,
            staff: {
              some: {
                userId,
                isActive: true,
              },
            },
          },
          team: { deletedAt: null },
        },
        select: {
          isCaptain: true,
          team: {
            select: {
              id: true,
              name: true,
            },
          },
          tournament: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
      matchLineups: {
        where: {
          match: { deletedAt: null },
        },
        select: {
          id: true,
        },
      },
      matchStats: {
        where: {
          deletedAt: null,
          match: { deletedAt: null },
        },
        select: {
          runs: true,
          wickets: true,
        },
      },
      momMatches: {
        where: {
          deletedAt: null,
        },
        select: {
          id: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return players.map((p) => {
    const totalRuns = p.matchStats.reduce((sum, s) => sum + s.runs, 0);
    const totalWickets = p.matchStats.reduce((sum, s) => sum + s.wickets, 0);

    return {
      id: p.id,
      name: p.name,
      khelaghorId: p.khelaghorId,
      area: p.area,
      playingRole: p.playingRole,
      isMinor: p.isMinor,
      teams: p.squadMemberships.map((sm) => ({
        teamId: sm.team.id,
        teamName: sm.team.name,
        tournamentId: sm.tournament.id,
        tournamentName: sm.tournament.name,
        isCaptain: sm.isCaptain,
      })),
      matchesCount: p.matchLineups.length,
      totalRuns,
      totalWickets,
      momCount: p.momMatches.length,
    };
  });
}

/**
 * Retrieves preview details for a single player to compare during merge.
 */
export async function getPlayerMergePreview({
  tournamentId,
  playerId,
  userId,
}: {
  tournamentId: string;
  playerId: string;
  userId: string | null | undefined;
}): Promise<PlayerSearchItem> {
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });
  if (!authCheck.authorized) {
    throw new PlayerMergeServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      authCheck.error?.status || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  const p = await db.player.findFirst({
    where: {
      id: playerId,
      deletedAt: null,
      mergedIntoPlayerId: null,
      isMinor: false,
      isPublic: true,
    },
    select: {
      id: true,
      name: true,
      khelaghorId: true,
      area: true,
      playingRole: true,
      isMinor: true,
      squadMemberships: {
        where: {
          isActive: true,
          tournament: {
            deletedAt: null,
            ...(userId
              ? {
                  staff: {
                    some: {
                      userId,
                      isActive: true,
                    },
                  },
                }
              : {}),
          },
          team: { deletedAt: null },
        },
        select: {
          isCaptain: true,
          team: {
            select: {
              id: true,
              name: true,
            },
          },
          tournament: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
      matchLineups: {
        where: {
          match: { deletedAt: null },
        },
        select: {
          id: true,
        },
      },
      matchStats: {
        where: {
          deletedAt: null,
          match: { deletedAt: null },
        },
        select: {
          runs: true,
          wickets: true,
        },
      },
      momMatches: {
        where: {
          deletedAt: null,
        },
        select: {
          id: true,
        },
      },
    },
  });

  if (!p) {
    throw new PlayerMergeServiceError(
      bn.playerMerge.playerNotFoundError,
      404,
      "PLAYER_NOT_FOUND"
    );
  }

  const totalRuns = p.matchStats.reduce((sum, s) => sum + s.runs, 0);
  const totalWickets = p.matchStats.reduce((sum, s) => sum + s.wickets, 0);

  return {
    id: p.id,
    name: p.name,
    khelaghorId: p.khelaghorId,
    area: p.area,
    playingRole: p.playingRole,
    isMinor: p.isMinor,
    teams: p.squadMemberships.map((sm) => ({
      teamId: sm.team.id,
      teamName: sm.team.name,
      tournamentId: sm.tournament.id,
      tournamentName: sm.tournament.name,
      isCaptain: sm.isCaptain,
    })),
    matchesCount: p.matchLineups.length,
    totalRuns,
    totalWickets,
    momCount: p.momMatches.length,
  };
}

/**
 * Merges duplicate player B into primary player A following docs/02-SCHEMA.md Conflict Rule:
 *
 * Conflict Rule:
 * Inside a single DB transaction:
 * 1. Reassign SquadMember, MatchLineup, PlayerMatchStats, and Match.momPlayerId from secondary B to primary A.
 * 2. On unique-constraint collision ((tournamentId) / (teamId) / (matchId)):
 *    KEEP primary A's row, and delete secondary B's conflicting row before updating remaining rows.
 * 3. Set B.mergedIntoPlayerId = A.id and B.deletedAt = now().
 * 4. Update primary A's career stats cache.
 */
export async function mergeDuplicatePlayers({
  tournamentId,
  primaryPlayerId,
  duplicatePlayerId,
  userId,
}: {
  tournamentId: string;
  primaryPlayerId: string;
  duplicatePlayerId: string;
  userId: string | null | undefined;
}): Promise<MergeResultSummary> {
  // 1. Validate inputs
  const parsed = MergePlayersInputSchema.safeParse({
    primaryPlayerId,
    duplicatePlayerId,
  });
  if (!parsed.success) {
    throw new PlayerMergeServiceError(
      bn.playerMerge.samePlayerError,
      400,
      "INVALID_INPUT"
    );
  }

  // 2. Authorization check: Staff authority with OWNER role required for admin merge
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "OWNER",
  });
  if (!authCheck.authorized) {
    throw new PlayerMergeServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      authCheck.error?.status || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  // 3. Fetch primary and duplicate player records
  const [playerA, playerB] = await Promise.all([
    db.player.findFirst({
      where: { id: primaryPlayerId },
    }),
    db.player.findFirst({
      where: { id: duplicatePlayerId },
    }),
  ]);

  if (!playerA || playerA.deletedAt !== null) {
    throw new PlayerMergeServiceError(
      bn.playerMerge.playerNotFoundError,
      404,
      "PRIMARY_PLAYER_NOT_FOUND"
    );
  }

  if (playerA.mergedIntoPlayerId !== null) {
    throw new PlayerMergeServiceError(
      bn.playerMerge.playerNotFoundError,
      400,
      "PRIMARY_PLAYER_ALREADY_MERGED"
    );
  }

  if (!playerB || playerB.deletedAt !== null || playerB.mergedIntoPlayerId !== null) {
    throw new PlayerMergeServiceError(
      bn.playerMerge.playerNotFoundError,
      400,
      "DUPLICATE_PLAYER_ALREADY_MERGED"
    );
  }

  // Block merging two distinct real claimed user accounts
  if (
    playerA.userId !== null &&
    playerB.userId !== null &&
    playerA.userId !== playerB.userId
  ) {
    throw new PlayerMergeServiceError(
      bn.playerMerge.claimedAccountError,
      400,
      "CLAIMED_ACCOUNT_CONFLICT"
    );
  }

  // 3b. Verify BOTH players belong as active SquadMember records in tournamentId
  const [primaryMembership, duplicateMembership] = await Promise.all([
    db.squadMember.findFirst({
      where: {
        tournamentId,
        playerId: primaryPlayerId,
        isActive: true,
        team: { deletedAt: null },
        tournament: { deletedAt: null },
      },
      select: { id: true },
    }),
    db.squadMember.findFirst({
      where: {
        tournamentId,
        playerId: duplicatePlayerId,
        isActive: true,
        team: { deletedAt: null },
        tournament: { deletedAt: null },
      },
      select: { id: true },
    }),
  ]);

  if (!primaryMembership || !duplicateMembership) {
    throw new PlayerMergeServiceError(
      "উভয় খেলোয়াড়কে অবশ্যই এই টুর্নামেন্টের সক্রিয় স্কোয়াড সদস্য হতে হবে",
      400,
      "PLAYER_NOT_IN_TOURNAMENT"
    );
  }

  // 3c. Block non-founder organizers from merging/soft-deleting a duplicatePlayerId
  // that has active SquadMember or PlayerMatchStats in another organizer's tournament
  const caller = userId
    ? await db.user.findUnique({
        where: { id: userId },
        select: { email: true },
      })
    : null;
  const isFounder = isFounderEmail(caller?.email);

  if (!isFounder) {
    const [foreignSquad, foreignStats] = await Promise.all([
      db.squadMember.findFirst({
        where: {
          playerId: duplicatePlayerId,
          isActive: true,
          tournamentId: { not: tournamentId },
          team: { deletedAt: null },
          tournament: {
            deletedAt: null,
            staff: {
              none: {
                userId: userId!,
                isActive: true,
                role: "OWNER",
              },
            },
          },
        },
        select: { id: true },
      }),
      db.playerMatchStats.findFirst({
        where: {
          playerId: duplicatePlayerId,
          deletedAt: null,
          match: {
            deletedAt: null,
            tournamentId: { not: tournamentId },
            tournament: {
              deletedAt: null,
              staff: {
                none: {
                  userId: userId!,
                  isActive: true,
                  role: "OWNER",
                },
              },
            },
          },
        },
        select: { id: true },
      }),
    ]);

    if (foreignSquad || foreignStats) {
      throw new PlayerMergeServiceError(
        "অন্য আয়োজকের টুর্নামেন্টে সক্রিয় খেলোয়াড় মার্জ বা মুছে ফেলা যাবে না",
        403,
        "CROSS_TENANT_MERGE_FORBIDDEN"
      );
    }
  }

  // 4. Execute transactional merge adhering strictly to Conflict Rules
  const result = await db.$transaction(async (tx) => {
    // ----------------------------------------------------
    // Step 4.1: SquadMember Reassignment & Conflict Resolution
    // Constraints: @@unique([teamId, playerId]), @@unique([tournamentId, playerId])
    // ----------------------------------------------------
    const [bSquads, aSquads] = await Promise.all([
      tx.squadMember.findMany({ where: { playerId: duplicatePlayerId } }),
      tx.squadMember.findMany({ where: { playerId: primaryPlayerId } }),
    ]);

    const aTournamentIds = new Set(aSquads.map((s) => s.tournamentId));
    const aTeamIds = new Set(aSquads.map((s) => s.teamId));

    let droppedSquadConflicts = 0;
    let reassignedSquads = 0;

    for (const bSquad of bSquads) {
      if (aTournamentIds.has(bSquad.tournamentId) || aTeamIds.has(bSquad.teamId)) {
        // Collision: Primary player A is already registered in this tournament/team.
        // Keep primary A's membership, drop secondary B's conflicting row.
        await tx.squadMember.delete({ where: { id: bSquad.id } });
        droppedSquadConflicts++;
      } else {
        // Safe to reassign to primary A
        await tx.squadMember.update({
          where: { id: bSquad.id },
          data: { playerId: primaryPlayerId },
        });
        aTournamentIds.add(bSquad.tournamentId);
        aTeamIds.add(bSquad.teamId);
        reassignedSquads++;
      }
    }

    // ----------------------------------------------------
    // Step 4.2: MatchLineup Reassignment & Conflict Resolution
    // Constraint: @@unique([matchId, playerId])
    // ----------------------------------------------------
    const [bLineups, aLineups] = await Promise.all([
      tx.matchLineup.findMany({ where: { playerId: duplicatePlayerId } }),
      tx.matchLineup.findMany({ where: { playerId: primaryPlayerId } }),
    ]);

    const aMatchIds = new Set(aLineups.map((l) => l.matchId));

    let droppedLineupConflicts = 0;
    let reassignedLineups = 0;

    for (const bLineup of bLineups) {
      if (aMatchIds.has(bLineup.matchId)) {
        // Collision: Both players appeared in the lineup for the same match.
        // Keep primary A's lineup, drop secondary B's row.
        await tx.matchLineup.delete({ where: { id: bLineup.id } });
        droppedLineupConflicts++;
      } else {
        await tx.matchLineup.update({
          where: { id: bLineup.id },
          data: { playerId: primaryPlayerId },
        });
        aMatchIds.add(bLineup.matchId);
        reassignedLineups++;
      }
    }

    // ----------------------------------------------------
    // Step 4.3: PlayerMatchStats Reassignment & Conflict Resolution
    // Constraint: @@unique([matchId, playerId])
    // ----------------------------------------------------
    const [bStats, aStats] = await Promise.all([
      tx.playerMatchStats.findMany({ where: { playerId: duplicatePlayerId } }),
      tx.playerMatchStats.findMany({ where: { playerId: primaryPlayerId } }),
    ]);

    const aStatMatchIds = new Set(aStats.map((s) => s.matchId));

    let droppedStatConflicts = 0;
    let reassignedStats = 0;

    for (const bStat of bStats) {
      if (aStatMatchIds.has(bStat.matchId)) {
        // Collision: Both players recorded stats for the same match.
        // Keep primary A's stats row intact, drop secondary B's conflicting row.
        await tx.playerMatchStats.delete({ where: { id: bStat.id } });
        droppedStatConflicts++;
      } else {
        await tx.playerMatchStats.update({
          where: { id: bStat.id },
          data: { playerId: primaryPlayerId },
        });
        aStatMatchIds.add(bStat.matchId);
        reassignedStats++;
      }
    }

    // ----------------------------------------------------
    // Step 4.4: Match Man of the Match (momPlayerId)
    // ----------------------------------------------------
    const momResult = await tx.match.updateMany({
      where: { momPlayerId: duplicatePlayerId },
      data: { momPlayerId: primaryPlayerId },
    });
    const updatedMomMatches = momResult.count;

    // ----------------------------------------------------
    // Step 4.5: Match Events & Innings Summaries (v1.1 Safety)
    // ----------------------------------------------------
    await Promise.all([
      tx.inningsSummary.updateMany({
        where: { currentStrikerId: duplicatePlayerId },
        data: { currentStrikerId: primaryPlayerId },
      }),
      tx.inningsSummary.updateMany({
        where: { currentNonStrikerId: duplicatePlayerId },
        data: { currentNonStrikerId: primaryPlayerId },
      }),
      tx.inningsSummary.updateMany({
        where: { currentBowlerId: duplicatePlayerId },
        data: { currentBowlerId: primaryPlayerId },
      }),
      tx.matchEvent.updateMany({
        where: { incomingPlayerId: duplicatePlayerId },
        data: { incomingPlayerId: primaryPlayerId },
      }),
      tx.matchEvent.updateMany({
        where: { outgoingPlayerId: duplicatePlayerId },
        data: { outgoingPlayerId: primaryPlayerId },
      }),
      tx.matchEvent.updateMany({
        where: { strikerId: duplicatePlayerId },
        data: { strikerId: primaryPlayerId },
      }),
      tx.matchEvent.updateMany({
        where: { nonStrikerId: duplicatePlayerId },
        data: { nonStrikerId: primaryPlayerId },
      }),
      tx.matchEvent.updateMany({
        where: { bowlerId: duplicatePlayerId },
        data: { bowlerId: primaryPlayerId },
      }),
      tx.matchEvent.updateMany({
        where: { outPlayerId: duplicatePlayerId },
        data: { outPlayerId: primaryPlayerId },
      }),
      tx.matchEvent.updateMany({
        where: { fielderId: duplicatePlayerId },
        data: { fielderId: primaryPlayerId },
      }),
    ]);

    // ----------------------------------------------------
    // Step 4.6: Mark Secondary Player B as Merged and Soft-Deleted
    // ----------------------------------------------------
    await tx.player.update({
      where: { id: duplicatePlayerId },
      data: {
        mergedIntoPlayerId: primaryPlayerId,
        deletedAt: new Date(),
      },
    });

    // ----------------------------------------------------
    // Step 4.7: Enrich Primary Player A & Recalculate Career Stats
    // ----------------------------------------------------
    const enrichment: Record<string, unknown> = {};
    if (!playerA.area && playerB.area) enrichment.area = playerB.area;
    if (!playerA.district && playerB.district) enrichment.district = playerB.district;
    if (!playerA.upazila && playerB.upazila) enrichment.upazila = playerB.upazila;
    if (!playerA.battingStyle && playerB.battingStyle) {
      enrichment.battingStyle = playerB.battingStyle;
    }
    if (!playerA.bowlingStyle && playerB.bowlingStyle) {
      enrichment.bowlingStyle = playerB.bowlingStyle;
    }
    if (!playerA.phoneHmac && playerB.phoneHmac) {
      enrichment.phoneHmac = playerB.phoneHmac;
    }
    if (!playerA.userId && playerB.userId) {
      enrichment.userId = playerB.userId;
    }

    const [totalMatches, statsAgg, totalMom] = await Promise.all([
      tx.matchLineup.count({
        where: {
          playerId: primaryPlayerId,
          match: { deletedAt: null },
        },
      }),
      tx.playerMatchStats.aggregate({
        where: {
          playerId: primaryPlayerId,
          deletedAt: null,
          match: { deletedAt: null },
        },
        _sum: {
          runs: true,
          wickets: true,
        },
        _max: {
          runs: true,
        },
      }),
      tx.match.count({
        where: {
          momPlayerId: primaryPlayerId,
          deletedAt: null,
        },
      }),
    ]);

    enrichment.careerStatsJson = {
      matchesFromLineup: totalMatches,
      runs: statsAgg._sum.runs ?? 0,
      wickets: statsAgg._sum.wickets ?? 0,
      highScore: statsAgg._max.runs ?? 0,
      momCount: totalMom,
    };

    await tx.player.update({
      where: { id: primaryPlayerId },
      data: enrichment,
    });

    return {
      success: true,
      message: bn.playerMerge.successSummary,
      primaryPlayer: {
        id: playerA.id,
        name: playerA.name,
        khelaghorId: playerA.khelaghorId,
      },
      mergedPlayer: {
        id: playerB.id,
        name: playerB.name,
        khelaghorId: playerB.khelaghorId,
      },
      statsPreserved: {
        reassignedSquads,
        droppedSquadConflicts,
        reassignedLineups,
        droppedLineupConflicts,
        reassignedStats,
        droppedStatConflicts,
        updatedMomMatches,
      },
    };
  });

  return result;
}

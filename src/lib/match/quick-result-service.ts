import { db } from "@/lib/db";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { bn } from "@/lib/i18n/bn";
import { generateKhelaghorId, parseKhelaghorId } from "@/lib/security/khelaghor-id";
import { MatchStatus, MatchResultType, Prisma } from "@prisma/client";
import {
  SaveQuickResultInput,
  SaveQuickResultSchema,
  InlinePlayerAddInput,
  InlinePlayerAddSchema,
  oversToBalls,
} from "./quick-result-schema";
import {
  calculateImpactPoints,
  autoSuggestMoM,
  MoMSuggestion,
} from "@/lib/cricket/mom-suggest";

export class QuickResultServiceError extends Error {
  readonly status: 400 | 401 | 403 | 404;
  readonly code: string;

  constructor(
    message: string,
    status: 400 | 401 | 403 | 404,
    code: string
  ) {
    super(message);
    this.name = "QuickResultServiceError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Fetches full match details, team squads, innings, and player stats for Quick Result Entry.
 */
export async function getMatchForQuickResult({
  tournamentId,
  matchId,
  userId,
}: {
  tournamentId: string;
  matchId: string;
  userId: string;
}) {
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });
  if (!authCheck.authorized) {
    throw new QuickResultServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      authCheck.error?.status || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId },
    select: {
      id: true,
      name: true,
      slug: true,
      rulesJson: true,
      rulesSchemaVersion: true,
      deletedAt: true,
    },
  });

  if (!tournament || tournament.deletedAt) {
    throw new QuickResultServiceError("Tournament not found", 404, "NOT_FOUND");
  }

  const match = await db.match.findUnique({
    where: { id: matchId },
    include: {
      teamA: {
        include: {
          squad: {
            where: { isActive: true },
            include: {
              player: {
                select: {
                  id: true,
                  name: true,
                  khelaghorId: true,
                  playingRole: true,
                  area: true,
                  isMinor: true,
                },
              },
            },
            orderBy: [{ isCaptain: "desc" }, { createdAt: "asc" }],
          },
        },
      },
      teamB: {
        include: {
          squad: {
            where: { isActive: true },
            include: {
              player: {
                select: {
                  id: true,
                  name: true,
                  khelaghorId: true,
                  playingRole: true,
                  area: true,
                  isMinor: true,
                },
              },
            },
            orderBy: [{ isCaptain: "desc" }, { createdAt: "asc" }],
          },
        },
      },
      innings: {
        orderBy: { inningsNo: "asc" },
      },
      playerStats: {
        include: {
          player: {
            select: {
              id: true,
              name: true,
              khelaghorId: true,
            },
          },
        },
      },
      winnerTeam: {
        select: { id: true, name: true, shortName: true },
      },
      momPlayer: {
        select: { id: true, name: true, khelaghorId: true },
      },
    },
  });

  if (!match || match.tournamentId !== tournamentId || match.deletedAt) {
    throw new QuickResultServiceError(bn.quickResult.matchNotFound, 404, "NOT_FOUND");
  }

  if (match.isBye || !match.teamAId || !match.teamBId) {
    throw new QuickResultServiceError(bn.quickResult.invalidMatch, 400, "INVALID_MATCH");
  }

  // Pre-calculate suggested MoM if stats already exist
  const existingSuggestions: MoMSuggestion[] =
    match.playerStats.length > 0
      ? autoSuggestMoM(
          match.playerStats.map((s) => ({
            playerId: s.playerId,
            playerName: s.player.name,
            teamId: s.teamId,
            runs: s.runs,
            ballsFaced: s.ballsFaced,
            fours: s.fours,
            sixes: s.sixes,
            wickets: s.wickets,
            ballsBowled: s.ballsBowled,
            runsConceded: s.runsConceded,
            catches: s.catches,
            runOuts: s.runOuts,
            stumpings: s.stumpings,
          })),
          match.winnerTeamId,
          3
        )
      : [];

  return {
    tournament,
    match,
    rules: match.rulesSnapshotJson || tournament.rulesJson,
    suggestedMoM: existingSuggestions,
  };
}

/**
 * Adds an inline walk-in player to a team during match day / quick result entry.
 * Enforces:
 * 1. Tournament single-player enrollment uniqueness (@@unique([tournamentId, playerId]))
 * 2. Squad cap limit (playersPerTeam from tournament.rulesJson)
 * 3. Typable Khelaghor ID generation
 * 4. SquadMember.joinedVia = "INLINE_MATCH"
 */
export async function addInlinePlayer({
  tournamentId,
  teamId,
  input,
  userId,
}: {
  tournamentId: string;
  teamId: string;
  input: InlinePlayerAddInput;
  userId: string;
}) {
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });
  if (!authCheck.authorized) {
    throw new QuickResultServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      authCheck.error?.status || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  const parsed = InlinePlayerAddSchema.safeParse(input);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message || "Invalid player data";
    throw new QuickResultServiceError(msg, 400, "VALIDATION_ERROR");
  }

  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId },
    select: { id: true, rulesJson: true, deletedAt: true },
  });
  if (!tournament || tournament.deletedAt) {
    throw new QuickResultServiceError("Tournament not found", 404, "NOT_FOUND");
  }

  const team = await db.tournamentTeam.findUnique({
    where: { id: teamId },
    include: {
      squad: {
        where: { isActive: true },
      },
    },
  });
  if (!team || team.deletedAt || team.tournamentId !== tournamentId) {
    throw new QuickResultServiceError("Team not found", 404, "NOT_FOUND");
  }

  // Check squad cap
  const rules = tournament.rulesJson as { playersPerTeam?: number };
  const maxPlayers = rules?.playersPerTeam ?? 9;
  if (team.squad.length >= maxPlayers) {
    throw new QuickResultServiceError(
      `${bn.quickResult.squadCapExceeded} (${maxPlayers})`,
      400,
      "SQUAD_CAP_EXCEEDED"
    );
  }

  return await db.$transaction(async (tx) => {
    let resolvedPlayerId: string;

    if (parsed.data.khelaghorId) {
      const parsedId = parseKhelaghorId(parsed.data.khelaghorId);
      if (!parsedId) {
        throw new QuickResultServiceError(
          bn.squad.playerLookupFailed,
          400,
          "INVALID_KHELAGHOR_ID"
        );
      }
      const existing = await tx.player.findUnique({
        where: { khelaghorId: parsed.data.khelaghorId.toUpperCase() },
      });
      if (!existing || existing.deletedAt) {
        throw new QuickResultServiceError(
          bn.squad.playerLookupFailed,
          404,
          "PLAYER_NOT_FOUND"
        );
      }

      // Check tournament single-player uniqueness
      const existingEnrollment = await tx.squadMember.findFirst({
        where: {
          tournamentId,
          playerId: existing.id,
        },
      });
      if (existingEnrollment) {
        throw new QuickResultServiceError(
          bn.quickResult.playerAlreadyInTournament,
          400,
          "DUPLICATE_PLAYER_IN_TOURNAMENT"
        );
      }

      resolvedPlayerId = existing.id;
    } else {
      // Create Shadow Player
      const tempId = `TEMP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const shadow = await tx.player.create({
        data: {
          name: parsed.data.name.trim(),
          area: parsed.data.area?.trim() || null,
          playingRole: parsed.data.playingRole || "ALL_ROUNDER",
          isMinor: parsed.data.isMinor,
          khelaghorId: tempId,
          isClaimed: false,
          isPublic: true,
        },
      });

      const finalKhelaghorId = generateKhelaghorId(shadow.seqNo);
      const updatedPlayer = await tx.player.update({
        where: { id: shadow.id },
        data: { khelaghorId: finalKhelaghorId },
      });
      resolvedPlayerId = updatedPlayer.id;
    }

    // Create SquadMember
    const squadMember = await tx.squadMember.create({
      data: {
        tournamentId,
        teamId,
        playerId: resolvedPlayerId,
        jerseyNo: parsed.data.jerseyNo || null,
        isCaptain: parsed.data.isCaptain,
        isApproved: true,
        joinedVia: "INLINE_MATCH",
      },
      include: {
        player: {
          select: {
            id: true,
            name: true,
            khelaghorId: true,
            playingRole: true,
            area: true,
            isMinor: true,
          },
        },
      },
    });

    return squadMember;
  });
}

/**
 * Saves a Quick Result inside a DB transaction:
 * 1. Copies rulesSnapshotJson if not already present.
 * 2. Writes InningsSummary rows for innings 1 & 2 (with runs, wickets, legalBalls, allottedBalls).
 * 3. Writes PlayerMatchStats (isPartial = true) and MatchLineup (isPlayingXI = true) for top performers.
 * 4. Automatically computes impact points and top 3 MoM suggestions.
 * 5. Sets match.momPlayerId.
 * 6. Marks losing team isEliminated = true.
 * 7. Locks both teams' Captain Squad Links (squadLocked = true).
 * 8. Updates Match to COMPLETED with structured result type and margins.
 */
export async function saveQuickResult({
  tournamentId,
  matchId,
  input,
  userId,
}: {
  tournamentId: string;
  matchId: string;
  input: SaveQuickResultInput;
  userId: string;
}) {
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });
  if (!authCheck.authorized) {
    throw new QuickResultServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      authCheck.error?.status || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  const parsed = SaveQuickResultSchema.safeParse(input);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message || "Invalid result data";
    throw new QuickResultServiceError(msg, 400, "VALIDATION_ERROR");
  }

  const data = parsed.data;

  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId },
    select: {
      id: true,
      rulesJson: true,
      rulesSchemaVersion: true,
      deletedAt: true,
    },
  });

  if (!tournament || tournament.deletedAt) {
    throw new QuickResultServiceError("Tournament not found", 404, "NOT_FOUND");
  }

  const match = await db.match.findUnique({
    where: { id: matchId },
    include: {
      teamA: true,
      teamB: true,
    },
  });

  if (!match || match.tournamentId !== tournamentId || match.deletedAt) {
    throw new QuickResultServiceError(bn.quickResult.matchNotFound, 404, "NOT_FOUND");
  }

  if (match.isBye || !match.teamAId || !match.teamBId) {
    throw new QuickResultServiceError(bn.quickResult.invalidMatch, 400, "INVALID_MATCH");
  }

  const teamAId: string = match.teamAId;
  const teamBId: string = match.teamBId;

  // Validate teams in match
  const validTeamIds = [teamAId, teamBId];
  if (!validTeamIds.includes(data.firstBattingTeamId)) {
    throw new QuickResultServiceError(
      "১ম ব্যাটিং দল অবশ্যই ম্যাচের টিম এ অথবা টিম বি হতে হবে",
      400,
      "INVALID_BATTING_TEAM"
    );
  }

  if (data.winnerTeamId && !validTeamIds.includes(data.winnerTeamId)) {
    throw new QuickResultServiceError(
      "বিজয়ী দল অবশ্যই ম্যাচের টিম এ অথবা টিম বি হতে হবে",
      400,
      "INVALID_WINNER"
    );
  }

  const rules = tournament.rulesJson as {
    ballsPerOver?: number;
    oversPerInnings?: number;
    playersPerTeam?: number;
  };
  const ballsPerOver = rules?.ballsPerOver ?? 6;
  const defaultOvers = rules?.oversPerInnings ?? 8;
  const maxSquadCap = rules?.playersPerTeam ?? 9;

  return await db.$transaction(async (tx) => {
    // 1. Process any inline players provided in the save payload
    if (data.inlinePlayers && data.inlinePlayers.length > 0) {
      for (const ip of data.inlinePlayers) {
        if (!validTeamIds.includes(ip.teamId)) {
          throw new QuickResultServiceError(
            "নতুন খেলোয়াড়ের দল অবশ্যই ম্যাচের অংশ হতে হবে",
            400,
            "INVALID_TEAM_FOR_INLINE_PLAYER"
          );
        }

        // Check squad cap for this team
        const currentSquadCount = await tx.squadMember.count({
          where: {
            teamId: ip.teamId,
            isActive: true,
          },
        });
        if (currentSquadCount >= maxSquadCap) {
          throw new QuickResultServiceError(
            `${bn.quickResult.squadCapExceeded} (${maxSquadCap})`,
            400,
            "SQUAD_CAP_EXCEEDED"
          );
        }

        let resolvedPlayerId: string;
        if (ip.khelaghorId) {
          const parsedId = parseKhelaghorId(ip.khelaghorId);
          if (!parsedId) {
            throw new QuickResultServiceError(
              bn.squad.playerLookupFailed,
              400,
              "INVALID_KHELAGHOR_ID"
            );
          }
          const existing = await tx.player.findUnique({
            where: { khelaghorId: ip.khelaghorId.toUpperCase() },
          });
          if (!existing || existing.deletedAt) {
            throw new QuickResultServiceError(
              bn.squad.playerLookupFailed,
              404,
              "PLAYER_NOT_FOUND"
            );
          }

          const existingEnrollment = await tx.squadMember.findFirst({
            where: {
              tournamentId,
              playerId: existing.id,
            },
          });
          if (existingEnrollment) {
            throw new QuickResultServiceError(
              bn.quickResult.playerAlreadyInTournament,
              400,
              "DUPLICATE_PLAYER_IN_TOURNAMENT"
            );
          }

          resolvedPlayerId = existing.id;
        } else {
          const tempId = `TEMP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const shadow = await tx.player.create({
            data: {
              name: ip.name.trim(),
              area: ip.area?.trim() || null,
              playingRole: ip.playingRole || "ALL_ROUNDER",
              isMinor: ip.isMinor,
              khelaghorId: tempId,
              isClaimed: false,
              isPublic: true,
            },
          });
          const finalKhelaghorId = generateKhelaghorId(shadow.seqNo);
          const updated = await tx.player.update({
            where: { id: shadow.id },
            data: { khelaghorId: finalKhelaghorId },
          });
          resolvedPlayerId = updated.id;
        }

        await tx.squadMember.create({
          data: {
            tournamentId,
            teamId: ip.teamId,
            playerId: resolvedPlayerId,
            jerseyNo: ip.jerseyNo || null,
            isCaptain: ip.isCaptain,
            isApproved: true,
            joinedVia: "INLINE_MATCH",
          },
        });
      }
    }

    // 2. Prepare Innings 1 & 2 summaries
    const inn1LegalBalls =
      data.innings1.legalBalls ??
      oversToBalls(data.innings1.overs, ballsPerOver);
    const inn1AllottedBalls =
      data.innings1.allottedBalls ??
      (data.innings1.allottedOvers !== undefined
        ? oversToBalls(data.innings1.allottedOvers, ballsPerOver)
        : defaultOvers * ballsPerOver);

    const inn2LegalBalls =
      data.innings2.legalBalls ??
      oversToBalls(data.innings2.overs, ballsPerOver);
    const inn2AllottedBalls =
      data.innings2.allottedBalls ??
      (data.innings2.allottedOvers !== undefined
        ? oversToBalls(data.innings2.allottedOvers, ballsPerOver)
        : defaultOvers * ballsPerOver);

    // Upsert Innings 1
    const savedInnings1 = await tx.inningsSummary.upsert({
      where: {
        matchId_inningsNo: {
          matchId,
          inningsNo: 1,
        },
      },
      update: {
        battingTeamId: data.innings1.battingTeamId,
        bowlingTeamId: data.innings1.bowlingTeamId,
        runs: data.innings1.runs,
        wickets: data.innings1.wickets,
        legalBalls: inn1LegalBalls,
        allottedBalls: inn1AllottedBalls,
        extrasJson: data.innings1.extrasJson ?? undefined,
        isCompleted: true,
      },
      create: {
        matchId,
        inningsNo: 1,
        battingTeamId: data.innings1.battingTeamId,
        bowlingTeamId: data.innings1.bowlingTeamId,
        runs: data.innings1.runs,
        wickets: data.innings1.wickets,
        legalBalls: inn1LegalBalls,
        allottedBalls: inn1AllottedBalls,
        extrasJson: data.innings1.extrasJson ?? undefined,
        isCompleted: true,
      },
    });

    // Upsert Innings 2
    const savedInnings2 = await tx.inningsSummary.upsert({
      where: {
        matchId_inningsNo: {
          matchId,
          inningsNo: 2,
        },
      },
      update: {
        battingTeamId: data.innings2.battingTeamId,
        bowlingTeamId: data.innings2.bowlingTeamId,
        runs: data.innings2.runs,
        wickets: data.innings2.wickets,
        legalBalls: inn2LegalBalls,
        allottedBalls: inn2AllottedBalls,
        extrasJson: data.innings2.extrasJson ?? undefined,
        isCompleted: true,
      },
      create: {
        matchId,
        inningsNo: 2,
        battingTeamId: data.innings2.battingTeamId,
        bowlingTeamId: data.innings2.bowlingTeamId,
        runs: data.innings2.runs,
        wickets: data.innings2.wickets,
        legalBalls: inn2LegalBalls,
        allottedBalls: inn2AllottedBalls,
        extrasJson: data.innings2.extrasJson ?? undefined,
        isCompleted: true,
      },
    });

    // 3. Process PlayerMatchStats and MatchLineup for top performers
    const savedStats = [];
    for (const stat of data.playerStats) {
      const ballsBowled =
        stat.ballsBowled > 0
          ? stat.ballsBowled
          : stat.oversBowled !== undefined
          ? oversToBalls(stat.oversBowled, ballsPerOver)
          : 0;

      const isWinningTeam = Boolean(data.winnerTeamId && stat.teamId === data.winnerTeamId);
      const impactPoints = calculateImpactPoints(
        {
          runs: stat.runs,
          fours: stat.fours,
          sixes: stat.sixes,
          wickets: stat.wickets,
          catches: stat.catches,
          runOuts: stat.runOuts,
          stumpings: stat.stumpings,
        },
        isWinningTeam
      );

      // Career matchesPlayed is computed ONLY from MatchLineup
      await tx.matchLineup.upsert({
        where: {
          matchId_playerId: {
            matchId,
            playerId: stat.playerId,
          },
        },
        update: {
          isPlayingXI: true,
        },
        create: {
          matchId,
          teamId: stat.teamId,
          playerId: stat.playerId,
          isPlayingXI: true,
        },
      });

      const savedStat = await tx.playerMatchStats.upsert({
        where: {
          matchId_playerId: {
            matchId,
            playerId: stat.playerId,
          },
        },
        update: {
          teamId: stat.teamId,
          runs: stat.runs,
          ballsFaced: stat.ballsFaced,
          fours: stat.fours,
          sixes: stat.sixes,
          isOut: stat.isOut,
          dismissalText: stat.dismissalText || null,
          ballsBowled,
          runsConceded: stat.runsConceded,
          wickets: stat.wickets,
          maidens: stat.maidens,
          catches: stat.catches,
          runOuts: stat.runOuts,
          stumpings: stat.stumpings,
          isPartial: true,
          impactPoints,
        },
        create: {
          matchId,
          playerId: stat.playerId,
          teamId: stat.teamId,
          runs: stat.runs,
          ballsFaced: stat.ballsFaced,
          fours: stat.fours,
          sixes: stat.sixes,
          isOut: stat.isOut,
          dismissalText: stat.dismissalText || null,
          ballsBowled,
          runsConceded: stat.runsConceded,
          wickets: stat.wickets,
          maidens: stat.maidens,
          catches: stat.catches,
          runOuts: stat.runOuts,
          stumpings: stat.stumpings,
          isPartial: true,
          impactPoints,
        },
        include: {
          player: {
            select: { id: true, name: true, khelaghorId: true },
          },
        },
      });

      savedStats.push(savedStat);
    }

    // 4. Calculate auto-suggested MoM from the written stats
    const suggestedMoM = autoSuggestMoM(
      savedStats.map((s) => ({
        playerId: s.playerId,
        playerName: s.player.name,
        teamId: s.teamId,
        runs: s.runs,
        ballsFaced: s.ballsFaced,
        fours: s.fours,
        sixes: s.sixes,
        wickets: s.wickets,
        ballsBowled: s.ballsBowled,
        runsConceded: s.runsConceded,
        catches: s.catches,
        runOuts: s.runOuts,
        stumpings: s.stumpings,
      })),
      data.winnerTeamId,
      3
    );

    // If momPlayerId not explicitly chosen, optionally pick the highest impact suggestion
    const finalMomPlayerId =
      data.momPlayerId ||
      (suggestedMoM.length > 0 ? suggestedMoM[0].playerId : null);

    // 5. Lock both teams' Captain Squad Links
    await tx.tournamentTeam.update({
      where: { id: teamAId },
      data: { squadLocked: true },
    });
    await tx.tournamentTeam.update({
      where: { id: teamBId },
      data: { squadLocked: true },
    });

    // 6. Mark losing team isEliminated = true and winner isEliminated = false
    if (data.winnerTeamId) {
      const loserTeamId: string =
        data.winnerTeamId === teamAId ? teamBId : teamAId;

      await tx.tournamentTeam.update({
        where: { id: loserTeamId },
        data: { isEliminated: true },
      });

      await tx.tournamentTeam.update({
        where: { id: data.winnerTeamId },
        data: { isEliminated: false },
      });
    }

    // 7. Update Match to COMPLETED and freeze rules snapshot
    const rulesSnapshot = (match.rulesSnapshotJson ?? tournament.rulesJson) as Prisma.InputJsonValue;
    const updatedMatch = await tx.match.update({
      where: { id: matchId },
      data: {
        status: MatchStatus.COMPLETED,
        rulesSnapshotJson: rulesSnapshot,
        winnerTeamId: data.winnerTeamId || null,
        resultType: data.resultType as MatchResultType,
        marginRuns: data.marginRuns || null,
        marginWickets: data.marginWickets || null,
        marginBallsRemaining: data.marginBallsRemaining || null,
        tieBreakerType: data.tieBreakerType || null,
        momPlayerId: finalMomPlayerId,
        completedAt: new Date(),
      },
      include: {
        teamA: {
          select: { id: true, name: true, shortName: true, isEliminated: true, squadLocked: true },
        },
        teamB: {
          select: { id: true, name: true, shortName: true, isEliminated: true, squadLocked: true },
        },
        winnerTeam: {
          select: { id: true, name: true, shortName: true },
        },
        momPlayer: {
          select: { id: true, name: true, khelaghorId: true },
        },
      },
    });

    return {
      match: updatedMatch,
      innings: [savedInnings1, savedInnings2],
      playerStats: savedStats,
      suggestedMoM,
    };
  });
}

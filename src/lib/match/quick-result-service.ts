import { db } from "@/lib/db";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { bn } from "@/lib/i18n/bn";
import { generateKhelaghorId, parseKhelaghorId } from "@/lib/security/khelaghor-id";
import { deleteR2AssetByUrl } from "@/lib/storage/r2";
import { MatchStatus, MatchResultType, TournamentFormat, Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import {
  SaveQuickResultInput,
  SaveQuickResultSchema,
  InlinePlayerAddInput,
  InlinePlayerAddSchema,
  oversToBalls,
  parseAndValidateOvers,
} from "./quick-result-schema";
import {
  calculateImpactPoints,
  autoSuggestMoM,
  MoMSuggestion,
} from "@/lib/cricket/mom-suggest";
import { recordAnalyticsEvent } from "@/lib/analytics/analytics-service";
import { recomputeTournamentEliminations } from "@/lib/fixture/elimination-service";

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

export interface DownstreamLockResult {
  locked: boolean;
  lockedMatch?: {
    id: string;
    matchNo: number;
    roundNumber: number;
    status: MatchStatus;
  } | null;
}

/**
 * Checks whether any downstream match involving the winner is already LIVE or COMPLETED.
 * If locked, changing the winner in an earlier match must be blocked.
 */
type DbClient = Parameters<Parameters<typeof db.$transaction>[0]>[0] | typeof db;

export async function checkDownstreamLocked(
  match: {
    id: string;
    tournamentId: string;
    roundNumber: number;
    winnerTeamId: string | null;
    nextMatchId?: string | null;
  },
  txDb: DbClient = db
): Promise<DownstreamLockResult> {
  if (!match.winnerTeamId) {
    return { locked: false, lockedMatch: null };
  }

  // 1. Direct nextMatch progression link
  if (match.nextMatchId) {
    const nextMatch = await txDb.match.findUnique({
      where: { id: match.nextMatchId },
      select: {
        id: true,
        matchNo: true,
        roundNumber: true,
        status: true,
        isBye: true,
        deletedAt: true,
      },
    });

    if (
      nextMatch &&
      !nextMatch.deletedAt &&
      !nextMatch.isBye &&
      (nextMatch.status === MatchStatus.LIVE ||
        nextMatch.status === MatchStatus.COMPLETED ||
        nextMatch.status === MatchStatus.WALKOVER)
    ) {
      return { locked: true, lockedMatch: nextMatch };
    }
  }

  // 2. Higher-round matches involving the winner (Round-by-Round mode)
  const downstreamMatches = await txDb.match.findMany({
    where: {
      tournamentId: match.tournamentId,
      roundNumber: { gt: match.roundNumber },
      deletedAt: null,
      isBye: false,
      OR: [
        { teamAId: match.winnerTeamId },
        { teamBId: match.winnerTeamId },
      ],
      status: {
        in: [MatchStatus.LIVE, MatchStatus.COMPLETED, MatchStatus.WALKOVER],
      },
    },
    select: {
      id: true,
      matchNo: true,
      roundNumber: true,
      status: true,
    },
    take: 1,
  });

  if (downstreamMatches.length > 0) {
    return { locked: true, lockedMatch: downstreamMatches[0] };
  }

  return { locked: false, lockedMatch: null };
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

  const downstreamCheck = await checkDownstreamLocked({
    id: match.id,
    tournamentId: match.tournamentId,
    roundNumber: match.roundNumber,
    winnerTeamId: match.winnerTeamId,
    nextMatchId: match.nextMatchId,
  });

  return {
    tournament,
    match,
    rules: match.rulesSnapshotJson || tournament.rulesJson,
    suggestedMoM: existingSuggestions,
    isDownstreamLocked: downstreamCheck.locked,
    lockedMatch: downstreamCheck.lockedMatch || null,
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
  staffId,
}: {
  tournamentId: string;
  teamId: string;
  input: InlinePlayerAddInput;
  userId?: string | null;
  staffId?: string | null;
}) {
  let authorized = false;

  if (userId) {
    const authCheck = await checkStaffAuthority({
      tournamentId,
      userId,
      requiredRole: "SCORER",
    });
    if (authCheck.authorized) {
      authorized = true;
    } else if (!staffId) {
      throw new QuickResultServiceError(
        authCheck.error?.message || bn.auth.unauthorizedStaff,
        authCheck.error?.status || 403,
        authCheck.error?.code || "UNAUTHORIZED"
      );
    }
  }

  if (!authorized && staffId) {
    const staff = await db.tournamentStaff.findFirst({
      where: {
        id: staffId,
        tournamentId,
        role: "SCORER",
        userId: null,
        isActive: true,
      },
      select: {
        id: true,
        scopedMatchId: true,
        pinExpiresAt: true,
      },
    });
    if (staff && (!staff.pinExpiresAt || staff.pinExpiresAt.getTime() > Date.now())) {
      if (staff.scopedMatchId) {
        const scopedMatch = await db.match.findFirst({
          where: {
            id: staff.scopedMatchId,
            tournamentId,
            deletedAt: null,
            OR: [{ teamAId: teamId }, { teamBId: teamId }],
          },
          select: { id: true },
        });
        if (scopedMatch) authorized = true;
      } else {
        authorized = true;
      }
    }
  }

  if (!authorized) {
    throw new QuickResultServiceError(
      bn.auth.unauthorizedStaff,
      403,
      "UNAUTHORIZED"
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

      if (parsed.data.isMinor && (!existing.isMinor || !existing.hidePhotoPublicly)) {
        await tx.player.update({
          where: { id: existing.id },
          data: {
            isMinor: true,
            hidePhotoPublicly: true,
          },
        });
      }

      resolvedPlayerId = existing.id;
    } else {
      // Create Shadow Player (Child protection: minors always hidePhotoPublicly)
      const tempId = `TEMP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const shadow = await tx.player.create({
        data: {
          name: parsed.data.name.trim(),
          area: parsed.data.area?.trim() || null,
          playingRole: parsed.data.playingRole || "ALL_ROUNDER",
          isMinor: parsed.data.isMinor,
          hidePhotoPublicly: parsed.data.isMinor ? true : false,
          khelaghorId: tempId,
          isClaimed: false,
          isPublic: true,
        },
      });

      let seq = shadow.seqNo;
      let finalKhelaghorId = generateKhelaghorId(seq);
      let attempts = 0;
      while (attempts < 50) {
        const collision = await tx.player.findUnique({
          where: { khelaghorId: finalKhelaghorId },
          select: { id: true },
        });
        if (!collision || collision.id === shadow.id) {
          break;
        }
        const nextSeqRes = await tx.$queryRaw<Array<{ nextval: bigint }>>`
          SELECT nextval('"Player_seqNo_seq"')
        `;
        seq = Number(nextSeqRes[0].nextval);
        finalKhelaghorId = generateKhelaghorId(seq);
        attempts++;
      }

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
      slug: true,
      format: true,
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

  const rules = ((match.rulesSnapshotJson ?? tournament.rulesJson) || {}) as {
    ballsPerOver?: number;
    oversPerInnings?: number;
    playersPerTeam?: number;
    lastManStands?: boolean;
  };
  const ballsPerOver = rules?.ballsPerOver ?? 6;
  const defaultOvers = rules?.oversPerInnings ?? 8;
  const maxSquadCap = rules?.playersPerTeam ?? 9;
  const lastManStands = rules?.lastManStands ?? true;
  const maxWickets = lastManStands ? maxSquadCap : Math.max(1, maxSquadCap - 1);

  // H6: Validate overs against ballsPerOver (rejecting invalid ball counts like .6 in 6-ball overs)
  const inn1OversCheck = parseAndValidateOvers(data.innings1.overs, ballsPerOver);
  if (!inn1OversCheck.valid) {
    throw new QuickResultServiceError(
      inn1OversCheck.error || "১ম ইনিংসের ওভার সঠিক নয়",
      400,
      "INVALID_OVERS"
    );
  }
  const inn1AllottedCheck = parseAndValidateOvers(data.innings1.allottedOvers, ballsPerOver);
  if (data.innings1.allottedOvers !== undefined && !inn1AllottedCheck.valid) {
    throw new QuickResultServiceError(
      inn1AllottedCheck.error || "১ম ইনিংসের নির্ধারিত ওভার সঠিক নয়",
      400,
      "INVALID_OVERS"
    );
  }
  const inn2OversCheck = parseAndValidateOvers(data.innings2.overs, ballsPerOver);
  if (!inn2OversCheck.valid) {
    throw new QuickResultServiceError(
      inn2OversCheck.error || "২য় ইনিংসের ওভার সঠিক নয়",
      400,
      "INVALID_OVERS"
    );
  }
  const inn2AllottedCheck = parseAndValidateOvers(data.innings2.allottedOvers, ballsPerOver);
  if (data.innings2.allottedOvers !== undefined && !inn2AllottedCheck.valid) {
    throw new QuickResultServiceError(
      inn2AllottedCheck.error || "২য় ইনিংসের নির্ধারিত ওভার সঠিক নয়",
      400,
      "INVALID_OVERS"
    );
  }

  for (const stat of data.playerStats) {
    if (stat.oversBowled !== undefined) {
      const bowlCheck = parseAndValidateOvers(stat.oversBowled, ballsPerOver);
      if (!bowlCheck.valid) {
        throw new QuickResultServiceError(
          bowlCheck.error || "বোলারের ওভার সংখ্যা সঠিক নয়",
          400,
          "INVALID_OVERS"
        );
      }
    }
  }

  const inn1ComputedLegalBalls = data.innings1.legalBalls ?? inn1OversCheck.balls;
  const inn1ComputedAllottedBalls =
    data.innings1.allottedBalls ??
    (data.innings1.allottedOvers !== undefined
      ? inn1AllottedCheck.balls
      : defaultOvers * ballsPerOver);
  if (inn1ComputedAllottedBalls > 0 && inn1ComputedLegalBalls > inn1ComputedAllottedBalls) {
    throw new QuickResultServiceError(
      "১ম ইনিংসের খেলা ওভার নির্ধারিত ওভারের চেয়ে বেশি হতে পারে না",
      400,
      "INVALID_OVERS"
    );
  }

  const inn2ComputedLegalBalls = data.innings2.legalBalls ?? inn2OversCheck.balls;
  const inn2ComputedAllottedBalls =
    data.innings2.allottedBalls ??
    (data.innings2.allottedOvers !== undefined
      ? inn2AllottedCheck.balls
      : defaultOvers * ballsPerOver);
  if (inn2ComputedAllottedBalls > 0 && inn2ComputedLegalBalls > inn2ComputedAllottedBalls) {
    throw new QuickResultServiceError(
      "২য় ইনিংসের খেলা ওভার নির্ধারিত ওভারের চেয়ে বেশি হতে পারে না",
      400,
      "INVALID_OVERS"
    );
  }

  // H6: Validate all-out wickets (lastManStands-aware)
  if (data.innings1.wickets > maxWickets || data.innings2.wickets > maxWickets) {
    throw new QuickResultServiceError(
      `সর্বোচ্চ উইকেট সংখ্যা ${maxWickets}-এর বেশি হতে পারে না`,
      400,
      "INVALID_WICKETS"
    );
  }

  // H6: Validate resultType / score / margin consistency and knockout TIE guard
  const isKnockoutStage =
    tournament.format === TournamentFormat.KNOCKOUT ||
    (tournament.format === TournamentFormat.GROUP_KNOCKOUT &&
      (match.roundNumber > 1 || Boolean(match.nextMatchId)));

  if (data.resultType === "BY_RUNS") {
    if (data.innings1.runs <= data.innings2.runs) {
      throw new QuickResultServiceError(
        "রানে জয়ের জন্য ১ম ইনিংসের রান ২য় ইনিংসের চেয়ে বেশি হতে হবে",
        400,
        "INVALID_SCORE_MARGIN"
      );
    }
    if (data.winnerTeamId !== data.innings1.battingTeamId) {
      throw new QuickResultServiceError(
        "রানে জয়ের ক্ষেত্রে ১ম ব্যাটিং দলকেই বিজয়ী হতে হবে",
        400,
        "INVALID_WINNER"
      );
    }
    const expectedMargin = data.innings1.runs - data.innings2.runs;
    if (
      data.marginRuns !== undefined &&
      data.marginRuns !== null &&
      (data.marginRuns <= 0 || data.marginRuns !== expectedMargin)
    ) {
      throw new QuickResultServiceError(
        `রানের ব্যবধান অবশ্যই ${expectedMargin} হতে হবে`,
        400,
        "INVALID_SCORE_MARGIN"
      );
    }
  } else if (data.resultType === "BY_WICKETS") {
    if (data.innings2.runs <= data.innings1.runs) {
      throw new QuickResultServiceError(
        "উইকেটে জয়ের জন্য ২য় ইনিংসের রান ১ম ইনিংসের চেয়ে বেশি হতে হবে",
        400,
        "INVALID_SCORE_MARGIN"
      );
    }
    if (data.winnerTeamId !== data.innings2.battingTeamId) {
      throw new QuickResultServiceError(
        "উইকেটে জয়ের ক্ষেত্রে ২য় ব্যাটিং দলকেই বিজয়ী হতে হবে",
        400,
        "INVALID_WINNER"
      );
    }
    if (data.innings2.wickets >= maxWickets) {
      throw new QuickResultServiceError(
        "অল-আউট হয়ে গেলে উইকেটে জয় সম্ভব নয়",
        400,
        "INVALID_SCORE_MARGIN"
      );
    }
    const remainingWickets = maxWickets - data.innings2.wickets;
    if (
      data.marginWickets !== undefined &&
      data.marginWickets !== null &&
      (data.marginWickets <= 0 || data.marginWickets > remainingWickets)
    ) {
      throw new QuickResultServiceError(
        `উইকেটের ব্যবধান ১ থেকে ${remainingWickets}-এর মধ্যে হতে হবে`,
        400,
        "INVALID_SCORE_MARGIN"
      );
    }
  } else if (data.resultType === "TIE") {
    if (data.innings1.runs !== data.innings2.runs) {
      throw new QuickResultServiceError(
        "ম্যাচ টাই হলে উভয় ইনিংসের রান সমান হতে হবে",
        400,
        "INVALID_SCORE_MARGIN"
      );
    }
    if (isKnockoutStage && !data.winnerTeamId) {
      throw new QuickResultServiceError(
        "নকআউট ম্যাচে টাই ফলাফল সংরক্ষণ করতে সুপার ওভার বা টাইব্রেকার বিজয়ী দল নির্বাচন করুন",
        400,
        "KNOCKOUT_TIE_REQUIRES_WINNER"
      );
    }
  } else if (data.resultType === "SUPER_OVER") {
    if (!data.winnerTeamId) {
      throw new QuickResultServiceError(
        "সুপার ওভারের জন্য অবশ্যই বিজয়ী দল নির্বাচন করতে হবে",
        400,
        "SUPER_OVER_REQUIRES_WINNER"
      );
    }
  } else if (data.resultType === "WALKOVER") {
    if (!data.winnerTeamId) {
      throw new QuickResultServiceError(
        "ওয়াকওভারের জন্য অবশ্যই বিজয়ী দল নির্বাচন করতে হবে",
        400,
        "WALKOVER_REQUIRES_WINNER"
      );
    }
  } else if (data.resultType === "ABANDONED") {
    if (isKnockoutStage && !data.winnerTeamId) {
      throw new QuickResultServiceError(
        "নকআউট ম্যাচে পরিত্যক্ত ফলাফল সংরক্ষণ করতে টস বা কমিটির সিদ্ধান্তের বিজয়ী দল নির্বাচন করুন",
        400,
        "KNOCKOUT_ABANDONED_REQUIRES_WINNER"
      );
    }
  }

  const transactionResult = await db.$transaction(async (tx) => {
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

    // 6. Winner change, downstream lock guard, safe re-advance & elimination
    const oldWinnerId = match.winnerTeamId;
    const newWinnerId = data.winnerTeamId || null;
    const isWinnerChanging = oldWinnerId !== null && oldWinnerId !== newWinnerId;

    if (isWinnerChanging) {
      // Downstream Lock Guard:
      // If any downstream match involving the old winner is LIVE or COMPLETED, BLOCK winner change!
      const downstreamCheck = await checkDownstreamLocked(
        {
          id: match.id,
          tournamentId: match.tournamentId,
          roundNumber: match.roundNumber,
          winnerTeamId: oldWinnerId,
          nextMatchId: match.nextMatchId,
        },
        tx
      );

      if (downstreamCheck.locked) {
        throw new QuickResultServiceError(
          bn.quickResult.downstreamMatchStarted,
          400,
          "DOWNSTREAM_MATCH_LOCKED"
        );
      }

      // Safe Re-Advance:
      // (a) If direct linked nextMatch exists and is SCHEDULED, re-advance new winner into the slot
      if (match.nextMatchId) {
        const nextMatch = await tx.match.findUnique({
          where: { id: match.nextMatchId },
          select: { id: true, status: true, teamAId: true, teamBId: true },
        });

        if (nextMatch && nextMatch.status === MatchStatus.SCHEDULED) {
          if (match.nextMatchSlot === "A") {
            await tx.match.update({
              where: { id: nextMatch.id },
              data: { teamAId: newWinnerId },
            });
          } else if (match.nextMatchSlot === "B") {
            await tx.match.update({
              where: { id: nextMatch.id },
              data: { teamBId: newWinnerId },
            });
          } else {
            if (nextMatch.teamAId === oldWinnerId) {
              await tx.match.update({
                where: { id: nextMatch.id },
                data: { teamAId: newWinnerId },
              });
            } else if (nextMatch.teamBId === oldWinnerId) {
              await tx.match.update({
                where: { id: nextMatch.id },
                data: { teamBId: newWinnerId },
              });
            }
          }
        }
      }

      // (b) Round-by-Round mode: check if oldWinnerId is assigned to any higher-round SCHEDULED or BYE match
      const higherDownstream = await tx.match.findMany({
        where: {
          tournamentId,
          roundNumber: { gt: match.roundNumber },
          deletedAt: null,
          OR: [
            { status: MatchStatus.SCHEDULED },
            { isBye: true },
          ],
          AND: [
            { OR: [{ teamAId: oldWinnerId }, { teamBId: oldWinnerId }, { winnerTeamId: oldWinnerId }] },
          ],
        },
        select: {
          id: true,
          roundNumber: true,
          isBye: true,
          teamAId: true,
          teamBId: true,
          winnerTeamId: true,
        },
      });

      const newWinnerTeam = newWinnerId
        ? await tx.tournamentTeam.findUnique({
            where: { id: newWinnerId },
            select: { name: true },
          })
        : null;

      for (const hm of higherDownstream) {
        if (hm.id === match.nextMatchId) continue;

        if (newWinnerId) {
          const conflictInRound = await tx.match.findFirst({
            where: {
              tournamentId,
              roundNumber: hm.roundNumber,
              deletedAt: null,
              id: { not: hm.id },
              OR: [{ teamAId: newWinnerId }, { teamBId: newWinnerId }],
            },
            select: { id: true },
          });

          if (conflictInRound) {
            throw new QuickResultServiceError(
              "নতুন বিজয়ী দল ইতিমধ্যে পরবর্তী রাউন্ডের অন্য ম্যাচে যুক্ত রয়েছে — আগে পরবর্তী রাউন্ড পুনর্গঠন করুন",
              400,
              "DOWNSTREAM_TEAM_CONFLICT"
            );
          }
        }

        const updateData: {
          teamAId?: string | null;
          teamBId?: string | null;
          teamASource?: string | null;
          winnerTeamId?: string | null;
        } = {};
        if (hm.teamAId === oldWinnerId) {
          updateData.teamAId = newWinnerId;
          if (hm.isBye && newWinnerTeam) {
            updateData.teamASource = newWinnerTeam.name;
          }
        }
        if (hm.teamBId === oldWinnerId) updateData.teamBId = newWinnerId;
        if (hm.isBye && hm.winnerTeamId === oldWinnerId) {
          updateData.winnerTeamId = newWinnerId;
        }
        await tx.match.update({
          where: { id: hm.id },
          data: updateData,
        });
      }
    } else if (oldWinnerId === null && newWinnerId) {
      // First-time save with winner:
      if (match.nextMatchId) {
        const nextMatch = await tx.match.findUnique({
          where: { id: match.nextMatchId },
          select: { id: true, status: true },
        });
        if (nextMatch && nextMatch.status === MatchStatus.SCHEDULED) {
          if (match.nextMatchSlot === "A") {
            await tx.match.update({
              where: { id: nextMatch.id },
              data: { teamAId: newWinnerId },
            });
          } else if (match.nextMatchSlot === "B") {
            await tx.match.update({
              where: { id: nextMatch.id },
              data: { teamBId: newWinnerId },
            });
          }
        }
      }
    }

    // Clean up any removed player stats if editing
    const currentStatPlayerIds = data.playerStats.map((s) => s.playerId);
    await tx.playerMatchStats.deleteMany({
      where: {
        matchId,
        playerId: {
          notIn: currentStatPlayerIds,
        },
      },
    });

    // 7. Update Match to COMPLETED, freeze rules snapshot, bump ogVersion, and clear ogImageUrl
    const isEdit = match.status === MatchStatus.COMPLETED || match.winnerTeamId !== null;
    const rulesSnapshot = (match.rulesSnapshotJson ?? tournament.rulesJson) as Prisma.InputJsonValue;

    await tx.match.update({
      where: { id: matchId },
      data: {
        status:
          data.resultType === "ABANDONED"
            ? MatchStatus.ABANDONED
            : MatchStatus.COMPLETED,
        rulesSnapshotJson: rulesSnapshot,
        winnerTeamId: data.winnerTeamId || null,
        resultType: data.resultType as MatchResultType,
        marginRuns: data.marginRuns || null,
        marginWickets: data.marginWickets || null,
        marginBallsRemaining: data.marginBallsRemaining || null,
        tieBreakerType: data.tieBreakerType || null,
        momPlayerId: finalMomPlayerId,
        completedAt: new Date(),
        ogVersion: isEdit ? { increment: 1 } : (match.ogVersion || 1),
        ogImageUrl: null,
      },
    });

    // Recompute team eliminations & stale luckyLoserRound atomically after match update
    await recomputeTournamentEliminations(tournamentId, tx);

    const updatedMatch = await tx.match.findUniqueOrThrow({
      where: { id: matchId },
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

    // Clean up superseded R2 OG card if match previously had an uploaded card
    if (match.ogImageUrl) {
      void deleteR2AssetByUrl(match.ogImageUrl);
    }

    return {
      match: updatedMatch,
      innings: [savedInnings1, savedInnings2],
      playerStats: savedStats,
      suggestedMoM,
    };
  }, {
    timeout: 20000,
    maxWait: 10000,
  });

  // Revalidate Next.js cache paths
  try {
    revalidatePath(`/organizer/tournaments/${tournamentId}`);
    revalidatePath(`/organizer/tournaments/${tournamentId}/matches/${matchId}/result`);
    if (tournament.slug) {
      revalidatePath(`/t/${tournament.slug}`);
    }
    revalidatePath(`/m/${matchId}`);
  } catch {
    // safe fallback in environments without Next.js cache context
  }

  // Fail-safe analytics recording for completed match
  await recordAnalyticsEvent({
    eventName: "match_completed",
    actorUserId: userId,
    tournamentId,
    matchId,
    metaJson: {
      matchNo: transactionResult.match.matchNo,
      roundNumber: transactionResult.match.roundNumber,
      resultType: data.resultType,
      winnerTeamId: data.winnerTeamId || null,
      momPlayerId: transactionResult.match.momPlayerId,
    },
  });

  return transactionResult;
}

/**
 * Explicit helper for editing completed match results (Task 2.5).
 */
export async function editMatchResult(args: {
  tournamentId: string;
  matchId: string;
  input: SaveQuickResultInput;
  userId: string;
}) {
  return saveQuickResult(args);
}

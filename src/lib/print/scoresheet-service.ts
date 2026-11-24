import { db } from "@/lib/db";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits, formatBanglaDate, formatBanglaTime } from "@/lib/format/bangla";

export class ScoresheetServiceError extends Error {
  readonly status: 400 | 401 | 403 | 404;
  readonly code: string;

  constructor(message: string, status: 400 | 401 | 403 | 404, code: string) {
    super(message);
    this.name = "ScoresheetServiceError";
    this.status = status;
    this.code = code;
  }
}

export interface ScoresheetPlayer {
  id: string;
  name: string;
  khelaghorId?: string | null;
  jerseyNo?: number | null;
  isCaptain?: boolean;
  playingRole?: string | null;
}

export interface ScoresheetTeam {
  id: string;
  name: string;
  shortName: string;
  themeColor?: string | null;
  players: ScoresheetPlayer[];
}

export interface ScoresheetMatchSummary {
  id: string;
  matchNo: number;
  formattedMatchNo: string;
  roundNumber: number;
  roundName: string;
  groundName?: string | null;
  scheduledAt?: string | null;
  formattedDate?: string | null;
  formattedTime?: string | null;
  teamAName: string;
  teamBName: string;
  status: string;
}

export interface ScoresheetData {
  tournament: {
    id: string;
    name: string;
    slug: string;
    venue?: string | null;
    district?: string | null;
    upazila?: string | null;
    pitchType: string;
    format: string;
    rules: {
      playersPerTeam: number;
      oversPerMatch: number;
      ballsPerOver: number;
      maxBowlerOvers: number;
    };
  };
  availableMatches: ScoresheetMatchSummary[];
  selectedMatch: {
    id: string;
    matchNo: number;
    formattedMatchNo: string;
    roundNumber: number;
    roundName: string;
    groundName?: string | null;
    scheduledAt?: string | null;
    formattedDate?: string | null;
    formattedTime?: string | null;
    status: string;
    teamA?: ScoresheetTeam | null;
    teamB?: ScoresheetTeam | null;
  } | null;
}

/**
 * Fetches tournament, match, and squad data formatted specifically for the
 * printable A4 paper scoresheet.
 *
 * PRIVACY & SECURITY GUARDS:
 * 1. Checks TournamentStaff authority (OWNER or SCORER).
 * 2. Explicit deletedAt: null on all queries.
 * 3. Never leaks phone numbers, captainPhoneHmac, joinCodes, or photos.
 */
export async function getScoresheetData(
  tournamentId: string,
  matchId: string | null | undefined,
  userId: string | null | undefined
): Promise<ScoresheetData> {
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });

  if (!authCheck.authorized) {
    throw new ScoresheetServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      authCheck.error?.status || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  // 1. Fetch tournament info (Strict soft-delete check)
  const tournament = await db.tournament.findFirst({
    where: { id: tournamentId, deletedAt: null },
    select: {
      id: true,
      name: true,
      slug: true,
      venue: true,
      district: true,
      upazila: true,
      pitchType: true,
      format: true,
      rulesJson: true,
    },
  });

  if (!tournament) {
    throw new ScoresheetServiceError(
      bn.tournament.tournamentNotFound,
      404,
      "TOURNAMENT_NOT_FOUND"
    );
  }

  // Parse rules with safe defaults
  const rules = (tournament.rulesJson as {
    playersPerTeam?: number;
    oversPerMatch?: number;
    ballsPerOver?: number;
    maxBowlerOvers?: number;
  }) || {};

  const playersPerTeam = rules.playersPerTeam ?? 9;
  const oversPerMatch = rules.oversPerMatch ?? 8;
  const ballsPerOver = rules.ballsPerOver ?? 6;
  const maxBowlerOvers =
    rules.maxBowlerOvers ?? Math.ceil(oversPerMatch / 4);

  // 2. Fetch all matches for the tournament (for the print switcher)
  const matches = await db.match.findMany({
    where: { tournamentId, deletedAt: null },
    include: {
      teamA: { select: { id: true, name: true, shortName: true } },
      teamB: { select: { id: true, name: true, shortName: true } },
    },
    orderBy: [{ roundNumber: "asc" }, { matchNo: "asc" }],
  });

  const availableMatches: ScoresheetMatchSummary[] = matches.map((m) => {
    const scheduledDate = m.scheduledAt ? new Date(m.scheduledAt) : null;
    return {
      id: m.id,
      matchNo: m.matchNo,
      formattedMatchNo: toBengaliDigits(m.matchNo),
      roundNumber: m.roundNumber,
      roundName: m.roundName,
      groundName: m.groundName,
      scheduledAt: m.scheduledAt ? m.scheduledAt.toISOString() : null,
      formattedDate: scheduledDate ? formatBanglaDate(scheduledDate) : null,
      formattedTime: scheduledDate ? formatBanglaTime(scheduledDate) : null,
      teamAName: m.teamA?.name || "দল ১ (Team A)",
      teamBName: m.teamB?.name || "দল ২ (Team B)",
      status: m.status,
    };
  });

  // 3. Resolve selected match
  let targetMatch = matches.find((m) => m.id === matchId);
  if (!targetMatch && matchId) {
    // If an invalid matchId was provided, fall back to null
    targetMatch = undefined;
  }

  let selectedMatch = null;

  if (targetMatch) {
    // Fetch squads for Team A and Team B (Strict privacy: NO phones, NO joinCodes, NO photos)
    const teamAWithSquad = targetMatch.teamAId
      ? await db.tournamentTeam.findFirst({
          where: { id: targetMatch.teamAId, deletedAt: null },
          select: {
            id: true,
            name: true,
            shortName: true,
            themeColor: true,
            squad: {
              where: { isActive: true },
              include: {
                player: {
                  select: {
                    id: true,
                    name: true,
                    khelaghorId: true,
                    playingRole: true,
                  },
                },
              },
              orderBy: [{ isCaptain: "desc" }, { createdAt: "asc" }],
            },
          },
        })
      : null;

    const teamBWithSquad = targetMatch.teamBId
      ? await db.tournamentTeam.findFirst({
          where: { id: targetMatch.teamBId, deletedAt: null },
          select: {
            id: true,
            name: true,
            shortName: true,
            themeColor: true,
            squad: {
              where: { isActive: true },
              include: {
                player: {
                  select: {
                    id: true,
                    name: true,
                    khelaghorId: true,
                    playingRole: true,
                  },
                },
              },
              orderBy: [{ isCaptain: "desc" }, { createdAt: "asc" }],
            },
          },
        })
      : null;

    const scheduledDate = targetMatch.scheduledAt
      ? new Date(targetMatch.scheduledAt)
      : null;

    selectedMatch = {
      id: targetMatch.id,
      matchNo: targetMatch.matchNo,
      formattedMatchNo: toBengaliDigits(targetMatch.matchNo),
      roundNumber: targetMatch.roundNumber,
      roundName: targetMatch.roundName,
      groundName: targetMatch.groundName,
      scheduledAt: targetMatch.scheduledAt
        ? targetMatch.scheduledAt.toISOString()
        : null,
      formattedDate: scheduledDate ? formatBanglaDate(scheduledDate) : null,
      formattedTime: scheduledDate ? formatBanglaTime(scheduledDate) : null,
      status: targetMatch.status,
      teamA: teamAWithSquad
        ? {
            id: teamAWithSquad.id,
            name: teamAWithSquad.name,
            shortName: teamAWithSquad.shortName,
            themeColor: teamAWithSquad.themeColor,
            players: teamAWithSquad.squad.map((sm) => ({
              id: sm.player.id,
              name: sm.player.name,
              khelaghorId: sm.player.khelaghorId,
              jerseyNo: sm.jerseyNo,
              isCaptain: sm.isCaptain,
              playingRole: sm.player.playingRole,
            })),
          }
        : null,
      teamB: teamBWithSquad
        ? {
            id: teamBWithSquad.id,
            name: teamBWithSquad.name,
            shortName: teamBWithSquad.shortName,
            themeColor: teamBWithSquad.themeColor,
            players: teamBWithSquad.squad.map((sm) => ({
              id: sm.player.id,
              name: sm.player.name,
              khelaghorId: sm.player.khelaghorId,
              jerseyNo: sm.jerseyNo,
              isCaptain: sm.isCaptain,
              playingRole: sm.player.playingRole,
            })),
          }
        : null,
    };
  }

  return {
    tournament: {
      id: tournament.id,
      name: tournament.name,
      slug: tournament.slug,
      venue: tournament.venue,
      district: tournament.district,
      upazila: tournament.upazila,
      pitchType: tournament.pitchType,
      format: tournament.format,
      rules: {
        playersPerTeam,
        oversPerMatch,
        ballsPerOver,
        maxBowlerOvers,
      },
    },
    availableMatches,
    selectedMatch,
  };
}

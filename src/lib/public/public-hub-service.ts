import { db } from "@/lib/db";
import { MatchStatus, TournamentStatus } from "@prisma/client";
import {
  toBengaliDigits,
  formatBanglaDate,
  formatBanglaTime,
  formatWinMargin,
  DHAKA_TIMEZONE,
  WinResult,
  WinType,
} from "@/lib/format/bangla";
import {
  getTournamentLeaderboards,
  TournamentLeaderboards,
} from "@/lib/leaderboard/leaderboard-service";
import { GroupPointsTable } from "@/lib/cricket/points-table";
import { getTournamentGroupsAndPointsTable } from "@/lib/group/group-service";

export interface PublicTeamSummary {
  id: string;
  name: string;
  shortName: string;
  themeColor: string | null;
}

export interface PublicInningsSummary {
  id: string;
  inningsNo: number;
  battingTeamId: string;
  bowlingTeamId: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  allottedBalls: number | null;
  formattedScore: string; // e.g. "৮৪/৪ (৮.০)"
  overs: string;
  isCompleted: boolean;
}

export interface PublicPlayerMeta {
  id: string;
  name: string;
  khelaghorId: string;
  photoUrl: string | null;
}

export interface PublicMatchItem {
  id: string;
  matchNo: number;
  formattedMatchNo: string;
  roundNumber: number;
  roundName: string;
  groundName: string | null;
  scheduledAt: string | null;
  formattedTime: string | null;
  formattedDate: string | null;
  status: MatchStatus;
  isBye: boolean;
  teamA: PublicTeamSummary | null;
  teamB: PublicTeamSummary | null;
  teamASource: string | null;
  teamBSource: string | null;
  winnerTeam: PublicTeamSummary | null;
  resultText: string | null;
  momPlayer: PublicPlayerMeta | null;
  innings: PublicInningsSummary[];
  isToday: boolean;
  ogImageUrl: string | null;
}

export interface PublicRoundGroup {
  roundNumber: number;
  roundName: string;
  matches: PublicMatchItem[];
}

export interface PublicTournamentHubData {
  tournament: {
    id: string;
    slug: string;
    name: string;
    venue: string | null;
    district: string | null;
    upazila: string | null;
    startDate: string | null;
    formattedStartDate: string | null;
    status: TournamentStatus;
    format: string;
    playersPerTeam: number;
    oversPerInnings: number;
    ogImageUrl: string | null;
    ogVersion: number;
  };
  teams: PublicTeamSummary[];
  rounds: PublicRoundGroup[];
  todayMatches: PublicMatchItem[];
  leaderboards: TournamentLeaderboards;
  pointsTable: GroupPointsTable[];
}

export interface PublicBatterLine {
  playerId: string;
  playerName: string;
  khelaghorId: string;
  runs: number;
  formattedRuns: string;
  ballsFaced: number;
  formattedBallsFaced: string;
  fours: number;
  formattedFours: string;
  sixes: number;
  formattedSixes: string;
  strikeRate: number;
  formattedStrikeRate: string;
  isOut: boolean;
  dismissalText: string | null;
}

export interface PublicBowlerLine {
  playerId: string;
  playerName: string;
  khelaghorId: string;
  ballsBowled: number;
  overs: string;
  formattedOvers: string;
  maidens: number;
  formattedMaidens: string;
  runsConceded: number;
  formattedRunsConceded: string;
  wickets: number;
  formattedWickets: string;
  economy: number;
  formattedEconomy: string;
}

export interface PublicMatchScorecardData {
  tournament: {
    id: string;
    slug: string;
    name: string;
    venue: string | null;
  };
  match: {
    id: string;
    matchNo: number;
    formattedMatchNo: string;
    roundNumber: number;
    roundName: string;
    groundName: string | null;
    scheduledAt: string | null;
    formattedDateTime: string | null;
    status: MatchStatus;
    isBye: boolean;
    teamA: PublicTeamSummary | null;
    teamB: PublicTeamSummary | null;
    winnerTeam: PublicTeamSummary | null;
    resultText: string | null;
    momPlayer: PublicPlayerMeta | null;
    ogImageUrl: string | null;
    ogVersion: number;
  };
  innings1: {
    summary: PublicInningsSummary | null;
    battingTeam: PublicTeamSummary | null;
    bowlingTeam: PublicTeamSummary | null;
    batters: PublicBatterLine[];
    bowlers: PublicBowlerLine[];
  } | null;
  innings2: {
    summary: PublicInningsSummary | null;
    battingTeam: PublicTeamSummary | null;
    bowlingTeam: PublicTeamSummary | null;
    batters: PublicBatterLine[];
    bowlers: PublicBowlerLine[];
  } | null;
}

function isDateToday(date: Date | string | null): boolean {
  if (!date) return false;
  try {
    const d = typeof date === "string" ? new Date(date) : date;
    if (isNaN(d.getTime())) return false;
    const now = new Date();
    const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: DHAKA_TIMEZONE });
    return formatter.format(now) === formatter.format(d);
  } catch {
    return false;
  }
}

function formatOvers(balls: number): string {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function maskPlayerPhoto(player: {
  id: string;
  name: string;
  khelaghorId: string;
  photoUrl: string | null;
  isMinor: boolean;
  hidePhotoPublicly: boolean;
}): PublicPlayerMeta {
  return {
    id: player.id,
    name: player.name,
    khelaghorId: player.khelaghorId,
    photoUrl: player.isMinor || player.hidePhotoPublicly ? null : player.photoUrl,
  };
}

/**
 * Fetches public tournament hub data.
 * Strictly returns null for DRAFT, ARCHIVED, or soft-deleted tournaments.
 */
export async function getPublicTournamentHub(
  slug: string
): Promise<PublicTournamentHubData | null> {
  const tournament = await db.tournament.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      venue: true,
      district: true,
      upazila: true,
      startDate: true,
      format: true,
      status: true,
      rulesJson: true,
      ogImageUrl: true,
      ogVersion: true,
      deletedAt: true,
    },
  });

  // Guard: DRAFT, ARCHIVED, or soft-deleted tournaments MUST return 404
  if (
    !tournament ||
    tournament.deletedAt ||
    tournament.status === TournamentStatus.DRAFT ||
    tournament.status === TournamentStatus.ARCHIVED
  ) {
    return null;
  }

  const rules = tournament.rulesJson as {
    playersPerTeam?: number;
    oversPerInnings?: number;
  } | null;
  const playersPerTeam = rules?.playersPerTeam ?? 9;
  const oversPerInnings = rules?.oversPerInnings ?? 8;

  // Fetch approved teams (Strict privacy: NO joinCode, NO captainPhoneHmac, NO PENDING/REJECTED)
  const teams = await db.tournamentTeam.findMany({
    where: {
      tournamentId: tournament.id,
      approvalStatus: "APPROVED",
      deletedAt: null,
    },
    select: {
      id: true,
      name: true,
      shortName: true,
      themeColor: true,
    },
    orderBy: {
      name: "asc",
    },
  });

  const teamMap = new Map<string, PublicTeamSummary>();
  for (const t of teams) {
    teamMap.set(t.id, t);
  }

  // Fetch matches with explicit deletedAt: null on all relations
  const rawMatches = await db.match.findMany({
    where: {
      tournamentId: tournament.id,
      deletedAt: null,
    },
    include: {
      teamA: {
        select: {
          id: true,
          name: true,
          shortName: true,
          themeColor: true,
        },
      },
      teamB: {
        select: {
          id: true,
          name: true,
          shortName: true,
          themeColor: true,
        },
      },
      winnerTeam: {
        select: {
          id: true,
          name: true,
          shortName: true,
          themeColor: true,
        },
      },
      momPlayer: {
        select: {
          id: true,
          name: true,
          khelaghorId: true,
          photoUrl: true,
          isMinor: true,
          hidePhotoPublicly: true,
        },
      },
      innings: {
        orderBy: { inningsNo: "asc" },
        select: {
          id: true,
          inningsNo: true,
          battingTeamId: true,
          bowlingTeamId: true,
          runs: true,
          wickets: true,
          legalBalls: true,
          allottedBalls: true,
          isCompleted: true,
        },
      },
    },
    orderBy: [{ roundNumber: "asc" }, { matchNo: "asc" }],
  });

  const allMatches: PublicMatchItem[] = rawMatches.map((m) => {
    let resultText: string | null = null;
    if (m.resultType === "BYE") {
      resultText = m.winnerTeam ? `${m.winnerTeam.name} বাই (Bye) পেয়ে জয়ী` : "বাই (Bye)";
    } else if (m.status === MatchStatus.COMPLETED && m.resultType) {
      const winResult: WinResult = {
        type: m.resultType as WinType,
        winnerName: m.winnerTeam?.name,
        margin:
          m.resultType === "BY_RUNS"
            ? m.marginRuns ?? undefined
            : m.resultType === "BY_WICKETS"
            ? m.marginWickets ?? undefined
            : undefined,
      };
      resultText = formatWinMargin(winResult);
    } else if (m.status === MatchStatus.WALKOVER) {
      resultText = m.winnerTeam ? `${m.winnerTeam.name} ওয়াকওভারে জয়ী` : "ওয়াকওভার";
    }

    const isToday = isDateToday(m.scheduledAt) || m.status === MatchStatus.LIVE;

    const inningsFormatted: PublicInningsSummary[] = m.innings.map((inn) => {
      const overs = formatOvers(inn.legalBalls);
      return {
        id: inn.id,
        inningsNo: inn.inningsNo,
        battingTeamId: inn.battingTeamId,
        bowlingTeamId: inn.bowlingTeamId,
        runs: inn.runs,
        wickets: inn.wickets,
        legalBalls: inn.legalBalls,
        allottedBalls: inn.allottedBalls,
        overs,
        formattedScore: `${toBengaliDigits(inn.runs)}/${toBengaliDigits(inn.wickets)} (${toBengaliDigits(overs)})`,
        isCompleted: inn.isCompleted,
      };
    });

    return {
      id: m.id,
      matchNo: m.matchNo,
      formattedMatchNo: toBengaliDigits(m.matchNo),
      roundNumber: m.roundNumber,
      roundName: m.roundName,
      groundName: m.groundName,
      scheduledAt: m.scheduledAt ? m.scheduledAt.toISOString() : null,
      formattedTime: m.scheduledAt ? formatBanglaTime(m.scheduledAt) : null,
      formattedDate: m.scheduledAt ? formatBanglaDate(m.scheduledAt) : null,
      status: m.status,
      isBye: m.isBye,
      teamA: m.teamA,
      teamB: m.teamB,
      teamASource: m.teamASource,
      teamBSource: m.teamBSource,
      winnerTeam: m.winnerTeam,
      resultText,
      momPlayer: m.momPlayer ? maskPlayerPhoto(m.momPlayer) : null,
      innings: inningsFormatted,
      isToday,
      ogImageUrl: m.ogImageUrl,
    };
  });

  // Group matches by round
  const roundMap = new Map<number, PublicRoundGroup>();
  for (const m of allMatches) {
    let group = roundMap.get(m.roundNumber);
    if (!group) {
      group = {
        roundNumber: m.roundNumber,
        roundName: m.roundName,
        matches: [],
      };
      roundMap.set(m.roundNumber, group);
    }
    group.matches.push(m);
  }

  const rounds = Array.from(roundMap.values()).sort(
    (a, b) => a.roundNumber - b.roundNumber
  );

  const todayMatches = allMatches.filter((m) => m.isToday);

  // Fetch Leaderboards
  const leaderboards = await getTournamentLeaderboards(tournament.id, { limit: 5 });

  // Fetch Points Table / Groups
  const { groups } = await getTournamentGroupsAndPointsTable(tournament.id);

  return {
    tournament: {
      id: tournament.id,
      slug: tournament.slug,
      name: tournament.name,
      venue: tournament.venue,
      district: tournament.district,
      upazila: tournament.upazila,
      startDate: tournament.startDate ? tournament.startDate.toISOString() : null,
      formattedStartDate: tournament.startDate
        ? formatBanglaDate(tournament.startDate)
        : null,
      status: tournament.status,
      format: tournament.format,
      playersPerTeam,
      oversPerInnings,
      ogImageUrl: tournament.ogImageUrl,
      ogVersion: tournament.ogVersion,
    },
    teams,
    rounds,
    todayMatches,
    leaderboards,
    pointsTable: groups,
  };
}

/**
 * Fetches public match scorecard data.
 * Strictly returns null for DRAFT, ARCHIVED, or soft-deleted tournaments / matches.
 */
export async function getPublicMatchScorecard(
  matchId: string
): Promise<PublicMatchScorecardData | null> {
  const match = await db.match.findUnique({
    where: { id: matchId },
    include: {
      tournament: {
        select: {
          id: true,
          slug: true,
          name: true,
          venue: true,
          status: true,
          deletedAt: true,
        },
      },
      teamA: {
        select: {
          id: true,
          name: true,
          shortName: true,
          themeColor: true,
        },
      },
      teamB: {
        select: {
          id: true,
          name: true,
          shortName: true,
          themeColor: true,
        },
      },
      winnerTeam: {
        select: {
          id: true,
          name: true,
          shortName: true,
          themeColor: true,
        },
      },
      momPlayer: {
        select: {
          id: true,
          name: true,
          khelaghorId: true,
          photoUrl: true,
          isMinor: true,
          hidePhotoPublicly: true,
        },
      },
      innings: {
        orderBy: { inningsNo: "asc" },
      },
      playerStats: {
        where: {
          deletedAt: null,
        },
        include: {
          player: {
            select: {
              id: true,
              name: true,
              khelaghorId: true,
              photoUrl: true,
              isMinor: true,
              hidePhotoPublicly: true,
            },
          },
        },
      },
    },
  });

  // Guard: match or tournament soft-deleted, or tournament is DRAFT/ARCHIVED
  if (
    !match ||
    match.deletedAt ||
    !match.tournament ||
    match.tournament.deletedAt ||
    match.tournament.status === TournamentStatus.DRAFT ||
    match.tournament.status === TournamentStatus.ARCHIVED
  ) {
    return null;
  }

  let resultText: string | null = null;
  if (match.resultType === "BYE") {
    resultText = match.winnerTeam
      ? `${match.winnerTeam.name} বাই (Bye) পেয়ে জয়ী`
      : "বাই (Bye)";
  } else if (match.status === MatchStatus.COMPLETED && match.resultType) {
    const winResult: WinResult = {
      type: match.resultType as WinType,
      winnerName: match.winnerTeam?.name,
      margin:
        match.resultType === "BY_RUNS"
          ? match.marginRuns ?? undefined
          : match.resultType === "BY_WICKETS"
          ? match.marginWickets ?? undefined
          : undefined,
    };
    resultText = formatWinMargin(winResult);
  } else if (match.status === MatchStatus.WALKOVER) {
    resultText = match.winnerTeam
      ? `${match.winnerTeam.name} ওয়াকওভারে জয়ী`
      : "ওয়াকওভার";
  }

  const teamMap = new Map<string, PublicTeamSummary>();
  if (match.teamA) teamMap.set(match.teamA.id, match.teamA);
  if (match.teamB) teamMap.set(match.teamB.id, match.teamB);

  const playerStats = match.playerStats;

  // Group player stats by innings
  const inn1 = match.innings.find((i) => i.inningsNo === 1);
  const inn2 = match.innings.find((i) => i.inningsNo === 2);

  function buildInningsDetails(inn: typeof inn1) {
    if (!inn) return null;
    const overs = formatOvers(inn.legalBalls);
    const summary: PublicInningsSummary = {
      id: inn.id,
      inningsNo: inn.inningsNo,
      battingTeamId: inn.battingTeamId,
      bowlingTeamId: inn.bowlingTeamId,
      runs: inn.runs,
      wickets: inn.wickets,
      legalBalls: inn.legalBalls,
      allottedBalls: inn.allottedBalls,
      overs,
      formattedScore: `${toBengaliDigits(inn.runs)}/${toBengaliDigits(inn.wickets)} (${toBengaliDigits(overs)})`,
      isCompleted: inn.isCompleted,
    };

    const battingTeam = teamMap.get(inn.battingTeamId) ?? null;
    const bowlingTeam = teamMap.get(inn.bowlingTeamId) ?? null;

    // Batters: players of batting team
    const battingStats = playerStats.filter(
      (ps) => ps.teamId === inn.battingTeamId && (ps.ballsFaced > 0 || ps.runs > 0 || ps.isOut)
    );

    const batters: PublicBatterLine[] = battingStats.map((ps) => {
      const strikeRate =
        ps.ballsFaced > 0
          ? Math.round(((ps.runs / ps.ballsFaced) * 100) * 100) / 100
          : 0;
      return {
        playerId: ps.player.id,
        playerName: ps.player.name,
        khelaghorId: ps.player.khelaghorId,
        runs: ps.runs,
        formattedRuns: toBengaliDigits(ps.runs),
        ballsFaced: ps.ballsFaced,
        formattedBallsFaced: toBengaliDigits(ps.ballsFaced),
        fours: ps.fours,
        formattedFours: toBengaliDigits(ps.fours),
        sixes: ps.sixes,
        formattedSixes: toBengaliDigits(ps.sixes),
        strikeRate,
        formattedStrikeRate: toBengaliDigits(strikeRate.toFixed(2)),
        isOut: ps.isOut,
        dismissalText: ps.dismissalText,
      };
    });

    // Bowlers: players of bowling team
    const bowlingStats = playerStats.filter(
      (ps) => ps.teamId === inn.bowlingTeamId && ps.ballsBowled > 0
    );

    const bowlers: PublicBowlerLine[] = bowlingStats.map((ps) => {
      const bowlOvers = formatOvers(ps.ballsBowled);
      const economy =
        ps.ballsBowled > 0
          ? Math.round((ps.runsConceded / (ps.ballsBowled / 6)) * 100) / 100
          : 0;
      return {
        playerId: ps.player.id,
        playerName: ps.player.name,
        khelaghorId: ps.player.khelaghorId,
        ballsBowled: ps.ballsBowled,
        overs: bowlOvers,
        formattedOvers: toBengaliDigits(bowlOvers),
        maidens: ps.maidens,
        formattedMaidens: toBengaliDigits(ps.maidens),
        runsConceded: ps.runsConceded,
        formattedRunsConceded: toBengaliDigits(ps.runsConceded),
        wickets: ps.wickets,
        formattedWickets: toBengaliDigits(ps.wickets),
        economy,
        formattedEconomy: toBengaliDigits(economy.toFixed(2)),
      };
    });

    return {
      summary,
      battingTeam,
      bowlingTeam,
      batters,
      bowlers,
    };
  }

  const innings1 = buildInningsDetails(inn1);
  const innings2 = buildInningsDetails(inn2);

  const formattedDateTime = match.scheduledAt
    ? `${formatBanglaDate(match.scheduledAt)}, ${formatBanglaTime(match.scheduledAt)}`
    : null;

  return {
    tournament: {
      id: match.tournament.id,
      slug: match.tournament.slug,
      name: match.tournament.name,
      venue: match.tournament.venue,
    },
    match: {
      id: match.id,
      matchNo: match.matchNo,
      formattedMatchNo: toBengaliDigits(match.matchNo),
      roundNumber: match.roundNumber,
      roundName: match.roundName,
      groundName: match.groundName,
      scheduledAt: match.scheduledAt ? match.scheduledAt.toISOString() : null,
      formattedDateTime,
      status: match.status,
      isBye: match.isBye,
      teamA: match.teamA,
      teamB: match.teamB,
      winnerTeam: match.winnerTeam,
      resultText,
      momPlayer: match.momPlayer ? maskPlayerPhoto(match.momPlayer) : null,
      ogImageUrl: match.ogImageUrl,
      ogVersion: match.ogVersion,
    },
    innings1,
    innings2,
  };
}

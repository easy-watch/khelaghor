import { db } from "@/lib/db";
import {
  MatchStatus,
  Prisma,
  TeamApprovalStatus,
  TournamentFormat,
  TournamentStatus,
} from "@prisma/client";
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
import { formatBallLabel, ExtraType, WicketType } from "@/lib/cricket/scoring-reducer";
import {
  PublicSquadMemberDto,
  toPublicSquadMember,
  sortSquadMembers,
  toPublicPlayerIdentity,
} from "./public-mappers";

export interface PublicTeamSummary {
  id: string;
  name: string;
  shortName: string;
  themeColor: string | null;
  squad?: PublicSquadMemberDto[];
}

export interface PublicTeamWithSquad extends PublicTeamSummary {
  squad: PublicSquadMemberDto[];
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
  khelaghorId: string | null;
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
  teams: PublicTeamWithSquad[];
  rounds: PublicRoundGroup[];
  todayMatches: PublicMatchItem[];
  leaderboards: TournamentLeaderboards;
  pointsTable: GroupPointsTable[];
}

export interface PublicBatterLine {
  playerId: string;
  playerName: string;
  khelaghorId: string | null;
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
  khelaghorId: string | null;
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
  khelaghorId?: string | null;
  photoUrl?: string | null;
  isMinor?: boolean | null;
  hidePhotoPublicly?: boolean | null;
  isPublic?: boolean | null;
}): PublicPlayerMeta {
  const identity = toPublicPlayerIdentity(player);
  return {
    id: player.id,
    name: identity.name,
    khelaghorId: identity.khelaghorId,
    photoUrl: identity.photoUrl,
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
  const rawTeams = await db.tournamentTeam.findMany({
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
      squad: {
        where: {
          isActive: true,
          player: { deletedAt: null },
        },
        select: {
          id: true,
          isCaptain: true,
          jerseyNo: true,
          player: {
            select: {
              id: true,
              name: true,
              khelaghorId: true,
              playingRole: true,
              isMinor: true,
              hidePhotoPublicly: true,
              isPublic: true,
              photoUrl: true,
              deletedAt: true,
            },
          },
        },
        orderBy: [{ isCaptain: "desc" }, { jerseyNo: "asc" }, { createdAt: "asc" }],
      },
    },
    orderBy: {
      name: "asc",
    },
  });

  const teams: PublicTeamWithSquad[] = rawTeams.map((t) => {
    const activeSquad = (t.squad ?? []).filter(
      (s) => s.player && !s.player.deletedAt
    );
    return {
      id: t.id,
      name: t.name,
      shortName: t.shortName,
      themeColor: t.themeColor,
      squad: sortSquadMembers(activeSquad).map(toPublicSquadMember),
    };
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
          isPublic: true,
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
      resultText = m.winnerTeam ? `${m.winnerTeam.name} বাই পেয়ে জয়ী` : "বাই";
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
          isPublic: true,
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
              isPublic: true,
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
      ? `${match.winnerTeam.name} বাই পেয়ে জয়ী`
      : "বাই";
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
      const identity = toPublicPlayerIdentity(ps.player);
      return {
        playerId: ps.player.id,
        playerName: identity.name,
        khelaghorId: identity.khelaghorId,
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
      const identity = toPublicPlayerIdentity(ps.player);
      return {
        playerId: ps.player.id,
        playerName: identity.name,
        khelaghorId: identity.khelaghorId,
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

export interface PublicLiveBallDto {
  sequenceNo: number;
  overNo: number;
  ballInOver: number;
  label: string;
  runs: number;
  isWicket: boolean;
  isBoundary: boolean;
  isExtra: boolean;
  extraType: string;
}

export interface PublicLiveMatchData {
  matchId: string;
  status: MatchStatus;
  lastEventSeq: number;
  since: number;
  scorecard: PublicMatchScorecardData;
  newEvents: {
    sequenceNo: number;
    eventKind: string;
    overNo: number | null;
    ballInOver: number | null;
    runsOffBat: number;
    extraRuns: number;
    extraType: string;
    isWicket: boolean;
    wicketType: string | null;
    label: string;
  }[];
  liveOver: {
    overNo: number;
    balls: PublicLiveBallDto[];
  } | null;
  recentBalls: PublicLiveBallDto[];
  chase: {
    target: number;
    requiredRuns: number;
    ballsRemaining: number;
    requiredRunRate: number | null;
  } | null;
  currentBatters?: {
    striker: { id: string; name: string; runs: number; balls: number } | null;
    nonStriker: { id: string; name: string; runs: number; balls: number } | null;
  } | null;
  currentBowler?: {
    id: string;
    name: string;
    overs: string;
    runsConceded: number;
    wickets: number;
  } | null;
}

/**
 * Retrieves the incremental live state for spectator polling on `/m/[id]`.
 * Returns the full updated scorecard, max sequenceNo, events newer than `sinceSeq`,
 * current over ball-by-ball pills, and active crease/chase indicators.
 */
export async function getPublicLiveMatchState({
  matchId,
  sinceSeq = 0,
}: {
  matchId: string;
  sinceSeq?: number;
}): Promise<PublicLiveMatchData | null> {
  const scorecard = await getPublicMatchScorecard(matchId);
  if (!scorecard) {
    return null;
  }

  // Fetch match events and innings summaries for active crease tracking
  const [rawEvents, inningsSummaries] = await Promise.all([
    db.matchEvent.findMany({
      where: { matchId },
      orderBy: { sequenceNo: "asc" },
      select: {
        sequenceNo: true,
        eventKind: true,
        inningsNo: true,
        overNo: true,
        ballInOver: true,
        strikerId: true,
        nonStrikerId: true,
        bowlerId: true,
        runsOffBat: true,
        runsRan: true,
        extraType: true,
        extraRuns: true,
        isLegalDelivery: true,
        isWicket: true,
        wicketType: true,
      },
    }),
    db.inningsSummary.findMany({
      where: { matchId },
      orderBy: { inningsNo: "asc" },
      select: {
        inningsNo: true,
        currentStrikerId: true,
        currentNonStrikerId: true,
        currentBowlerId: true,
        isCompleted: true,
      },
    }),
  ]);

  const lastEventSeq =
    rawEvents.length > 0
      ? rawEvents[rawEvents.length - 1].sequenceNo
      : 0;

  // Events since `sinceSeq`
  const newEvents = rawEvents
    .filter((e) => e.sequenceNo > sinceSeq)
    .map((e) => {
      const extraType = (e.extraType as ExtraType) ?? "NONE";
      const wicketType = (e.wicketType as WicketType) ?? null;
      const label = formatBallLabel(
        e.runsOffBat,
        extraType,
        e.extraRuns,
        e.isWicket,
        wicketType
      );
      return {
        sequenceNo: e.sequenceNo,
        eventKind: String(e.eventKind),
        overNo: e.overNo,
        ballInOver: e.ballInOver,
        runsOffBat: e.runsOffBat,
        extraRuns: e.extraRuns,
        extraType: String(e.extraType),
        isWicket: e.isWicket,
        wicketType: e.wicketType ? String(e.wicketType) : null,
        label,
      };
    });

  // Extract BALL delivery events for live pills (ensure all BALL events are included even if overNo is not indexed)
  const ballEvents = rawEvents.filter(
    (e) => String(e.eventKind) === "BALL"
  );

  const mappedBalls: PublicLiveBallDto[] = ballEvents.map((b) => {
    const extraType = (b.extraType as ExtraType) ?? "NONE";
    const wicketType = (b.wicketType as WicketType) ?? null;
    const label = formatBallLabel(
      b.runsOffBat,
      extraType,
      b.extraRuns,
      b.isWicket,
      wicketType
    );
    const isBoundary =
      extraType === "NONE" && (b.runsOffBat === 4 || b.runsOffBat === 6);
    const isExtra = extraType !== "NONE";
    return {
      sequenceNo: b.sequenceNo,
      overNo: b.overNo ?? 0,
      ballInOver: b.ballInOver ?? 0,
      label,
      runs: b.runsOffBat + b.extraRuns,
      isWicket: b.isWicket,
      isBoundary,
      isExtra,
      extraType: String(b.extraType),
    };
  });

  const recentBalls = mappedBalls.slice(-12);

  let liveOver: PublicLiveMatchData["liveOver"] = null;
  if (ballEvents.length > 0) {
    const lastBall = ballEvents[ballEvents.length - 1];
    const currentOverNo = lastBall.overNo ?? 0;
    const currentInningsNo = lastBall.inningsNo ?? 1;

    const overBalls = mappedBalls.filter((b, idx) => {
      const raw = ballEvents[idx];
      return (
        (raw.inningsNo ?? 1) === currentInningsNo &&
        (raw.overNo ?? 0) === currentOverNo
      );
    });

    liveOver = {
      overNo: currentOverNo,
      balls: overBalls,
    };
  }

  // Active batter & bowler lookup from latest events and scorecard
  let currentBatters: PublicLiveMatchData["currentBatters"] = null;
  let currentBowler: PublicLiveMatchData["currentBowler"] = null;

  const activeInningsSummary =
    inningsSummaries.find((i) => !i.isCompleted) ??
    inningsSummaries[inningsSummaries.length - 1] ??
    null;

  if (ballEvents.length > 0 || activeInningsSummary) {
    const lastBall = ballEvents.length > 0 ? ballEvents[ballEvents.length - 1] : null;
    const allBatters = [
      ...(scorecard.innings1?.batters ?? []),
      ...(scorecard.innings2?.batters ?? []),
    ];
    const allBowlers = [
      ...(scorecard.innings1?.bowlers ?? []),
      ...(scorecard.innings2?.bowlers ?? []),
    ];

    const effectiveStrikerId =
      lastBall?.strikerId ?? activeInningsSummary?.currentStrikerId ?? null;
    const effectiveNonStrikerId =
      lastBall?.nonStrikerId ?? activeInningsSummary?.currentNonStrikerId ?? null;
    const effectiveBowlerId =
      lastBall?.bowlerId ?? activeInningsSummary?.currentBowlerId ?? null;

    const strikerMatch = effectiveStrikerId
      ? allBatters.find((b) => b.playerId === effectiveStrikerId)
      : null;
    const nonStrikerMatch = effectiveNonStrikerId
      ? allBatters.find((b) => b.playerId === effectiveNonStrikerId)
      : null;
    const bowlerMatch = effectiveBowlerId
      ? allBowlers.find((b) => b.playerId === effectiveBowlerId)
      : null;

    if (strikerMatch || nonStrikerMatch) {
      currentBatters = {
        striker: strikerMatch
          ? {
              id: strikerMatch.playerId,
              name: strikerMatch.playerName,
              runs: strikerMatch.runs,
              balls: strikerMatch.ballsFaced,
            }
          : null,
        nonStriker: nonStrikerMatch
          ? {
              id: nonStrikerMatch.playerId,
              name: nonStrikerMatch.playerName,
              runs: nonStrikerMatch.runs,
              balls: nonStrikerMatch.ballsFaced,
            }
          : null,
      };
    }

    if (bowlerMatch) {
      currentBowler = {
        id: bowlerMatch.playerId,
        name: bowlerMatch.playerName,
        overs: bowlerMatch.overs,
        runsConceded: bowlerMatch.runsConceded,
        wickets: bowlerMatch.wickets,
      };
    }
  }

  // Chase calculations for 2nd innings
  let chase: PublicLiveMatchData["chase"] = null;
  if (scorecard.innings1?.summary && scorecard.innings2?.summary) {
    const target = scorecard.innings1.summary.runs + 1;
    const currentInn2Runs = scorecard.innings2.summary.runs;
    const currentInn2Balls = scorecard.innings2.summary.legalBalls;
    const allottedBalls = scorecard.innings2.summary.allottedBalls ?? 48; // default 8 overs (48 balls)

    const requiredRuns = Math.max(0, target - currentInn2Runs);
    const ballsRemaining = Math.max(0, allottedBalls - currentInn2Balls);
    const requiredRunRate =
      ballsRemaining > 0
        ? Math.round((requiredRuns / (ballsRemaining / 6)) * 100) / 100
        : null;

    chase = {
      target,
      requiredRuns,
      ballsRemaining,
      requiredRunRate,
    };
  }

  return {
    matchId,
    status: scorecard.match.status,
    lastEventSeq,
    since: sinceSeq,
    scorecard,
    newEvents,
    liveOver,
    recentBalls,
    chase,
    currentBatters,
    currentBowler,
  };
}

export interface PublicOngoingTournamentItem {
  id: string;
  slug: string;
  name: string;
  format: TournamentFormat;
  status: TournamentStatus;
  district: string | null;
  upazila: string | null;
  groundName: string | null;
  startDate: string | null;
  teamCount: number;
  liveMatchCount: number;
}

export interface GetPublicOngoingTournamentsOptions {
  limit?: number;
  query?: string;
  district?: string;
  status?: "ONGOING" | "COMPLETED";
}

/**
 * Fetches publicly visible tournaments (ONGOING by default, optionally COMPLETED).
 * Strictly excludes DRAFT, ARCHIVED, and soft-deleted records, and never selects
 * organizer/staff PII. Sorts tournaments with active LIVE matches first, then
 * newest startDate / createdAt descending.
 */
export async function getPublicOngoingTournaments(
  options: GetPublicOngoingTournamentsOptions = {}
): Promise<PublicOngoingTournamentItem[]> {
  const allowedStatus: TournamentStatus =
    options.status === "COMPLETED"
      ? TournamentStatus.COMPLETED
      : TournamentStatus.ONGOING;

  const trimmedQuery = options.query?.trim();
  const trimmedDistrict = options.district?.trim();
  const limit =
    typeof options.limit === "number" && Number.isFinite(options.limit) && options.limit > 0
      ? Math.min(Math.floor(options.limit), 100)
      : 50;

  const where: Prisma.TournamentWhereInput = {
    deletedAt: null,
    status: allowedStatus,
    ...(trimmedDistrict
      ? {
          district: {
            contains: trimmedDistrict,
            mode: "insensitive",
          },
        }
      : {}),
    ...(trimmedQuery
      ? {
          OR: [
            { name: { contains: trimmedQuery, mode: "insensitive" } },
            { district: { contains: trimmedQuery, mode: "insensitive" } },
            { upazila: { contains: trimmedQuery, mode: "insensitive" } },
            { venue: { contains: trimmedQuery, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const selectFields = {
    id: true,
    slug: true,
    name: true,
    format: true,
    status: true,
    district: true,
    upazila: true,
    venue: true,
    startDate: true,
    createdAt: true,
    _count: {
      select: {
        teams: {
          where: {
            deletedAt: null,
            approvalStatus: TeamApprovalStatus.APPROVED,
          },
        },
        matches: {
          where: {
            deletedAt: null,
            status: MatchStatus.LIVE,
          },
        },
      },
    },
  } satisfies Prisma.TournamentSelect;

  const liveWhere: Prisma.TournamentWhereInput = {
    ...where,
    matches: {
      some: {
        deletedAt: null,
        status: MatchStatus.LIVE,
      },
    },
  };

  const liveRows = await db.tournament.findMany({
    where: liveWhere,
    select: selectFields,
    orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    take: limit,
  });

  const remainingLimit = limit - liveRows.length;
  const nonLiveRows =
    remainingLimit > 0
      ? await db.tournament.findMany({
          where: {
            ...where,
            ...(liveRows.length > 0
              ? { id: { notIn: liveRows.map((r) => r.id) } }
              : {}),
          },
          select: selectFields,
          orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
          take: remainingLimit,
        })
      : [];

  return [...liveRows, ...nonLiveRows].map((t) => ({
    id: t.id,
    slug: t.slug,
    name: t.name,
    format: t.format,
    status: t.status,
    district: t.district ?? null,
    upazila: t.upazila ?? null,
    groundName: t.venue ?? null,
    startDate: t.startDate ? t.startDate.toISOString() : null,
    teamCount: t._count.teams,
    liveMatchCount: t._count.matches,
  }));
}



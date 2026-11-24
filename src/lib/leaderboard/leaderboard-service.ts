import { db } from "@/lib/db";
import { MatchStatus } from "@prisma/client";
import { toBengaliDigits } from "@/lib/format/bangla";

export class LeaderboardServiceError extends Error {
  constructor(
    message: string,
    public statusCode: number = 400,
    public code: string = "LEADERBOARD_ERROR"
  ) {
    super(message);
    this.name = "LeaderboardServiceError";
  }
}

export interface PlayerLeaderboardMeta {
  playerId: string;
  playerName: string;
  khelaghorId: string;
  photoUrl: string | null;
  isMinor: boolean;
  hidePhotoPublicly: boolean;
  teamId: string;
  teamName: string;
  teamShortName: string;
  teamColor: string | null;
  hasPartialStats: boolean;
}

export interface RunScorerEntry extends PlayerLeaderboardMeta {
  rank: number;
  formattedRank: string;
  runs: number;
  formattedRuns: string;
  innings: number;
  formattedInnings: string;
  ballsFaced: number;
  formattedBallsFaced: string;
  strikeRate: number;
  formattedStrikeRate: string;
  fours: number;
  formattedFours: string;
  sixes: number;
  formattedSixes: string;
  highScore: number;
  formattedHighScore: string;
  isNotOutHighScore: boolean;
}

export interface WicketTakerEntry extends PlayerLeaderboardMeta {
  rank: number;
  formattedRank: string;
  wickets: number;
  formattedWickets: string;
  innings: number;
  formattedInnings: string;
  ballsBowled: number;
  formattedBallsBowled: string;
  overs: string;
  formattedOvers: string;
  runsConceded: number;
  formattedRunsConceded: string;
  maidens: number;
  formattedMaidens: string;
  economy: number;
  formattedEconomy: string;
  average: number;
  formattedAverage: string;
  bestBowling: string;
  formattedBestBowling: string;
  bestBowlingWickets: number;
  bestBowlingRuns: number;
}

export interface SixesEntry extends PlayerLeaderboardMeta {
  rank: number;
  formattedRank: string;
  sixes: number;
  formattedSixes: string;
  runs: number;
  formattedRuns: string;
  fours: number;
  formattedFours: string;
  innings: number;
  formattedInnings: string;
}

export interface MomEntry extends PlayerLeaderboardMeta {
  rank: number;
  formattedRank: string;
  momCount: number;
  formattedMomCount: string;
  matchesPlayed: number;
  formattedMatchesPlayed: string;
  totalImpactPoints: number;
  formattedTotalImpactPoints: string;
}

export interface TournamentLeaderboards {
  tournamentId: string;
  tournamentName: string;
  topRuns: RunScorerEntry[];
  topWickets: WicketTakerEntry[];
  mostSixes: SixesEntry[];
  mostMom: MomEntry[];
}

/**
 * Validates that tournament exists and is not soft-deleted.
 */
async function validateTournament(tournamentId: string) {
  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId },
    select: { id: true, name: true, deletedAt: true },
  });

  if (!tournament || tournament.deletedAt) {
    throw new LeaderboardServiceError("Tournament not found", 404, "NOT_FOUND");
  }

  return tournament;
}

/**
 * Builds a fast team lookup map for the tournament.
 * Guarantees explicit deletedAt: null on all teams.
 */
async function getTournamentTeamMap(tournamentId: string) {
  const teams = await db.tournamentTeam.findMany({
    where: {
      tournamentId,
      deletedAt: null,
    },
    select: {
      id: true,
      name: true,
      shortName: true,
      themeColor: true,
    },
  });

  const teamMap = new Map<string, { id: string; name: string; shortName: string; themeColor: string | null }>();
  for (const team of teams) {
    teamMap.set(team.id, team);
  }
  return teamMap;
}

/**
 * Builds player team assignment map from active squad members.
 * Guarantees explicit deletedAt: null on team.
 */
async function getPlayerTeamMap(tournamentId: string, teamMap: Map<string, { id: string; name: string; shortName: string; themeColor: string | null }>) {
  const squadMembers = await db.squadMember.findMany({
    where: {
      tournamentId,
      isActive: true,
      team: {
        deletedAt: null,
      },
    },
    select: {
      playerId: true,
      teamId: true,
    },
  });

  const playerTeamMap = new Map<string, { id: string; name: string; shortName: string; themeColor: string | null }>();
  for (const sm of squadMembers) {
    const team = teamMap.get(sm.teamId);
    if (team) {
      playerTeamMap.set(sm.playerId, team);
    }
  }
  return playerTeamMap;
}

/**
 * 1. Top Runs Leaderboard (সর্বোচ্চ রান)
 * Explicitly filters:
 * - stats.deletedAt: null
 * - match: { tournamentId, status: "COMPLETED", deletedAt: null }
 * - player: { deletedAt: null }
 */
export async function getTopRunScorers(
  tournamentId: string,
  limit: number = 10
): Promise<RunScorerEntry[]> {
  await validateTournament(tournamentId);

  const stats = await db.playerMatchStats.findMany({
    where: {
      deletedAt: null,
      match: {
        tournamentId,
        status: MatchStatus.COMPLETED,
        deletedAt: null,
      },
      player: {
        deletedAt: null,
      },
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
          deletedAt: true,
        },
      },
      match: {
        select: {
          id: true,
          matchNo: true,
          status: true,
          deletedAt: true,
        },
      },
    },
  });

  const teamMap = await getTournamentTeamMap(tournamentId);
  const playerTeamMap = await getPlayerTeamMap(tournamentId, teamMap);

  const safeLimit = Math.min(Math.max(limit, 1), 50);

  // Group by player
  const playerStatsMap = new Map<
    string,
    {
      player: (typeof stats)[0]["player"];
      teamId: string;
      runs: number;
      ballsFaced: number;
      fours: number;
      sixes: number;
      innings: number;
      highScore: number;
      isNotOutHighScore: boolean;
      hasPartialStats: boolean;
    }
  >();

  for (const row of stats) {
    if (row.player.deletedAt) continue;

    let pData = playerStatsMap.get(row.playerId);
    if (!pData) {
      pData = {
        player: row.player,
        teamId: row.teamId,
        runs: 0,
        ballsFaced: 0,
        fours: 0,
        sixes: 0,
        innings: 0,
        highScore: 0,
        isNotOutHighScore: false,
        hasPartialStats: false,
      };
      playerStatsMap.set(row.playerId, pData);
    }

    pData.runs += row.runs;
    pData.ballsFaced += row.ballsFaced;
    pData.fours += row.fours;
    pData.sixes += row.sixes;

    if (row.isPartial) {
      pData.hasPartialStats = true;
    }

    // Count innings if player batted
    if (row.ballsFaced > 0 || row.runs > 0 || row.isOut) {
      pData.innings += 1;
    }

    // High score calculation
    if (row.runs > pData.highScore) {
      pData.highScore = row.runs;
      pData.isNotOutHighScore = !row.isOut;
    } else if (row.runs === pData.highScore && !row.isOut) {
      pData.isNotOutHighScore = true;
    }
  }

  // Filter to only players who scored runs (> 0)
  const candidates = Array.from(playerStatsMap.values()).filter(
    (item) => item.runs > 0
  );

  // Sort with tiebreakers
  candidates.sort((a, b) => {
    // 1. Most runs
    if (b.runs !== a.runs) return b.runs - a.runs;

    // 2. Higher strike rate (safe against division by zero and unrecorded balls in partial entries)
    if (a.ballsFaced > 0 && b.ballsFaced > 0) {
      const srA = (a.runs / a.ballsFaced) * 100;
      const srB = (b.runs / b.ballsFaced) * 100;
      if (Math.abs(srB - srA) > 0.001) return srB - srA;
    } else if (a.ballsFaced > 0 && b.ballsFaced === 0) {
      return -1;
    } else if (a.ballsFaced === 0 && b.ballsFaced > 0) {
      return 1;
    }

    // 3. More sixes
    if (b.sixes !== a.sixes) return b.sixes - a.sixes;

    // 4. More fours
    if (b.fours !== a.fours) return b.fours - a.fours;

    // 5. Fewer innings
    if (a.innings !== b.innings) return a.innings - b.innings;

    // 6. Name ASC
    return a.player.name.localeCompare(b.player.name, "bn");
  });

  const sliced = candidates.slice(0, safeLimit);

  return sliced.map((item, index) => {
    const rank = index + 1;
    const strikeRate =
      item.ballsFaced > 0
        ? Math.round(((item.runs / item.ballsFaced) * 100) * 100) / 100
        : 0;

    const assignedTeam = playerTeamMap.get(item.player.id) || teamMap.get(item.teamId);

    const highScoreStr = item.isNotOutHighScore
      ? `${item.highScore}*`
      : `${item.highScore}`;

    return {
      rank,
      formattedRank: toBengaliDigits(rank),
      playerId: item.player.id,
      playerName: item.player.name,
      khelaghorId: item.player.khelaghorId,
      photoUrl:
        item.player.isMinor || item.player.hidePhotoPublicly || !item.player.isPublic
          ? null
          : item.player.photoUrl,
      isMinor: item.player.isMinor,
      hidePhotoPublicly: item.player.hidePhotoPublicly,
      teamId: assignedTeam?.id ?? item.teamId,
      teamName: assignedTeam?.name ?? "অজ্ঞাত দল",
      teamShortName: assignedTeam?.shortName ?? "দল",
      teamColor: assignedTeam?.themeColor ?? null,
      hasPartialStats: item.hasPartialStats,
      runs: item.runs,
      formattedRuns: toBengaliDigits(item.runs),
      innings: item.innings,
      formattedInnings: toBengaliDigits(item.innings),
      ballsFaced: item.ballsFaced,
      formattedBallsFaced: toBengaliDigits(item.ballsFaced),
      strikeRate,
      formattedStrikeRate: toBengaliDigits(strikeRate.toFixed(2)),
      fours: item.fours,
      formattedFours: toBengaliDigits(item.fours),
      sixes: item.sixes,
      formattedSixes: toBengaliDigits(item.sixes),
      highScore: item.highScore,
      formattedHighScore: toBengaliDigits(highScoreStr),
      isNotOutHighScore: item.isNotOutHighScore,
    };
  });
}

/**
 * 2. Top Wickets Leaderboard (সর্বোচ্চ উইকেট)
 * Explicitly filters:
 * - stats.deletedAt: null
 * - match: { tournamentId, status: "COMPLETED", deletedAt: null }
 * - player: { deletedAt: null }
 */
export async function getTopWicketTakers(
  tournamentId: string,
  limit: number = 10
): Promise<WicketTakerEntry[]> {
  await validateTournament(tournamentId);

  const stats = await db.playerMatchStats.findMany({
    where: {
      deletedAt: null,
      match: {
        tournamentId,
        status: MatchStatus.COMPLETED,
        deletedAt: null,
      },
      player: {
        deletedAt: null,
      },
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
          deletedAt: true,
        },
      },
      match: {
        select: {
          id: true,
          matchNo: true,
          status: true,
          deletedAt: true,
        },
      },
    },
  });

  const teamMap = await getTournamentTeamMap(tournamentId);
  const playerTeamMap = await getPlayerTeamMap(tournamentId, teamMap);

  const safeLimit = Math.min(Math.max(limit, 1), 50);

  const playerStatsMap = new Map<
    string,
    {
      player: (typeof stats)[0]["player"];
      teamId: string;
      wickets: number;
      ballsBowled: number;
      runsConceded: number;
      maidens: number;
      innings: number;
      bestWickets: number;
      bestRuns: number;
      hasPartialStats: boolean;
    }
  >();

  for (const row of stats) {
    if (row.player.deletedAt) continue;

    let pData = playerStatsMap.get(row.playerId);
    if (!pData) {
      pData = {
        player: row.player,
        teamId: row.teamId,
        wickets: 0,
        ballsBowled: 0,
        runsConceded: 0,
        maidens: 0,
        innings: 0,
        bestWickets: 0,
        bestRuns: Infinity,
        hasPartialStats: false,
      };
      playerStatsMap.set(row.playerId, pData);
    }

    pData.wickets += row.wickets;
    pData.ballsBowled += row.ballsBowled;
    pData.runsConceded += row.runsConceded;
    pData.maidens += row.maidens;

    if (row.isPartial) {
      pData.hasPartialStats = true;
    }

    if (row.ballsBowled > 0) {
      pData.innings += 1;

      // Best bowling in an innings
      if (
        row.wickets > pData.bestWickets ||
        (row.wickets === pData.bestWickets && row.runsConceded < pData.bestRuns)
      ) {
        pData.bestWickets = row.wickets;
        pData.bestRuns = row.runsConceded;
      }
    }
  }

  // Filter to only players who took wickets (> 0)
  const candidates = Array.from(playerStatsMap.values()).filter(
    (item) => item.wickets > 0
  );

  // Sort with tiebreakers
  candidates.sort((a, b) => {
    // 1. Most wickets
    if (b.wickets !== a.wickets) return b.wickets - a.wickets;

    // 2. Lower economy rate (safe against ballsBowled = 0 in partial entries)
    if (a.ballsBowled > 0 && b.ballsBowled > 0) {
      const econA = a.runsConceded / (a.ballsBowled / 6);
      const econB = b.runsConceded / (b.ballsBowled / 6);
      if (Math.abs(econA - econB) > 0.001) return econA - econB;
    } else if (a.ballsBowled > 0 && b.ballsBowled === 0) {
      return -1;
    } else if (a.ballsBowled === 0 && b.ballsBowled > 0) {
      return 1;
    }

    // 3. Lower bowling average
    const avgA = a.wickets > 0 ? a.runsConceded / a.wickets : 0;
    const avgB = b.wickets > 0 ? b.runsConceded / b.wickets : 0;
    if (Math.abs(avgA - avgB) > 0.001) return avgA - avgB;

    // 4. Fewer runs conceded
    if (a.runsConceded !== b.runsConceded) return a.runsConceded - b.runsConceded;

    // 5. Fewer innings
    if (a.innings !== b.innings) return a.innings - b.innings;

    // 6. Name ASC
    return a.player.name.localeCompare(b.player.name, "bn");
  });

  const sliced = candidates.slice(0, safeLimit);

  return sliced.map((item, index) => {
    const rank = index + 1;
    const economy =
      item.ballsBowled > 0
        ? Math.round((item.runsConceded / (item.ballsBowled / 6)) * 100) / 100
        : 0;
    const average =
      item.wickets > 0
        ? Math.round((item.runsConceded / item.wickets) * 100) / 100
        : 0;

    const oversStr = `${Math.floor(item.ballsBowled / 6)}.${item.ballsBowled % 6}`;
    const bestBowlingStr =
      item.bestWickets > 0 && item.bestRuns !== Infinity
        ? `${item.bestWickets}/${item.bestRuns}`
        : "-";

    const assignedTeam = playerTeamMap.get(item.player.id) || teamMap.get(item.teamId);

    return {
      rank,
      formattedRank: toBengaliDigits(rank),
      playerId: item.player.id,
      playerName: item.player.name,
      khelaghorId: item.player.khelaghorId,
      photoUrl:
        item.player.isMinor || item.player.hidePhotoPublicly || !item.player.isPublic
          ? null
          : item.player.photoUrl,
      isMinor: item.player.isMinor,
      hidePhotoPublicly: item.player.hidePhotoPublicly,
      teamId: assignedTeam?.id ?? item.teamId,
      teamName: assignedTeam?.name ?? "অজ্ঞাত দল",
      teamShortName: assignedTeam?.shortName ?? "দল",
      teamColor: assignedTeam?.themeColor ?? null,
      hasPartialStats: item.hasPartialStats,
      wickets: item.wickets,
      formattedWickets: toBengaliDigits(item.wickets),
      innings: item.innings,
      formattedInnings: toBengaliDigits(item.innings),
      ballsBowled: item.ballsBowled,
      formattedBallsBowled: toBengaliDigits(item.ballsBowled),
      overs: oversStr,
      formattedOvers: toBengaliDigits(oversStr),
      runsConceded: item.runsConceded,
      formattedRunsConceded: toBengaliDigits(item.runsConceded),
      maidens: item.maidens,
      formattedMaidens: toBengaliDigits(item.maidens),
      economy,
      formattedEconomy: toBengaliDigits(economy.toFixed(2)),
      average,
      formattedAverage: toBengaliDigits(average.toFixed(2)),
      bestBowling: bestBowlingStr,
      formattedBestBowling: toBengaliDigits(bestBowlingStr),
      bestBowlingWickets: item.bestWickets,
      bestBowlingRuns: item.bestRuns === Infinity ? 0 : item.bestRuns,
    };
  });
}

/**
 * 3. Most Sixes Leaderboard (সর্বোচ্চ ছক্কা)
 * Explicitly filters:
 * - stats.deletedAt: null
 * - match: { tournamentId, status: "COMPLETED", deletedAt: null }
 * - player: { deletedAt: null }
 */
export async function getMostSixesHitters(
  tournamentId: string,
  limit: number = 10
): Promise<SixesEntry[]> {
  await validateTournament(tournamentId);

  const stats = await db.playerMatchStats.findMany({
    where: {
      deletedAt: null,
      match: {
        tournamentId,
        status: MatchStatus.COMPLETED,
        deletedAt: null,
      },
      player: {
        deletedAt: null,
      },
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
          deletedAt: true,
        },
      },
      match: {
        select: {
          id: true,
          matchNo: true,
          status: true,
          deletedAt: true,
        },
      },
    },
  });

  const teamMap = await getTournamentTeamMap(tournamentId);
  const playerTeamMap = await getPlayerTeamMap(tournamentId, teamMap);

  const safeLimit = Math.min(Math.max(limit, 1), 50);

  const playerStatsMap = new Map<
    string,
    {
      player: (typeof stats)[0]["player"];
      teamId: string;
      sixes: number;
      runs: number;
      fours: number;
      innings: number;
      hasPartialStats: boolean;
    }
  >();

  for (const row of stats) {
    if (row.player.deletedAt) continue;

    let pData = playerStatsMap.get(row.playerId);
    if (!pData) {
      pData = {
        player: row.player,
        teamId: row.teamId,
        sixes: 0,
        runs: 0,
        fours: 0,
        innings: 0,
        hasPartialStats: false,
      };
      playerStatsMap.set(row.playerId, pData);
    }

    pData.sixes += row.sixes;
    pData.runs += row.runs;
    pData.fours += row.fours;
    if (row.isPartial) {
      pData.hasPartialStats = true;
    }
    if (row.ballsFaced > 0 || row.runs > 0 || row.isOut) {
      pData.innings += 1;
    }
  }

  // Filter to players who hit sixes (> 0)
  const candidates = Array.from(playerStatsMap.values()).filter(
    (item) => item.sixes > 0
  );

  // Sort with tiebreakers
  candidates.sort((a, b) => {
    // 1. Most sixes
    if (b.sixes !== a.sixes) return b.sixes - a.sixes;

    // 2. More runs
    if (b.runs !== a.runs) return b.runs - a.runs;

    // 3. More fours
    if (b.fours !== a.fours) return b.fours - a.fours;

    // 4. Fewer innings
    if (a.innings !== b.innings) return a.innings - b.innings;

    // 5. Name ASC
    return a.player.name.localeCompare(b.player.name, "bn");
  });

  const sliced = candidates.slice(0, safeLimit);

  return sliced.map((item, index) => {
    const rank = index + 1;
    const assignedTeam = playerTeamMap.get(item.player.id) || teamMap.get(item.teamId);

    return {
      rank,
      formattedRank: toBengaliDigits(rank),
      playerId: item.player.id,
      playerName: item.player.name,
      khelaghorId: item.player.khelaghorId,
      photoUrl:
        item.player.isMinor || item.player.hidePhotoPublicly || !item.player.isPublic
          ? null
          : item.player.photoUrl,
      isMinor: item.player.isMinor,
      hidePhotoPublicly: item.player.hidePhotoPublicly,
      teamId: assignedTeam?.id ?? item.teamId,
      teamName: assignedTeam?.name ?? "অজ্ঞাত দল",
      teamShortName: assignedTeam?.shortName ?? "দল",
      teamColor: assignedTeam?.themeColor ?? null,
      hasPartialStats: item.hasPartialStats,
      sixes: item.sixes,
      formattedSixes: toBengaliDigits(item.sixes),
      runs: item.runs,
      formattedRuns: toBengaliDigits(item.runs),
      fours: item.fours,
      formattedFours: toBengaliDigits(item.fours),
      innings: item.innings,
      formattedInnings: toBengaliDigits(item.innings),
    };
  });
}

/**
 * 4. Most Man of the Match Leaderboard (সর্বোচ্চ ম্যান অব দ্য ম্যাচ)
 * Explicitly filters:
 * - match.tournamentId
 * - match.status: "COMPLETED"
 * - match.deletedAt: null
 * - match.momPlayerId: { not: null }
 * - momPlayer.deletedAt: null
 */
export async function getMostManOfTheMatches(
  tournamentId: string,
  limit: number = 10
): Promise<MomEntry[]> {
  await validateTournament(tournamentId);

  // 1. Fetch all completed, non-deleted matches with a Man of the Match
  const matches = await db.match.findMany({
    where: {
      tournamentId,
      status: MatchStatus.COMPLETED,
      deletedAt: null,
      momPlayerId: { not: null },
      momPlayer: {
        deletedAt: null,
      },
    },
    select: {
      id: true,
      matchNo: true,
      momPlayerId: true,
      momPlayer: {
        select: {
          id: true,
          name: true,
          khelaghorId: true,
          photoUrl: true,
          isMinor: true,
          hidePhotoPublicly: true,
          isPublic: true,
          deletedAt: true,
        },
      },
    },
  });

  const teamMap = await getTournamentTeamMap(tournamentId);
  const playerTeamMap = await getPlayerTeamMap(tournamentId, teamMap);

  const safeLimit = Math.min(Math.max(limit, 1), 50);

  // 2. Fetch player match stats to count matches played and total impact points
  const stats = await db.playerMatchStats.findMany({
    where: {
      deletedAt: null,
      match: {
        tournamentId,
        status: MatchStatus.COMPLETED,
        deletedAt: null,
      },
      player: {
        deletedAt: null,
      },
    },
    select: {
      playerId: true,
      teamId: true,
      impactPoints: true,
      isPartial: true,
    },
  });

  const playerStatsSummary = new Map<
    string,
    { matchesPlayed: number; totalImpactPoints: number; teamId?: string; hasPartialStats: boolean }
  >();

  for (const s of stats) {
    let summary = playerStatsSummary.get(s.playerId);
    if (!summary) {
      summary = { matchesPlayed: 0, totalImpactPoints: 0, teamId: s.teamId, hasPartialStats: false };
      playerStatsSummary.set(s.playerId, summary);
    }
    summary.matchesPlayed += 1;
    summary.totalImpactPoints += s.impactPoints;
    if (s.isPartial) {
      summary.hasPartialStats = true;
    }
  }

  // 3. Count MoM awards per player
  const momMap = new Map<
    string,
    {
      player: NonNullable<(typeof matches)[0]["momPlayer"]>;
      momCount: number;
    }
  >();

  for (const m of matches) {
    if (!m.momPlayer || m.momPlayer.deletedAt) continue;

    let pData = momMap.get(m.momPlayer.id);
    if (!pData) {
      pData = {
        player: m.momPlayer,
        momCount: 0,
      };
      momMap.set(m.momPlayer.id, pData);
    }
    pData.momCount += 1;
  }

  const candidates = Array.from(momMap.values()).map((item) => {
    const summary = playerStatsSummary.get(item.player.id);
    return {
      player: item.player,
      momCount: item.momCount,
      matchesPlayed: summary?.matchesPlayed ?? item.momCount,
      totalImpactPoints: summary ? Math.round(summary.totalImpactPoints * 10) / 10 : 0,
      teamId: summary?.teamId,
      hasPartialStats: summary?.hasPartialStats ?? false,
    };
  });

  // Sort with tiebreakers
  candidates.sort((a, b) => {
    // 1. Most MoM awards
    if (b.momCount !== a.momCount) return b.momCount - a.momCount;

    // 2. Higher impact points
    if (Math.abs(b.totalImpactPoints - a.totalImpactPoints) > 0.01) {
      return b.totalImpactPoints - a.totalImpactPoints;
    }

    // 3. Fewer matches played
    if (a.matchesPlayed !== b.matchesPlayed) {
      return a.matchesPlayed - b.matchesPlayed;
    }

    // 4. Name ASC
    return a.player.name.localeCompare(b.player.name, "bn");
  });

  const sliced = candidates.slice(0, safeLimit);

  return sliced.map((item, index) => {
    const rank = index + 1;
    const assignedTeam =
      playerTeamMap.get(item.player.id) ||
      (item.teamId ? teamMap.get(item.teamId) : undefined);

    return {
      rank,
      formattedRank: toBengaliDigits(rank),
      playerId: item.player.id,
      playerName: item.player.name,
      khelaghorId: item.player.khelaghorId,
      photoUrl:
        item.player.isMinor || item.player.hidePhotoPublicly || !item.player.isPublic
          ? null
          : item.player.photoUrl,
      isMinor: item.player.isMinor,
      hidePhotoPublicly: item.player.hidePhotoPublicly,
      teamId: assignedTeam?.id ?? item.teamId ?? "",
      teamName: assignedTeam?.name ?? "অজ্ঞাত দল",
      teamShortName: assignedTeam?.shortName ?? "দল",
      teamColor: assignedTeam?.themeColor ?? null,
      hasPartialStats: item.hasPartialStats,
      momCount: item.momCount,
      formattedMomCount: toBengaliDigits(item.momCount),
      matchesPlayed: item.matchesPlayed,
      formattedMatchesPlayed: toBengaliDigits(item.matchesPlayed),
      totalImpactPoints: item.totalImpactPoints,
      formattedTotalImpactPoints: toBengaliDigits(item.totalImpactPoints.toFixed(1)),
    };
  });
}

/**
 * Main aggregator: Fetches all 4 tournament leaderboards in a single call.
 */
export async function getTournamentLeaderboards(
  tournamentId: string,
  options?: { limit?: number }
): Promise<TournamentLeaderboards> {
  const tournament = await validateTournament(tournamentId);
  const rawLimit = options?.limit ?? 10;
  const limit = Math.min(Math.max(rawLimit, 1), 50);

  const [topRuns, topWickets, mostSixes, mostMom] = await Promise.all([
    getTopRunScorers(tournamentId, limit),
    getTopWicketTakers(tournamentId, limit),
    getMostSixesHitters(tournamentId, limit),
    getMostManOfTheMatches(tournamentId, limit),
  ]);

  return {
    tournamentId: tournament.id,
    tournamentName: tournament.name,
    topRuns,
    topWickets,
    mostSixes,
    mostMom,
  };
}

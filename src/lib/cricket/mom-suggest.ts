import { toBengaliDigits } from "@/lib/format/bangla";

export interface PlayerPerformanceInput {
  playerId: string;
  playerName: string;
  teamId: string;
  teamName?: string;
  runs?: number;
  ballsFaced?: number;
  fours?: number;
  sixes?: number;
  isOut?: boolean;
  dismissalText?: string | null;
  wickets?: number;
  ballsBowled?: number;
  oversBowled?: number;
  runsConceded?: number;
  maidens?: number;
  catches?: number;
  runOuts?: number;
  stumpings?: number;
}

export interface MoMSuggestion {
  playerId: string;
  playerName: string;
  teamId: string;
  teamName?: string;
  impactPoints: number;
  summaryBangla: string;
}

/**
 * Calculates a player's impact points for Man of the Match evaluation.
 * Formula (from docs/03-SCORING-RULES.md):
 * impactPoints = (runs * 1) + (fours * 1) + (sixes * 2) + (wickets * 20) + ((catches + runOuts + stumpings) * 10) + (winningTeamBonus ? 5 : 0)
 */
export function calculateImpactPoints(
  stat: Partial<PlayerPerformanceInput>,
  isWinningTeam: boolean
): number {
  const runs = Math.max(0, stat.runs ?? 0);
  const fours = Math.max(0, stat.fours ?? 0);
  const sixes = Math.max(0, stat.sixes ?? 0);
  const wickets = Math.max(0, stat.wickets ?? 0);
  const catches = Math.max(0, stat.catches ?? 0);
  const runOuts = Math.max(0, stat.runOuts ?? 0);
  const stumpings = Math.max(0, stat.stumpings ?? 0);

  const winningTeamBonus = isWinningTeam ? 5 : 0;

  return (
    runs * 1 +
    fours * 1 +
    sixes * 2 +
    wickets * 20 +
    (catches + runOuts + stumpings) * 10 +
    winningTeamBonus
  );
}

/**
 * Generates a clean human-readable Bengali summary string of player's match performance.
 * e.g., "৪২ রান (৩টি চার, ২টি ছক্কা) ও ২ উইকেট" or "৩ উইকেট (১২ রান)"
 */
export function formatPerformanceSummary(stat: Partial<PlayerPerformanceInput>): string {
  const parts: string[] = [];

  const runs = stat.runs ?? 0;
  const ballsFaced = stat.ballsFaced ?? 0;
  const fours = stat.fours ?? 0;
  const sixes = stat.sixes ?? 0;
  const wickets = stat.wickets ?? 0;
  const runsConceded = stat.runsConceded ?? 0;
  const catches = stat.catches ?? 0;
  const runOuts = stat.runOuts ?? 0;
  const stumpings = stat.stumpings ?? 0;

  // Batting part
  if (runs > 0 || ballsFaced > 0) {
    let batStr = `${toBengaliDigits(runs)} রান`;
    if (ballsFaced > 0) {
      batStr += ` (${toBengaliDigits(ballsFaced)} বল)`;
    }
    const boundaryParts: string[] = [];
    if (fours > 0) boundaryParts.push(`${toBengaliDigits(fours)}টি চার`);
    if (sixes > 0) boundaryParts.push(`${toBengaliDigits(sixes)}টি ছক্কা`);
    if (boundaryParts.length > 0) {
      batStr += ` [${boundaryParts.join(", ")}]`;
    }
    parts.push(batStr);
  }

  // Bowling part
  if (wickets > 0 || runsConceded > 0 || (stat.ballsBowled && stat.ballsBowled > 0)) {
    let bowlStr = `${toBengaliDigits(wickets)} উইকেট`;
    if (runsConceded > 0) {
      bowlStr += ` (${toBengaliDigits(runsConceded)} রান)`;
    }
    parts.push(bowlStr);
  }

  // Fielding part
  const fieldingDismissals = catches + runOuts + stumpings;
  if (fieldingDismissals > 0) {
    parts.push(`${toBengaliDigits(fieldingDismissals)}টি ক্যাচ/আউট`);
  }

  if (parts.length === 0) {
    return "কোনো রান বা উইকেট নেই";
  }

  return parts.join(" ও ");
}

/**
 * Auto-suggests the top candidate players for Man of the Match based on impact points.
 * Returns up to `limit` candidates (default 3) sorted descending by impact points.
 */
export function autoSuggestMoM(
  players: PlayerPerformanceInput[],
  winnerTeamId: string | null | undefined,
  limit: number = 3
): MoMSuggestion[] {
  const suggestions: MoMSuggestion[] = players.map((player) => {
    const isWinner = Boolean(winnerTeamId && player.teamId === winnerTeamId);
    const points = calculateImpactPoints(player, isWinner);
    const summary = formatPerformanceSummary(player);

    return {
      playerId: player.playerId,
      playerName: player.playerName,
      teamId: player.teamId,
      teamName: player.teamName,
      impactPoints: points,
      summaryBangla: summary,
    };
  });

  // Sort descending by impact points; tie-break by wickets, then runs
  suggestions.sort((a, b) => {
    if (b.impactPoints !== a.impactPoints) {
      return b.impactPoints - a.impactPoints;
    }
    return 0;
  });

  return suggestions.slice(0, limit);
}

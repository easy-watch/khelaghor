import { toBengaliDigits } from "@/lib/format/bangla";

export interface RawInningsData {
  inningsNo: number;
  battingTeamId: string;
  bowlingTeamId: string;
  runs: number;
  wickets: number;
  legalBalls?: number | null;
  allottedBalls?: number | null;
  overs?: number | string | null;
  isSuperOver?: boolean;
}

export interface RawMatchData {
  id: string;
  matchNo: number;
  status: string;
  resultType?: string | null;
  winnerTeamId?: string | null;
  teamAId?: string | null;
  teamBId?: string | null;
  isBye?: boolean;
  deletedAt?: Date | string | null;
  innings: RawInningsData[];
}

export interface TeamPointsInput {
  id: string;
  name: string;
  shortName: string;
  themeColor?: string | null;
  groupName?: string | null;
  pointsAdjustment?: number;
  manualRank?: number | null;
}

export interface PointsTableRules {
  oversPerInnings: number;
  ballsPerOver: number;
  playersPerTeam: number;
  lastManStands?: boolean;
  pointsWin?: number;
  pointsTie?: number;
  pointsAbandoned?: number;
  pointsLoss?: number;
}

export interface TeamStanding {
  teamId: string;
  teamName: string;
  shortName: string;
  themeColor: string;
  groupName?: string | null;
  played: number;
  won: number;
  lost: number;
  tied: number;
  noResult: number;
  points: number;
  runsFor: number;
  ballsFor: number;
  oversForDecimal: number;
  oversForFormatted: string;
  runsAgainst: number;
  ballsAgainst: number;
  oversAgainstDecimal: number;
  oversAgainstFormatted: string;
  runRateFor: number;
  runRateAgainst: number;
  nrr: number; // Signed float e.g. +0.750 or -1.250
  formattedNrr: string; // e.g. "+০.৭৫০" or "-১.২৫০"
  rank: number;
  manualRank?: number | null;
  pointsAdjustment?: number;
}

export interface GroupPointsTable {
  groupName: string; // "A", "B", etc., or "ALL"
  formattedGroupName: string; // "গ্রুপ A", "গ্রুপ B"
  standings: TeamStanding[];
}

/**
 * Converts cricket overs format (e.g., 7.3) to total legal deliveries.
 * "7.3" means 7 completed overs and 3 balls.
 */
export function oversToBalls(
  overs: number | string | undefined | null,
  ballsPerOver: number = 6
): number {
  if (overs === undefined || overs === null) return 0;
  if (typeof overs === "string") {
    const trimmed = overs.trim();
    if (!trimmed) return 0;
    const parts = trimmed.split(".");
    const completeOvers = parseInt(parts[0], 10) || 0;
    const additionalBalls = parts.length > 1 ? parseInt(parts[1], 10) || 0 : 0;
    return completeOvers * ballsPerOver + additionalBalls;
  }
  const completeOvers = Math.floor(overs);
  const fraction = Math.round((overs - completeOvers) * 10);
  return completeOvers * ballsPerOver + fraction;
}

/**
 * Converts total balls into decimal overs for run-rate arithmetic.
 * e.g. 45 balls with 6 balls/over = 45 / 6 = 7.5 decimal overs.
 */
export function ballsToDecimalOvers(
  balls: number,
  ballsPerOver: number = 6
): number {
  if (!balls || balls <= 0) return 0;
  return balls / ballsPerOver;
}

/**
 * Converts cricket overs notation (e.g. 7.3) directly to decimal overs.
 * e.g. 7.3 with 6 balls/over = 7 + 3/6 = 7.5 decimal overs.
 */
export function oversNotationToDecimal(
  overs: number | string,
  ballsPerOver: number = 6
): number {
  const balls = oversToBalls(overs, ballsPerOver);
  return ballsToDecimalOvers(balls, ballsPerOver);
}

/**
 * Converts total balls to standard cricket overs format string (e.g. 45 balls -> "7.3").
 */
export function ballsToOvers(
  balls: number | undefined | null,
  ballsPerOver: number = 6
): string {
  if (!balls || balls <= 0) return "0.0";
  const completeOvers = Math.floor(balls / ballsPerOver);
  const remainingBalls = balls % ballsPerOver;
  return `${completeOvers}.${remainingBalls}`;
}

/**
 * Formats signed NRR float into Bengali digits string e.g. "+০.৭৫০" or "-১.২৫০".
 */
export function formatBanglaNrr(nrr: number): string {
  const absValue = Math.abs(nrr).toFixed(3);
  const banglaDigits = toBengaliDigits(absValue);
  if (nrr > 0.0001) {
    return `+${banglaDigits}`;
  }
  if (nrr < -0.0001) {
    return `-${banglaDigits}`;
  }
  return banglaDigits;
}

/**
 * Pure ICC Net Run Rate (NRR) and Points Table Calculator.
 *
 * INVARIANTS ENFORCED:
 * 1. Decimal conversion: Fractional overs follow ballsPerOver (7.3 = 7.5 when ballsPerOver=6).
 * 2. Official ICC All-Out Rule:
 *    When a batting side loses all wickets (wickets >= maxWickets), their overs faced
 *    are counted as the full match quota (allottedBalls/ballsPerOver or oversPerInnings),
 *    NOT actual overs batted.
 * 3. Shortened Match:
 *    Uses `innings.allottedBalls` if reduced due to night/rain constraints.
 * 4. Exclusions:
 *    Excludes Super Overs (isSuperOver === true), Walkovers, Abandoned, Byes, and soft-deleted matches.
 * 5. Standings Sort:
 *    manualRank -> Points -> Wins -> NRR -> Team Name.
 */
export function calculatePointsTable({
  teams,
  matches,
  rules,
}: {
  teams: TeamPointsInput[];
  matches: RawMatchData[];
  rules: PointsTableRules;
}): GroupPointsTable[] {
  const ballsPerOver = rules.ballsPerOver || 6;
  const oversPerInnings = rules.oversPerInnings || 8;
  const defaultQuotaBalls = oversPerInnings * ballsPerOver;
  const maxWickets = rules.lastManStands
    ? rules.playersPerTeam
    : Math.max(1, rules.playersPerTeam - 1);

  const pointsWin = rules.pointsWin ?? 2;
  const pointsTie = rules.pointsTie ?? 1;
  const pointsAbandoned = rules.pointsAbandoned ?? 1;
  const pointsLoss = rules.pointsLoss ?? 0;

  // Initialize team stats accumulators
  const teamStatsMap = new Map<
    string,
    {
      team: TeamPointsInput;
      played: number;
      won: number;
      lost: number;
      tied: number;
      noResult: number;
      runsFor: number;
      ballsFor: number;
      runsAgainst: number;
      ballsAgainst: number;
    }
  >();

  for (const team of teams) {
    teamStatsMap.set(team.id, {
      team,
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      noResult: 0,
      runsFor: 0,
      ballsFor: 0,
      runsAgainst: 0,
      ballsAgainst: 0,
    });
  }

  // Filter valid completed matches (Strict soft-delete check)
  const validMatches = matches.filter(
    (m) =>
      !m.deletedAt &&
      !m.isBye &&
      m.teamAId &&
      m.teamBId &&
      teamStatsMap.has(m.teamAId) &&
      teamStatsMap.has(m.teamBId)
  );

  for (const match of validMatches) {
    const teamAId = match.teamAId!;
    const teamBId = match.teamBId!;
    const statsA = teamStatsMap.get(teamAId);
    const statsB = teamStatsMap.get(teamBId);

    if (!statsA || !statsB) continue;

    // Handle ABANDONED matches (Points split, excluded from NRR)
    if (
      match.status === "ABANDONED" ||
      match.resultType === "ABANDONED"
    ) {
      statsA.played += 1;
      statsB.played += 1;
      statsA.noResult += 1;
      statsB.noResult += 1;
      continue;
    }

    // Only process COMPLETED or WALKOVER matches
    if (match.status !== "COMPLETED" && match.status !== "WALKOVER") {
      continue;
    }

    // Handle WALKOVER matches (Win/loss points awarded, excluded from NRR)
    if (
      match.status === "WALKOVER" ||
      match.resultType === "WALKOVER"
    ) {
      statsA.played += 1;
      statsB.played += 1;
      if (match.winnerTeamId === teamAId) {
        statsA.won += 1;
        statsB.lost += 1;
      } else if (match.winnerTeamId === teamBId) {
        statsB.won += 1;
        statsA.lost += 1;
      }
      continue;
    }

    // Standard COMPLETED match
    statsA.played += 1;
    statsB.played += 1;

    // Outcome assignment
    if (match.resultType === "TIE") {
      statsA.tied += 1;
      statsB.tied += 1;
    } else if (match.winnerTeamId === teamAId) {
      statsA.won += 1;
      statsB.lost += 1;
    } else if (match.winnerTeamId === teamBId) {
      statsB.won += 1;
      statsA.lost += 1;
    } else {
      // Tie fallback
      statsA.tied += 1;
      statsB.tied += 1;
    }

    // NRR Accumulation (Excluding Super Overs)
    const regularInnings = (match.innings || []).filter(
      (inn) => !inn.isSuperOver && (inn.inningsNo === 1 || inn.inningsNo === 2)
    );

    for (const inn of regularInnings) {
      const battingStats = teamStatsMap.get(inn.battingTeamId);
      const bowlingStats = teamStatsMap.get(inn.bowlingTeamId);

      if (!battingStats || !bowlingStats) continue;

      // Determine match-specific quota for this innings (handles shortened matches)
      const inningsQuotaBalls = inn.allottedBalls != null && inn.allottedBalls > 0
        ? inn.allottedBalls
        : defaultQuotaBalls;

      // Actual legal balls delivered
      const actualLegalBalls = inn.legalBalls != null && inn.legalBalls > 0
        ? inn.legalBalls
        : oversToBalls(inn.overs, ballsPerOver);

      // ICC All-Out Rule:
      // If team is all-out, overs faced count as the full allotted innings quota
      const isAllOut = inn.wickets >= maxWickets;
      const ballsCounted = isAllOut ? inningsQuotaBalls : actualLegalBalls;

      // Batting team accumulation
      battingStats.runsFor += inn.runs;
      battingStats.ballsFor += ballsCounted;

      // Bowling team accumulation
      bowlingStats.runsAgainst += inn.runs;
      bowlingStats.ballsAgainst += ballsCounted;
    }
  }

  // Compute final Standings per team
  const allStandings: TeamStanding[] = Array.from(teamStatsMap.values()).map(
    ({
      team,
      played,
      won,
      lost,
      tied,
      noResult,
      runsFor,
      ballsFor,
      runsAgainst,
      ballsAgainst,
    }) => {
      const oversForDecimal = ballsToDecimalOvers(ballsFor, ballsPerOver);
      const oversAgainstDecimal = ballsToDecimalOvers(ballsAgainst, ballsPerOver);

      const runRateFor = oversForDecimal > 0 ? runsFor / oversForDecimal : 0;
      const runRateAgainst =
        oversAgainstDecimal > 0 ? runsAgainst / oversAgainstDecimal : 0;

      const nrr = Number((runRateFor - runRateAgainst).toFixed(4));
      const formattedNrr = formatBanglaNrr(nrr);

      const rawPoints =
        won * pointsWin +
        tied * pointsTie +
        noResult * pointsAbandoned +
        lost * pointsLoss +
        (team.pointsAdjustment || 0);

      return {
        teamId: team.id,
        teamName: team.name,
        shortName: team.shortName,
        themeColor: team.themeColor || "#10b981",
        groupName: team.groupName || null,
        played,
        won,
        lost,
        tied,
        noResult,
        points: rawPoints,
        runsFor,
        ballsFor,
        oversForDecimal: Number(oversForDecimal.toFixed(2)),
        oversForFormatted: ballsToOvers(ballsFor, ballsPerOver),
        runsAgainst,
        ballsAgainst,
        oversAgainstDecimal: Number(oversAgainstDecimal.toFixed(2)),
        oversAgainstFormatted: ballsToOvers(ballsAgainst, ballsPerOver),
        runRateFor: Number(runRateFor.toFixed(3)),
        runRateAgainst: Number(runRateAgainst.toFixed(3)),
        nrr,
        formattedNrr,
        rank: 0, // Assigned after sort
        manualRank: team.manualRank ?? null,
        pointsAdjustment: team.pointsAdjustment ?? 0,
      };
    }
  );

  // Group teams by groupName
  const groupMap = new Map<string, TeamStanding[]>();

  for (const standing of allStandings) {
    const grp = standing.groupName?.trim().toUpperCase() || "ALL";
    if (!groupMap.has(grp)) {
      groupMap.set(grp, []);
    }
    groupMap.get(grp)!.push(standing);
  }

  // Sort and assign ranks within each group
  const result: GroupPointsTable[] = [];
  const sortedGroupKeys = Array.from(groupMap.keys()).sort();

  for (const groupKey of sortedGroupKeys) {
    const list = groupMap.get(groupKey)!;

    // 1. Sort naturally first (Points -> Wins -> NRR -> Team Name)
    list.sort((a, b) => {
      if (b.points !== a.points) {
        return b.points - a.points;
      }
      if (b.won !== a.won) {
        return b.won - a.won;
      }
      if (Math.abs(b.nrr - a.nrr) > 0.0001) {
        return b.nrr - a.nrr;
      }
      return a.teamName.localeCompare(b.teamName);
    });

    // 2. Pin any teams with manualRank into their exact 1-based rank positions
    //    without displacing higher unranked teams.
    const pinned = list
      .filter((t) => t.manualRank != null)
      .sort((a, b) => a.manualRank! - b.manualRank!);
    const unpinned = list.filter((t) => t.manualRank == null);

    const ordered: Array<TeamStanding | null> = new Array(list.length).fill(null);
    for (const team of pinned) {
      let idx = Math.max(0, Math.min(list.length - 1, team.manualRank! - 1));
      while (idx < list.length && ordered[idx] !== null) {
        idx++;
      }
      if (idx >= list.length) {
        idx = Math.max(0, Math.min(list.length - 1, team.manualRank! - 1));
        while (idx >= 0 && ordered[idx] !== null) {
          idx--;
        }
      }
      if (idx >= 0 && idx < list.length) {
        ordered[idx] = team;
      }
    }

    let unpinnedIdx = 0;
    const finalStandings: TeamStanding[] = [];
    for (const slot of ordered) {
      if (slot) {
        finalStandings.push(slot);
        continue;
      }

      let fallback: TeamStanding | undefined = unpinned[unpinnedIdx++];
      if (!fallback) {
        fallback = list.find((candidate) => !finalStandings.includes(candidate));
      }
      if (fallback) finalStandings.push(fallback);
    }

    // Keep a complete, unique table even if future pinning changes violate the
    // expected invariant that remaining slots always match the unpinned count.
    for (const team of list) {
      if (finalStandings.length >= list.length) break;
      if (!finalStandings.includes(team)) finalStandings.push(team);
    }

    finalStandings.forEach((item, index) => {
      item.rank = index + 1;
    });

    const formattedGroupName =
      groupKey === "ALL"
        ? "পয়েন্টস টেবিল"
        : `গ্রুপ ${groupKey}`;

    result.push({
      groupName: groupKey,
      formattedGroupName,
      standings: finalStandings,
    });
  }

  return result;
}

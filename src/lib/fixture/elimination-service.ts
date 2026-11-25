import { db } from "@/lib/db";
import { MatchResultType, MatchStatus, TournamentFormat } from "@prisma/client";

export type EliminationDbClient =
  | typeof db
  | Parameters<Parameters<typeof db.$transaction>[0]>[0];

/**
 * Single authoritative helper that recomputes `isEliminated` (and cleans up stale
 * `luckyLoserRound` values) for all approved teams in a tournament based on current
 * non-deleted match results.
 *
 * - KNOCKOUT: A team is eliminated iff its highest loss round is strictly greater than
 *   or equal to its highest won/active/BYE round AND it does not hold a valid
 *   `luckyLoserRound` strictly higher than that loss round.
 * - GROUP_KNOCKOUT: Applies the same knockout rule for `roundNumber >= 2` while
 *   preserving Round 1 group-stage elimination for teams that did not advance.
 * - LEAGUE: Teams are never eliminated by single-match losses.
 */
export async function recomputeTournamentEliminations(
  tournamentId: string,
  txDb: EliminationDbClient = db
): Promise<void> {
  const tournament = await txDb.tournament.findUnique({
    where: { id: tournamentId },
    select: {
      id: true,
      format: true,
      deletedAt: true,
    },
  });

  if (!tournament || tournament.deletedAt) {
    return;
  }

  if (tournament.format === TournamentFormat.SINGLE_LEAGUE) {
    return;
  }

  const [teams, matches] = await Promise.all([
    txDb.tournamentTeam.findMany({
      where: {
        tournamentId,
        approvalStatus: "APPROVED",
        deletedAt: null,
      },
      select: {
        id: true,
        isEliminated: true,
        luckyLoserRound: true,
      },
    }),
    txDb.match.findMany({
      where: {
        tournamentId,
        deletedAt: null,
      },
      select: {
        roundNumber: true,
        status: true,
        resultType: true,
        isBye: true,
        teamAId: true,
        teamBId: true,
        winnerTeamId: true,
      },
    }),
  ]);

  const minKnockoutRound =
    tournament.format === TournamentFormat.GROUP_KNOCKOUT ? 2 : 1;

  for (const team of teams) {
    let highestLossRound = 0;
    let highestActiveOrWonRound = 0;
    let hasKnockoutMatch = false;
    const wonRounds = new Set<number>();
    const lostRounds = new Set<number>();

    for (const m of matches) {
      if (m.roundNumber < minKnockoutRound) continue;

      const isParticipant = m.teamAId === team.id || m.teamBId === team.id;
      if (!isParticipant) continue;

      hasKnockoutMatch = true;

      const isFinished =
        m.status === MatchStatus.COMPLETED ||
        m.status === MatchStatus.WALKOVER ||
        m.status === MatchStatus.ABANDONED ||
        m.isBye ||
        m.resultType === MatchResultType.BYE ||
        m.resultType === MatchResultType.ABANDONED;

      if (isFinished && m.winnerTeamId) {
        if (m.winnerTeamId === team.id) {
          wonRounds.add(m.roundNumber);
          if (m.roundNumber > highestActiveOrWonRound) {
            highestActiveOrWonRound = m.roundNumber;
          }
        } else {
          lostRounds.add(m.roundNumber);
          if (m.roundNumber > highestLossRound) {
            highestLossRound = m.roundNumber;
          }
        }
      } else if (
        m.status === MatchStatus.SCHEDULED ||
        m.status === MatchStatus.LIVE ||
        (isFinished && !m.winnerTeamId)
      ) {
        if (m.roundNumber > highestActiveOrWonRound) {
          highestActiveOrWonRound = m.roundNumber;
        }
      }
    }

    // For GROUP_KNOCKOUT, teams without any Round 2+ knockout matches keep their
    // group-stage elimination status managed by group-service.ts.
    if (
      tournament.format === TournamentFormat.GROUP_KNOCKOUT &&
      !hasKnockoutMatch
    ) {
      continue;
    }

    // Clear stale luckyLoserRound if the team actually won in (luckyLoserRound - 1)
    // (for instance, after an organizer edited an earlier match result).
    let effectiveLuckyLoserRound = team.luckyLoserRound;
    if (
      effectiveLuckyLoserRound !== null &&
      wonRounds.has(effectiveLuckyLoserRound - 1) &&
      !lostRounds.has(effectiveLuckyLoserRound - 1)
    ) {
      effectiveLuckyLoserRound = null;
    }

    const shouldBeEliminated =
      highestLossRound > 0 &&
      highestActiveOrWonRound <= highestLossRound &&
      (effectiveLuckyLoserRound === null ||
        effectiveLuckyLoserRound <= highestLossRound);

    if (
      shouldBeEliminated !== team.isEliminated ||
      effectiveLuckyLoserRound !== team.luckyLoserRound
    ) {
      await txDb.tournamentTeam.update({
        where: { id: team.id },
        data: {
          isEliminated: shouldBeEliminated,
          luckyLoserRound: effectiveLuckyLoserRound,
        },
      });
    }
  }
}

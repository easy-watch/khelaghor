import { db } from "@/lib/db";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
import {
  MatchStatus,
  MatchResultType,
  ScoringMode,
  Prisma,
} from "@prisma/client";
import {
  GenerateFixturesInput,
  GenerateFixturesSchema,
  UpdateMatchScheduleInput,
  UpdateMatchScheduleSchema,
  RecordWalkoverInput,
  RecordWalkoverSchema,
} from "./fixture-schema";
import {
  recomputeTournamentEliminations,
  type EliminationDbClient,
} from "./elimination-service";

export class FixtureServiceError extends Error {
  readonly status: 400 | 401 | 403 | 404;
  readonly code: string;

  constructor(
    message: string,
    status: 400 | 401 | 403 | 404,
    code: string
  ) {
    super(message);
    this.name = "FixtureServiceError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Returns standard or contextual Bangla name for a tournament round.
 */
export function getDefaultRoundName(
  teamCount: number,
  roundNumber: number
): string {
  if (teamCount === 2) {
    return bn.rounds.final;
  }
  if (teamCount === 3 || teamCount === 4) {
    return bn.rounds.semiFinal;
  }
  if (teamCount > 4 && teamCount <= 8) {
    return bn.rounds.quarterFinal;
  }
  if (roundNumber === 1) {
    return bn.rounds.round1;
  }
  if (roundNumber === 2) {
    return bn.rounds.round2;
  }
  if (roundNumber === 3) {
    return bn.rounds.round3;
  }
  return `${toBengaliDigits(roundNumber)}ম রাউন্ড`;
}

import { createPrng, shuffleArray, generateDrawSeed } from "./draw-prng";
export { createPrng, shuffleArray, generateDrawSeed };

interface TeamRef {
  id: string;
  name: string;
  shortName: string;
  registrationOrder: number | null;
  createdAt: Date;
  isEliminated: boolean;
  luckyLoserRound: number | null;
}

/**
 * Fetches eligible advancing teams for a given round.
 */
export async function getEligibleTeamsForRound(
  tournamentId: string,
  targetRoundNumber: number,
  txDb: EliminationDbClient = db
): Promise<{
  eligibleTeams: TeamRef[];
  eliminatedTeamsFromPriorRound: TeamRef[];
  priorRoundCompleted: boolean;
  unresolvedMatches: Array<{
    id: string;
    matchNo: number;
    status: MatchStatus;
    resultType: MatchResultType | null;
    winnerTeamId: string | null;
    teamAId: string | null;
    teamBId: string | null;
    isBye: boolean;
  }>;
}> {
  if (targetRoundNumber === 1) {
    const teams = await txDb.tournamentTeam.findMany({
      where: {
        tournamentId,
        approvalStatus: "APPROVED",
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        shortName: true,
        registrationOrder: true,
        createdAt: true,
        isEliminated: true,
        luckyLoserRound: true,
      },
      orderBy: [
        { registrationOrder: "asc" },
        { createdAt: "asc" },
      ],
    });

    return {
      eligibleTeams: teams,
      eliminatedTeamsFromPriorRound: [],
      priorRoundCompleted: true,
      unresolvedMatches: [],
    };
  }

  const priorRoundNumber = targetRoundNumber - 1;

  // Fetch matches from prior round (manually ensuring deletedAt: null)
  const priorMatches = await txDb.match.findMany({
    where: {
      tournamentId,
      roundNumber: priorRoundNumber,
      deletedAt: null,
    },
    select: {
      id: true,
      matchNo: true,
      status: true,
      resultType: true,
      winnerTeamId: true,
      teamAId: true,
      teamBId: true,
      isBye: true,
    },
  });

  if (priorMatches.length === 0) {
    // If no matches exist in the entire tournament yet, treat as initial round
    const totalMatchCount = await txDb.match.count({
      where: { tournamentId, deletedAt: null },
    });

    if (totalMatchCount === 0) {
      const teams = await txDb.tournamentTeam.findMany({
        where: {
          tournamentId,
          approvalStatus: "APPROVED",
          deletedAt: null,
        },
        select: {
          id: true,
          name: true,
          shortName: true,
          registrationOrder: true,
          createdAt: true,
          isEliminated: true,
          luckyLoserRound: true,
        },
        orderBy: [
          { registrationOrder: "asc" },
          { createdAt: "asc" },
        ],
      });

      return {
        eligibleTeams: teams,
        eliminatedTeamsFromPriorRound: [],
        priorRoundCompleted: true,
        unresolvedMatches: [],
      };
    }

    return {
      eligibleTeams: [],
      eliminatedTeamsFromPriorRound: [],
      priorRoundCompleted: false,
      unresolvedMatches: [],
    };
  }

  // Knockout matches MUST have a resolved winnerTeamId (or be a Bye).
  // Matches that are SCHEDULED, LIVE, or finished with NO winner (unresolved TIE or ABANDONED)
  // are considered unresolved and block next-round progression.
  const unresolvedMatches = priorMatches.filter(
    (m) =>
      !m.isBye &&
      m.resultType !== MatchResultType.BYE &&
      (!m.winnerTeamId ||
        (m.status !== MatchStatus.COMPLETED &&
          m.status !== MatchStatus.WALKOVER &&
          m.status !== MatchStatus.ABANDONED))
  );

  const priorRoundCompleted =
    priorMatches.length > 0 && unresolvedMatches.length === 0;

  const winnerIds = new Set<string>();
  const loserIds = new Set<string>();

  for (const m of priorMatches) {
    if (m.winnerTeamId) {
      winnerIds.add(m.winnerTeamId);
      if (m.teamAId && m.teamAId !== m.winnerTeamId) {
        loserIds.add(m.teamAId);
      }
      if (m.teamBId && m.teamBId !== m.winnerTeamId) {
        loserIds.add(m.teamBId);
      }
    }
  }

  // Fetch all candidate teams
  const allCandidateTeams = await txDb.tournamentTeam.findMany({
    where: {
      tournamentId,
      approvalStatus: "APPROVED",
      deletedAt: null,
      OR: [
        { id: { in: Array.from(winnerIds) } },
        { luckyLoserRound: targetRoundNumber },
        { id: { in: Array.from(loserIds) } },
      ],
    },
    select: {
      id: true,
      name: true,
      shortName: true,
      registrationOrder: true,
      createdAt: true,
      isEliminated: true,
      luckyLoserRound: true,
    },
    orderBy: [
      { registrationOrder: "asc" },
      { createdAt: "asc" },
    ],
  });

  const eligibleTeams: TeamRef[] = [];
  const eliminatedTeamsFromPriorRound: TeamRef[] = [];

  for (const team of allCandidateTeams) {
    if (
      winnerIds.has(team.id) ||
      team.luckyLoserRound === targetRoundNumber
    ) {
      if (!team.isEliminated || team.luckyLoserRound === targetRoundNumber) {
        eligibleTeams.push(team);
      }
    } else if (loserIds.has(team.id)) {
      eliminatedTeamsFromPriorRound.push(team);
    }
  }

  return {
    eligibleTeams,
    eliminatedTeamsFromPriorRound,
    priorRoundCompleted,
    unresolvedMatches,
  };
}

/**
 * Generates fixtures for a specific round using 1 of 3 modes:
 * 1. REGISTRATION_ORDER
 * 2. DIGITAL_LOTTERY
 * 3. MANUAL
 *
 * Supports Byes and Lucky Losers for non-power-of-2 progression.
 */
export async function generateFixtures({
  tournamentId,
  userId,
  input,
}: {
  tournamentId: string;
  userId: string;
  input: GenerateFixturesInput;
}) {
  const parsed = GenerateFixturesSchema.parse(input);

  // 1. Staff authority check (OWNER or SCORER)
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });

  if (!authCheck.authorized) {
    throw new FixtureServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      (authCheck.error?.status as 401 | 403) || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  // 2. Fetch tournament
  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId },
    select: {
      id: true,
      name: true,
      venue: true,
      rulesSchemaVersion: true,
      rulesJson: true,
      deletedAt: true,
    },
  });

  if (!tournament || tournament.deletedAt) {
    throw new FixtureServiceError("Tournament not found", 404, "NOT_FOUND");
  }

  const targetRoundNumber = parsed.roundNumber;

  // 3-9. Execute entire check + promotion + match creation atomically with an
  // advisory lock per tournament so concurrent/double-tap requests cannot create
  // duplicate match numbers or duplicate teams in the same round.
  return await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`fixture-gen:${tournamentId}`}))`;

    // 3. Check for existing matches in this round
    const existingMatchesInRound = await tx.match.findMany({
      where: {
        tournamentId,
        roundNumber: targetRoundNumber,
        deletedAt: null,
      },
      select: {
        id: true,
        status: true,
        isBye: true,
      },
    });

    if (existingMatchesInRound.length > 0) {
      // Guard against recreating an earlier round when downstream rounds already exist
      const downstreamMatchesCount = await tx.match.count({
        where: {
          tournamentId,
          roundNumber: { gt: targetRoundNumber },
          deletedAt: null,
        },
      });

      if (downstreamMatchesCount > 0) {
        throw new FixtureServiceError(
          "পরবর্তী রাউন্ডের ফিক্সচার ইতিমধ্যে তৈরি রয়েছে — পূর্ববর্তী রাউন্ড পুনর্গঠন করার আগে পরবর্তী রাউন্ডের ফিক্সচার বাতিল করতে হবে।",
          400,
          "DOWNSTREAM_ROUNDS_EXIST"
        );
      }

      const hasActiveMatches = existingMatchesInRound.some(
        (m) =>
          !m.isBye &&
          (m.status === MatchStatus.LIVE ||
            m.status === MatchStatus.COMPLETED ||
            m.status === MatchStatus.WALKOVER ||
            m.status === MatchStatus.ABANDONED)
      );

      if (hasActiveMatches) {
        throw new FixtureServiceError(
          "এই রাউন্ডের ম্যাচ ইতিমধ্যে শুরু হয়ে গেছে বা সম্পন্ন হয়েছে — এটি পুনরায় তৈরি করা যাবে না।",
          400,
          "ROUND_ALREADY_ACTIVE"
        );
      }

      if (!parsed.recreate) {
        throw new FixtureServiceError(
          "এই রাউন্ডের ফিক্সচার ইতিমধ্যে তৈরি রয়েছে। পরিবর্তন করতে চাইলে 'পুনর্গঠন' করুন।",
          400,
          "ROUND_ALREADY_EXISTS"
        );
      }

      // Soft-delete prior scheduled/bye matches in this round when recreating
      await tx.match.updateMany({
        where: {
          tournamentId,
          roundNumber: targetRoundNumber,
          deletedAt: null,
        },
        data: {
          deletedAt: new Date(),
        },
      });

      // Clear any luckyLoserRound previously assigned for this round so stale
      // lucky losers do not leak into the recreated round.
      await tx.tournamentTeam.updateMany({
        where: {
          tournamentId,
          luckyLoserRound: targetRoundNumber,
          deletedAt: null,
        },
        data: {
          luckyLoserRound: null,
        },
      });
    }

    // 4. Verify prior round is completed (COMPLETED, BYE, or WALKOVER with resolved winners) before advancing
    if (targetRoundNumber > 1) {
      const priorCheck = await getEligibleTeamsForRound(
        tournamentId,
        targetRoundNumber,
        tx
      );

      const unresolved = priorCheck.unresolvedMatches || [];
      const finishedWithoutWinner = unresolved.filter(
        (m) =>
          m.status === MatchStatus.COMPLETED ||
          m.status === MatchStatus.ABANDONED ||
          m.resultType === MatchResultType.TIE ||
          m.resultType === MatchResultType.ABANDONED
      );

      if (finishedWithoutWinner.length > 0) {
        const matchNos = finishedWithoutWinner
          .map((m) => toBengaliDigits(m.matchNo))
          .join(", ");
        throw new FixtureServiceError(
          `পূর্ববর্তী রাউন্ডে অমীমাংসিত ম্যাচ রয়েছে যার বিজয়ী নির্ধারিত হয়নি (ম্যাচ নং: ${matchNos})। পরবর্তী রাউন্ড সাজানোর আগে বিজয়ী বা টাইব্রেকার নির্ধারণ করুন।`,
          400,
          "UNRESOLVED_KNOCKOUT_MATCH"
        );
      }

      if (!priorCheck.priorRoundCompleted) {
        throw new FixtureServiceError(
          bn.fixtures.roundInProgress,
          400,
          "PRIOR_ROUND_INCOMPLETE"
        );
      }
    }

    // 5. Promote Lucky Losers if requested (deduplicated & validated against eliminated candidates)
    const uniqueLuckyLoserIds = Array.from(
      new Set(parsed.luckyLoserTeamIds || [])
    );
    if (uniqueLuckyLoserIds.length > 0) {
      if (targetRoundNumber <= 1) {
        throw new FixtureServiceError(
          "প্রথম রাউন্ডে লাকি লুজার নির্বাচন করা যাবে না।",
          400,
          "INVALID_LUCKY_LOSER_ROUND"
        );
      }

      const priorInfo = await getEligibleTeamsForRound(
        tournamentId,
        targetRoundNumber,
        tx
      );
      const eliminatedIdSet = new Set(
        priorInfo.eliminatedTeamsFromPriorRound.map((t) => t.id)
      );

      for (const llId of uniqueLuckyLoserIds) {
        if (!eliminatedIdSet.has(llId)) {
          throw new FixtureServiceError(
            `লাকি লুজার দল (ID: ${llId}) পূর্ববর্তী রাউন্ড থেকে বিদায় নেওয়া দলের তালিকায় নেই`,
            400,
            "INVALID_LUCKY_LOSER_TEAM"
          );
        }
      }

      await tx.tournamentTeam.updateMany({
        where: {
          id: { in: uniqueLuckyLoserIds },
          tournamentId,
          approvalStatus: "APPROVED",
          deletedAt: null,
        },
        data: {
          luckyLoserRound: targetRoundNumber,
          isEliminated: false,
        },
      });
    }

    // 6. Fetch eligible teams inside the transaction
    const { eligibleTeams } = await getEligibleTeamsForRound(
      tournamentId,
      targetRoundNumber,
      tx
    );

    if (eligibleTeams.length < 2) {
      throw new FixtureServiceError(
        bn.fixtures.noApprovedTeams,
        400,
        "NOT_ENOUGH_TEAMS"
      );
    }

    const teamMap = new Map(eligibleTeams.map((t) => [t.id, t]));

    // Deterministic Draw Seed for transparency & auditability
    const drawSeed =
      parsed.mode === "DIGITAL_LOTTERY"
        ? parsed.drawSeed ||
          `DRAW-R${targetRoundNumber}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
        : parsed.drawSeed || undefined;

    const lotteryRng =
      parsed.mode === "DIGITAL_LOTTERY" && drawSeed
        ? createPrng(drawSeed)
        : undefined;

    // 7. Handle explicit Bye teams (or auto-derive byes from targetSize if provided)
    const byeSet = new Set(parsed.byeTeamIds || []);
    for (const byeId of byeSet) {
      if (!teamMap.has(byeId)) {
        throw new FixtureServiceError(
          `বাই প্রাপ্ত দল (ID: ${byeId}) এই রাউন্ডে উত্তীর্ণ দলের তালিকায় নেই`,
          400,
          "INVALID_BYE_TEAM"
        );
      }
    }

    if (
      parsed.targetSize &&
      byeSet.size === 0 &&
      parsed.mode !== "MANUAL" &&
      eligibleTeams.length > parsed.targetSize &&
      eligibleTeams.length < parsed.targetSize * 2
    ) {
      const byesNeeded = parsed.targetSize * 2 - eligibleTeams.length;
      const candidatePool =
        parsed.mode === "DIGITAL_LOTTERY"
          ? shuffleArray(eligibleTeams, lotteryRng)
          : eligibleTeams;
      for (let i = 0; i < byesNeeded && i < candidatePool.length; i++) {
        byeSet.add(candidatePool[i].id);
      }
    }

    const byeTeams: TeamRef[] = [];
    const playingTeams: TeamRef[] = [];

    for (const team of eligibleTeams) {
      if (byeSet.has(team.id)) {
        byeTeams.push(team);
      } else {
        playingTeams.push(team);
      }
    }

    // 8. Determine Round Name
    const totalTeamCount = eligibleTeams.length;
    const roundName =
      parsed.roundName?.trim() ||
      getDefaultRoundName(totalTeamCount, targetRoundNumber);

    // 9. Generate Match Pairs according to chosen mode
    interface PairItem {
      teamA: TeamRef;
      teamB: TeamRef;
      groundName?: string | null;
      scheduledAt?: Date | null;
    }

    const regularPairs: PairItem[] = [];

    if (parsed.mode === "REGISTRATION_ORDER") {
      // Sort by registrationOrder ASC
      const sorted = [...playingTeams].sort((a, b) => {
        const ordA = a.registrationOrder ?? 999999;
        const ordB = b.registrationOrder ?? 999999;
        if (ordA !== ordB) return ordA - ordB;
        return a.createdAt.getTime() - b.createdAt.getTime();
      });

      for (let i = 0; i < sorted.length; i += 2) {
        if (i + 1 < sorted.length) {
          regularPairs.push({
            teamA: sorted[i],
            teamB: sorted[i + 1],
          });
        } else {
          // Odd team out automatically gets a Bye!
          byeTeams.push(sorted[i]);
        }
      }
    } else if (parsed.mode === "DIGITAL_LOTTERY") {
      // Transparent random shuffle using deterministic RNG when seed is present
      const shuffled = shuffleArray(playingTeams, lotteryRng);

      for (let i = 0; i < shuffled.length; i += 2) {
        if (i + 1 < shuffled.length) {
          regularPairs.push({
            teamA: shuffled[i],
            teamB: shuffled[i + 1],
          });
        } else {
          // Odd team out automatically gets a Bye!
          byeTeams.push(shuffled[i]);
        }
      }
    } else if (parsed.mode === "MANUAL") {
      if (!parsed.manualPairs || parsed.manualPairs.length === 0) {
        throw new FixtureServiceError(
          "ম্যানুয়াল মোডে কমপক্ষে একটি ম্যাচ জোড়া নির্বাচন আবশ্যক",
          400,
          "MISSING_MANUAL_PAIRS"
        );
      }

      const assignedTeamIds = new Set<string>();

      for (const pair of parsed.manualPairs) {
        const teamA = teamMap.get(pair.teamAId);
        const teamB = teamMap.get(pair.teamBId);

        if (!teamA || !teamB) {
          throw new FixtureServiceError(
            "নির্বাচিত দলগুলো এই রাউন্ডে উত্তীর্ণ দলের তালিকায় নেই",
            400,
            "TEAM_NOT_FOUND"
          );
        }

        if (assignedTeamIds.has(teamA.id) || assignedTeamIds.has(teamB.id)) {
          throw new FixtureServiceError(
            `দল "${assignedTeamIds.has(teamA.id) ? teamA.name : teamB.name}" একাধিক ম্যাচে অন্তর্ভুক্ত করা হয়েছে`,
            400,
            "DUPLICATE_TEAM_IN_ROUND"
          );
        }

        if (byeSet.has(teamA.id) || byeSet.has(teamB.id)) {
          throw new FixtureServiceError(
            "বাই প্রাপ্ত দলকে কোনো ম্যাচে অন্তর্ভুক্ত করা যাবে না",
            400,
            "BYE_TEAM_IN_MATCH"
          );
        }

        assignedTeamIds.add(teamA.id);
        assignedTeamIds.add(teamB.id);

        regularPairs.push({
          teamA,
          teamB,
          groundName: pair.groundName,
          scheduledAt: pair.scheduledAt ? new Date(pair.scheduledAt) : null,
        });
      }

      // Coverage Validation: Ensure all eligible teams are assigned (either in pairs or as Byes)
      const coveredIds = new Set<string>([
        ...Array.from(assignedTeamIds),
        ...Array.from(byeSet),
      ]);
      const uncoveredTeams = eligibleTeams.filter((t) => !coveredIds.has(t.id));
      if (uncoveredTeams.length > 0) {
        const uncoveredNames = uncoveredTeams.map((t) => t.name).join(", ");
        throw new FixtureServiceError(
          `ম্যানুয়াল মোডে সকল যোগ্য দলের জন্য ম্যাচ অথবা বাই নির্ধারণ করা আবশ্যক। বাদ পড়া দল: ${uncoveredNames}`,
          400,
          "UNCOVERED_TEAMS_IN_MANUAL_MODE"
        );
      }
    }

    // Defense-in-depth: ensure no team appears twice across byes and matches
    const roundAssignedIds = new Set<string>();
    for (const bt of byeTeams) {
      if (roundAssignedIds.has(bt.id)) {
        throw new FixtureServiceError(
          `দল "${bt.name}" এই রাউন্ডে একাধিকবার অন্তর্ভুক্ত হয়েছে`,
          400,
          "DUPLICATE_TEAM_IN_ROUND"
        );
      }
      roundAssignedIds.add(bt.id);
    }
    for (const p of regularPairs) {
      if (roundAssignedIds.has(p.teamA.id) || roundAssignedIds.has(p.teamB.id)) {
        throw new FixtureServiceError(
          `দল "${roundAssignedIds.has(p.teamA.id) ? p.teamA.name : p.teamB.name}" এই রাউন্ডে একাধিকবার অন্তর্ভুক্ত হয়েছে`,
          400,
          "DUPLICATE_TEAM_IN_ROUND"
        );
      }
      roundAssignedIds.add(p.teamA.id);
      roundAssignedIds.add(p.teamB.id);
    }

    // Validate target size consistency with matches and byes
    if (parsed.targetSize) {
      const advancingCount = regularPairs.length + byeTeams.length;
      if (advancingCount !== parsed.targetSize) {
        throw new FixtureServiceError(
          `টার্গেট সাইজ (${toBengaliDigits(parsed.targetSize)}) অনুযায়ী বিজয়ী ও বাই দল মিলিয়ে মোট ${toBengaliDigits(parsed.targetSize)}টি দল পরবর্তী রাউন্ডে যাওয়ার কথা, কিন্তু নির্ধারিত ম্যাচ ও বাই মিলিয়ে ${toBengaliDigits(advancingCount)}টি দল পাওয়া গেছে।`,
          400,
          "TARGET_SIZE_MISMATCH"
        );
      }
    }

    // Determine the next matchNo for this tournament
    const lastMatch = await tx.match.findFirst({
      where: {
        tournamentId,
        deletedAt: null,
      },
      orderBy: { matchNo: "desc" },
      select: { matchNo: true },
    });

    let currentMatchNo = (lastMatch?.matchNo ?? 0) + 1;
    const createdMatches = [];

    // Create Bye matches first
    for (const byeTeam of byeTeams) {
      const byeMatch = await tx.match.create({
        data: {
          tournamentId,
          matchNo: currentMatchNo++,
          roundNumber: targetRoundNumber,
          roundName,
          isBye: true,
          status: MatchStatus.COMPLETED,
          resultType: MatchResultType.BYE,
          scoringMode: ScoringMode.QUICK_RESULT,
          teamAId: byeTeam.id,
          teamASource: byeTeam.name,
          teamBId: null,
          teamBSource: "বাই",
          winnerTeamId: byeTeam.id,
          completedAt: new Date(),
          rulesSchemaVersion: tournament.rulesSchemaVersion,
          rulesSnapshotJson: tournament.rulesJson as Prisma.InputJsonValue,
        },
      });
      createdMatches.push(byeMatch);
    }

    // Create regular matches
    for (let i = 0; i < regularPairs.length; i++) {
      const pair = regularPairs[i];
      const match = await tx.match.create({
        data: {
          tournamentId,
          matchNo: currentMatchNo++,
          roundNumber: targetRoundNumber,
          roundName,
          bracketPosition: i + 1,
          isBye: false,
          status: MatchStatus.SCHEDULED,
          scoringMode: ScoringMode.QUICK_RESULT,
          teamAId: pair.teamA.id,
          teamASource: pair.teamA.name,
          teamBId: pair.teamB.id,
          teamBSource: pair.teamB.name,
          groundName:
            pair.groundName ||
            parsed.defaultGroundName ||
            tournament.venue ||
            null,
          scheduledAt: pair.scheduledAt
            ? pair.scheduledAt
            : parsed.defaultScheduledAt
            ? new Date(parsed.defaultScheduledAt)
            : null,
          rulesSchemaVersion: tournament.rulesSchemaVersion,
          rulesSnapshotJson: tournament.rulesJson as Prisma.InputJsonValue,
        },
      });
      createdMatches.push(match);
    }

    // Audit Log the fixture generation event
    await tx.analyticsEvent.create({
      data: {
        eventName: "fixtures_generated",
        actorUserId: userId,
        tournamentId,
        metaJson: {
          roundNumber: targetRoundNumber,
          roundName,
          mode: parsed.mode,
          drawSeed: drawSeed ?? null,
          totalTeams: eligibleTeams.length,
          byeCount: byeTeams.length,
          matchCount: regularPairs.length,
          recreated: parsed.recreate,
          targetSize: parsed.targetSize ?? null,
          luckyLoserTeamIds: uniqueLuckyLoserIds,
          byeTeamIds: Array.from(byeSet),
        },
      },
    });

    await recomputeTournamentEliminations(tournamentId, tx);

    return {
      roundNumber: targetRoundNumber,
      roundName,
      totalTeams: eligibleTeams.length,
      byeCount: byeTeams.length,
      matchCount: regularPairs.length,
      drawSeed,
      drawSummary: {
        mode: parsed.mode,
        drawSeed,
        totalTeams: eligibleTeams.length,
        playingTeamsCount: regularPairs.length * 2,
        byeTeamsCount: byeTeams.length,
        luckyLosersCount: uniqueLuckyLoserIds.length,
        matchCount: regularPairs.length,
        pairs: regularPairs.map((p, idx) => ({
          matchNo: currentMatchNo - regularPairs.length + idx,
          teamA: { id: p.teamA.id, name: p.teamA.name },
          teamB: { id: p.teamB.id, name: p.teamB.name },
        })),
        byes: byeTeams.map((b, idx) => ({
          matchNo: currentMatchNo - regularPairs.length - byeTeams.length + idx,
          team: { id: b.id, name: b.name },
        })),
        recreated: parsed.recreate,
        generatedAt: new Date().toISOString(),
      },
      matches: createdMatches,
    };
  });
}

/**
 * Updates match scheduling info (groundName, scheduledAt).
 */
export async function updateMatchSchedule({
  tournamentId,
  matchId,
  userId,
  input,
}: {
  tournamentId: string;
  matchId: string;
  userId: string;
  input: UpdateMatchScheduleInput;
}) {
  const parsed = UpdateMatchScheduleSchema.parse(input);

  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });

  if (!authCheck.authorized) {
    throw new FixtureServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      (authCheck.error?.status as 401 | 403) || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  const match = await db.match.findUnique({
    where: { id: matchId },
    select: { id: true, tournamentId: true, deletedAt: true },
  });

  if (!match || match.tournamentId !== tournamentId || match.deletedAt) {
    throw new FixtureServiceError("Match not found", 404, "NOT_FOUND");
  }

  const updated = await db.match.update({
    where: { id: matchId },
    data: {
      groundName: parsed.groundName !== undefined ? parsed.groundName : undefined,
      scheduledAt:
        parsed.scheduledAt !== undefined
          ? parsed.scheduledAt
            ? new Date(parsed.scheduledAt)
            : null
          : undefined,
    },
  });

  return updated;
}

/**
 * Records a 1-tap Walkover for a match.
 * Sets match status to WALKOVER, winnerTeamId, and eliminates the losing team.
 */
export async function recordWalkover({
  tournamentId,
  matchId,
  userId,
  input,
}: {
  tournamentId: string;
  matchId: string;
  userId: string;
  input: RecordWalkoverInput;
}) {
  const parsed = RecordWalkoverSchema.parse(input);

  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });

  if (!authCheck.authorized) {
    throw new FixtureServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      (authCheck.error?.status as 401 | 403) || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  const match = await db.match.findUnique({
    where: { id: matchId },
    select: {
      id: true,
      tournamentId: true,
      status: true,
      teamAId: true,
      teamBId: true,
      deletedAt: true,
    },
  });

  if (!match || match.tournamentId !== tournamentId || match.deletedAt) {
    throw new FixtureServiceError("Match not found", 404, "NOT_FOUND");
  }

  if (
    match.status === MatchStatus.COMPLETED ||
    match.status === MatchStatus.WALKOVER
  ) {
    throw new FixtureServiceError(
      "এই ম্যাচটি ইতিমধ্যে সমাপ্ত বা ওয়াকওভার ঘোষিত হয়েছে",
      400,
      "MATCH_ALREADY_COMPLETED"
    );
  }

  const winnerId = parsed.winnerTeamId;
  if (winnerId !== match.teamAId && winnerId !== match.teamBId) {
    throw new FixtureServiceError(
      "বিজয়ী দল অবশ্যই ম্যাচের টিম এ অথবা টিম বি হতে হবে",
      400,
      "INVALID_WINNER"
    );
  }

  return await db.$transaction(async (tx) => {
    const updatedMatch = await tx.match.update({
      where: { id: matchId },
      data: {
        status: MatchStatus.WALKOVER,
        resultType: MatchResultType.WALKOVER,
        winnerTeamId: winnerId,
        completedAt: new Date(),
      },
    });

    await recomputeTournamentEliminations(tournamentId, tx);

    return updatedMatch;
  });
}

/**
 * Retrieves all fixtures, matches grouped by round, and progression state.
 */
export async function getTournamentFixtures({
  tournamentId,
  userId,
}: {
  tournamentId: string;
  userId?: string | null;
}) {
  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      venue: true,
      deletedAt: true,
    },
  });

  if (!tournament || tournament.deletedAt) {
    throw new FixtureServiceError("Tournament not found", 404, "NOT_FOUND");
  }

  // Fixture-management data includes captain join codes, so it is staff-only.
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });
  if (!authCheck.authorized) {
    throw new FixtureServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      (authCheck.error?.status as 401 | 403) || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  // Fetch all matches with explicit deletedAt: null on teams and nested relations
  const rawMatches = await db.match.findMany({
    where: {
      tournamentId,
      deletedAt: null,
    },
    include: {
      teamA: {
        select: {
          id: true,
          name: true,
          shortName: true,
          themeColor: true,
          joinCode: true,
          registrationOrder: true,
          groupName: true,
          isEliminated: true,
          _count: {
            select: { squad: true },
          },
        },
      },
      teamB: {
        select: {
          id: true,
          name: true,
          shortName: true,
          themeColor: true,
          joinCode: true,
          registrationOrder: true,
          groupName: true,
          isEliminated: true,
          _count: {
            select: { squad: true },
          },
        },
      },
      winnerTeam: {
        select: {
          id: true,
          name: true,
          shortName: true,
        },
      },
      innings: {
        orderBy: { inningsNo: "asc" },
        select: {
          inningsNo: true,
          battingTeamId: true,
          runs: true,
          wickets: true,
          legalBalls: true,
          isCompleted: true,
        },
      },
    },
    orderBy: [
      { roundNumber: "asc" },
      { matchNo: "asc" },
    ],
  });

  // Group matches by roundNumber
  const roundsMap = new Map<
    number,
    {
      roundNumber: number;
      roundName: string;
      isCompleted: boolean;
      matches: typeof rawMatches;
    }
  >();

  for (const match of rawMatches) {
    let roundGroup = roundsMap.get(match.roundNumber);
    if (!roundGroup) {
      roundGroup = {
        roundNumber: match.roundNumber,
        roundName: match.roundName,
        isCompleted: true,
        matches: [],
      };
      roundsMap.set(match.roundNumber, roundGroup);
    }
    roundGroup.matches.push(match);
    if (
      match.status !== MatchStatus.COMPLETED &&
      match.status !== MatchStatus.WALKOVER
    ) {
      roundGroup.isCompleted = false;
    }
  }

  const rounds = Array.from(roundsMap.values());
  const maxRoundNumber = rounds.length > 0 ? rounds[rounds.length - 1].roundNumber : 0;
  const currentRound = maxRoundNumber > 0 ? roundsMap.get(maxRoundNumber) : null;

  // Compute advancing & eliminated candidates for current round
  let advancingTeams: TeamRef[] = [];
  let eliminatedTeams: TeamRef[] = [];

  if (maxRoundNumber > 0) {
    const nextRoundInfo = await getEligibleTeamsForRound(
      tournamentId,
      maxRoundNumber + 1
    );
    advancingTeams = nextRoundInfo.eligibleTeams;
    eliminatedTeams = nextRoundInfo.eliminatedTeamsFromPriorRound;
  }

  return {
    tournament,
    rounds,
    maxRoundNumber,
    currentRound,
    advancingTeams,
    eliminatedTeams,
  };
}

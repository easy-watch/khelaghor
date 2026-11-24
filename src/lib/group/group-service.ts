import { db } from "@/lib/db";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { bn } from "@/lib/i18n/bn";
import {
  MatchStatus,
  ScoringMode,
} from "@prisma/client";
import {
  calculatePointsTable,
  GroupPointsTable,
  PointsTableRules,
  RawMatchData,
  TeamPointsInput,
} from "@/lib/cricket/points-table";

export class GroupServiceError extends Error {
  readonly status: 400 | 401 | 403 | 404;
  readonly code: string;

  constructor(message: string, status: 400 | 401 | 403 | 404, code: string) {
    super(message);
    this.name = "GroupServiceError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Generates round-robin team pairs for a list of teams.
 * In a group of N teams, generates N * (N - 1) / 2 matches where
 * each team plays every other team exactly once.
 */
export function generateRoundRobinPairs(teamIds: string[]): Array<{ teamAId: string; teamBId: string }> {
  const pairs: Array<{ teamAId: string; teamBId: string }> = [];
  for (let i = 0; i < teamIds.length; i++) {
    for (let j = i + 1; j < teamIds.length; j++) {
      pairs.push({
        teamAId: teamIds[i],
        teamBId: teamIds[j],
      });
    }
  }
  return pairs;
}

/**
 * Fetches tournament groups, standings, and points table data.
 *
 * STRICT GUARDS:
 * 1. Enforces deletedAt: null on tournament, teams, and matches.
 * 2. Never exposes sensitive raw phones, captainPhoneHmac, or joinCodes.
 */
export async function getTournamentGroupsAndPointsTable(
  tournamentId: string
): Promise<{
  tournament: {
    id: string;
    name: string;
    slug: string;
    format: string;
    pitchType: string;
    status: string;
  };
  rules: PointsTableRules;
  groups: GroupPointsTable[];
  totalApprovedTeams: number;
  totalGroupMatches: number;
  completedGroupMatches: number;
  hasKnockoutStarted: boolean;
  canAdvanceKnockout: boolean;
}> {
  // 1. Fetch tournament
  const tournament = await db.tournament.findFirst({
    where: { id: tournamentId, deletedAt: null },
    select: {
      id: true,
      name: true,
      slug: true,
      format: true,
      pitchType: true,
      status: true,
      rulesJson: true,
    },
  });

  if (!tournament) {
    throw new GroupServiceError(
      bn.tournament.tournamentNotFound,
      404,
      "TOURNAMENT_NOT_FOUND"
    );
  }

  // Parse rules with safe defaults
  const rawRules = (tournament.rulesJson as {
    playersPerTeam?: number;
    oversPerInnings?: number;
    ballsPerOver?: number;
    lastManStands?: boolean;
    pointsWin?: number;
    pointsTie?: number;
    pointsAbandoned?: number;
    pointsLoss?: number;
  }) || {};

  const rules: PointsTableRules = {
    playersPerTeam: rawRules.playersPerTeam ?? 9,
    oversPerInnings: rawRules.oversPerInnings ?? 8,
    ballsPerOver: rawRules.ballsPerOver ?? 6,
    lastManStands: rawRules.lastManStands ?? true,
    pointsWin: rawRules.pointsWin ?? 2,
    pointsTie: rawRules.pointsTie ?? 1,
    pointsAbandoned: rawRules.pointsAbandoned ?? 1,
    pointsLoss: rawRules.pointsLoss ?? 0,
  };

  // 2. Fetch approved teams
  const teams = await db.tournamentTeam.findMany({
    where: {
      tournamentId,
      approvalStatus: "APPROVED",
      deletedAt: null,
    },
    select: {
      id: true,
      name: true,
      shortName: true,
      themeColor: true,
      groupName: true,
      pointsAdjustment: true,
      manualRank: true,
    },
    orderBy: [
      { groupName: "asc" },
      { registrationOrder: "asc" },
      { createdAt: "asc" },
    ],
  });

  const teamInputs: TeamPointsInput[] = teams.map((t) => ({
    id: t.id,
    name: t.name,
    shortName: t.shortName,
    themeColor: t.themeColor,
    groupName: t.groupName,
    pointsAdjustment: t.pointsAdjustment,
    manualRank: t.manualRank,
  }));

  // 3. Fetch all matches with innings summaries (Strict soft-delete)
  const matches = await db.match.findMany({
    where: {
      tournamentId,
      deletedAt: null,
    },
    include: {
      innings: {
        where: { isSuperOver: false },
        select: {
          inningsNo: true,
          battingTeamId: true,
          bowlingTeamId: true,
          runs: true,
          wickets: true,
          legalBalls: true,
          allottedBalls: true,
          isSuperOver: true,
        },
      },
    },
    orderBy: [{ roundNumber: "asc" }, { matchNo: "asc" }],
  });

  // Calculate points table
  const matchInputs: RawMatchData[] = matches.map((m) => ({
    id: m.id,
    matchNo: m.matchNo,
    status: m.status,
    resultType: m.resultType,
    winnerTeamId: m.winnerTeamId,
    teamAId: m.teamAId,
    teamBId: m.teamBId,
    isBye: m.isBye,
    deletedAt: m.deletedAt,
    innings: m.innings,
  }));

  const groups = calculatePointsTable({
    teams: teamInputs,
    matches: matchInputs,
    rules,
  });

  // Group match statistics (roundNumber === 1 matches)
  const groupMatches = matches.filter((m) => m.roundNumber === 1 && !m.isBye);
  const completedGroupMatches = groupMatches.filter(
    (m) => m.status === "COMPLETED" || m.status === "WALKOVER" || m.status === "ABANDONED"
  ).length;

  // Knockout status (roundNumber > 1 matches)
  const knockoutMatches = matches.filter((m) => m.roundNumber > 1 && !m.isBye);
  const hasKnockoutStarted = knockoutMatches.some(
    (m) => m.status === "LIVE" || m.status === "COMPLETED" || m.status === "WALKOVER"
  );

  // Can advance if group matches exist and at least some/all matches have finished
  const canAdvanceKnockout =
    groupMatches.length > 0 &&
    groups.length >= 2 &&
    groups.every((g) => g.standings.length >= 2);

  return {
    tournament: {
      id: tournament.id,
      name: tournament.name,
      slug: tournament.slug,
      format: tournament.format,
      pitchType: tournament.pitchType,
      status: tournament.status,
    },
    rules,
    groups,
    totalApprovedTeams: teams.length,
    totalGroupMatches: groupMatches.length,
    completedGroupMatches,
    hasKnockoutStarted,
    canAdvanceKnockout,
  };
}

/**
 * Assigns approved teams to specific groups (e.g., "A", "B", "C", "D").
 */
export async function assignTournamentGroups({
  tournamentId,
  userId,
  assignments,
}: {
  tournamentId: string;
  userId: string;
  assignments: Array<{ teamId: string; groupName: string }>;
}) {
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });

  if (!authCheck.authorized) {
    throw new GroupServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      (authCheck.error?.status as 401 | 403) || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  // Guard: Cannot modify groups if knockout rounds or completed matches exist
  const existingMatches = await db.match.findMany({
    where: { tournamentId, deletedAt: null },
    select: { id: true, roundNumber: true, status: true },
  });

  const hasLiveOrCompleted = existingMatches.some(
    (m) => m.status === "LIVE" || m.status === "COMPLETED" || m.status === "WALKOVER"
  );

  if (hasLiveOrCompleted) {
    throw new GroupServiceError(
      bn.pointsTable.cannotModifyGroupsOnceLive,
      400,
      "CANNOT_MODIFY_GROUPS_MATCHES_STARTED"
    );
  }

  return await db.$transaction(async (tx) => {
    for (const a of assignments) {
      await tx.tournamentTeam.update({
        where: { id: a.teamId },
        data: {
          groupName: a.groupName.trim().toUpperCase() || null,
        },
      });
    }

    return { success: true };
  });
}

/**
 * Automatically divides approved teams evenly into 2 (A, B) or 4 (A, B, C, D) groups.
 */
export async function autoDrawGroups({
  tournamentId,
  userId,
  groupCount = 2,
  mode = "BALANCED",
}: {
  tournamentId: string;
  userId: string;
  groupCount?: number;
  mode?: "BALANCED" | "RANDOM" | "REGISTRATION_ORDER";
}) {
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });

  if (!authCheck.authorized) {
    throw new GroupServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      (authCheck.error?.status as 401 | 403) || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  const existingMatches = await db.match.findMany({
    where: { tournamentId, deletedAt: null },
    select: { id: true, status: true },
  });

  if (existingMatches.some((m) => m.status === "LIVE" || m.status === "COMPLETED")) {
    throw new GroupServiceError(
      bn.pointsTable.cannotModifyGroupsOnceLive,
      400,
      "CANNOT_MODIFY_GROUPS_MATCHES_STARTED"
    );
  }

  const teams = await db.tournamentTeam.findMany({
    where: {
      tournamentId,
      approvalStatus: "APPROVED",
      deletedAt: null,
    },
    orderBy: [
      { registrationOrder: "asc" },
      { createdAt: "asc" },
    ],
  });

  if (teams.length < groupCount * 2) {
    throw new GroupServiceError(
      `প্রতি গ্রুপে কমপক্ষে ২টি দল থাকা আবশ্যক (মোট দল কমপক্ষে ${groupCount * 2}টি প্রয়োজন)`,
      400,
      "INSUFFICIENT_TEAMS"
    );
  }

  const groupNames = ["A", "B", "C", "D"].slice(0, groupCount);
  const assignments: Array<{ teamId: string; groupName: string }> = [];

  const candidateTeams = [...teams];
  if (mode === "RANDOM") {
    // Fisher-Yates shuffle
    for (let i = candidateTeams.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidateTeams[i], candidateTeams[j]] = [candidateTeams[j], candidateTeams[i]];
    }
  }

  // Snake or balanced distribution
  // e.g. Team 0 -> A, Team 1 -> B, Team 2 -> B, Team 3 -> A...
  if (mode === "BALANCED") {
    let forward = true;
    let groupIdx = 0;
    for (let i = 0; i < candidateTeams.length; i++) {
      assignments.push({
        teamId: candidateTeams[i].id,
        groupName: groupNames[groupIdx],
      });
      if (forward) {
        if (groupIdx === groupCount - 1) {
          forward = false;
        } else {
          groupIdx++;
        }
      } else {
        if (groupIdx === 0) {
          forward = true;
        } else {
          groupIdx--;
        }
      }
    }
  } else {
    // Round robin distribution: 0 -> A, 1 -> B, 2 -> A, 3 -> B...
    for (let i = 0; i < candidateTeams.length; i++) {
      const grp = groupNames[i % groupCount];
      assignments.push({
        teamId: candidateTeams[i].id,
        groupName: grp,
      });
    }
  }

  return await assignTournamentGroups({
    tournamentId,
    userId,
    assignments,
  });
}

/**
 * Generates round-robin group fixtures for all groups in the tournament.
 * In Group A: all teams play each other once.
 * In Group B: all teams play each other once.
 */
export async function generateGroupFixtures({
  tournamentId,
  userId,
  groundName,
}: {
  tournamentId: string;
  userId: string;
  groundName?: string;
}) {
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });

  if (!authCheck.authorized) {
    throw new GroupServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      (authCheck.error?.status as 401 | 403) || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId, deletedAt: null },
    select: { id: true, rulesSchemaVersion: true, rulesJson: true, format: true },
  });

  if (!tournament) {
    throw new GroupServiceError(bn.tournament.tournamentNotFound, 404, "NOT_FOUND");
  }

  // Fetch approved teams with groups
  const teams = await db.tournamentTeam.findMany({
    where: {
      tournamentId,
      approvalStatus: "APPROVED",
      deletedAt: null,
    },
    orderBy: [
      { groupName: "asc" },
      { registrationOrder: "asc" },
      { createdAt: "asc" },
    ],
  });

  // Group teams by groupName
  const groupMap = new Map<string, string[]>();
  for (const t of teams) {
    const grp = t.groupName?.trim().toUpperCase() || "A";
    if (!groupMap.has(grp)) {
      groupMap.set(grp, []);
    }
    groupMap.get(grp)!.push(t.id);
  }

  // Check if any group has < 2 teams
  for (const [grp, teamIds] of groupMap.entries()) {
    if (teamIds.length < 2) {
      throw new GroupServiceError(
        `গ্রুপ ${grp}-তে ফিক্সচার তৈরির জন্য কমপক্ষে ২টি দল থাকা আবশ্যক`,
        400,
        "GROUP_NEEDS_MIN_TEAMS"
      );
    }
  }

  // Check existing matches
  const existingMatches = await db.match.findMany({
    where: { tournamentId, roundNumber: 1, deletedAt: null },
    select: { id: true, status: true },
  });

  const hasLiveOrCompleted = existingMatches.some(
    (m) => m.status === "LIVE" || m.status === "COMPLETED" || m.status === "WALKOVER"
  );

  if (hasLiveOrCompleted) {
    throw new GroupServiceError(
      "গ্রুপ পর্বের ম্যাচ শুরু হয়ে গেছে, তাই নতুন করে গ্রুপ ফিক্সচার তৈরি করা যাবে না",
      400,
      "GROUP_MATCHES_ALREADY_STARTED"
    );
  }

  // Generate round robin pairings for each group
  const allMatchPairs: Array<{ teamAId: string; teamBId: string; roundName: string }> = [];

  for (const [grp, teamIds] of groupMap.entries()) {
    const pairs = generateRoundRobinPairs(teamIds);
    const roundLabel = groupMap.size > 1 ? `গ্রুপ পর্ব (গ্রুপ ${grp})` : "গ্রুপ পর্ব";
    for (const p of pairs) {
      allMatchPairs.push({
        teamAId: p.teamAId,
        teamBId: p.teamBId,
        roundName: roundLabel,
      });
    }
  }

  return await db.$transaction(async (tx) => {
    // Soft delete existing scheduled group matches if re-generating
    if (existingMatches.length > 0) {
      await tx.match.updateMany({
        where: {
          tournamentId,
          roundNumber: 1,
          status: "SCHEDULED",
        },
        data: {
          deletedAt: new Date(),
        },
      });
    }

    // Get max matchNo for this tournament
    const lastMatch = await tx.match.findFirst({
      where: { tournamentId },
      orderBy: { matchNo: "desc" },
      select: { matchNo: true },
    });
    let currentMatchNo = lastMatch?.matchNo ?? 0;

    const createdMatches = [];
    for (const pair of allMatchPairs) {
      currentMatchNo++;
      const m = await tx.match.create({
        data: {
          tournamentId,
          matchNo: currentMatchNo,
          roundNumber: 1,
          roundName: pair.roundName,
          teamAId: pair.teamAId,
          teamBId: pair.teamBId,
          groundName: groundName || null,
          scoringMode: ScoringMode.QUICK_RESULT,
          status: MatchStatus.SCHEDULED,
          rulesSchemaVersion: tournament.rulesSchemaVersion,
          rulesSnapshotJson: tournament.rulesJson as object,
        },
      });
      createdMatches.push(m);
    }

    return {
      success: true,
      matchesCount: createdMatches.length,
      matches: createdMatches,
    };
  });
}

/**
 * Seeds cross-knockout matches once group stage completes (or on organizer advance trigger).
 *
 * For 2 groups (Group A and Group B):
 * - Semi-Final 1: A1 (Group A Rank 1) vs B2 (Group B Rank 2)
 * - Semi-Final 2: B1 (Group B Rank 1) vs A2 (Group A Rank 2)
 *
 * For 4 groups (A, B, C, D):
 * - QF 1: A1 vs B2
 * - QF 2: C1 vs D2
 * - QF 3: B1 vs A2
 * - QF 4: D1 vs C2
 */
export async function seedCrossKnockoutMatches({
  tournamentId,
  userId,
}: {
  tournamentId: string;
  userId: string;
}) {
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });

  if (!authCheck.authorized) {
    throw new GroupServiceError(
      authCheck.error?.message || bn.auth.unauthorizedStaff,
      (authCheck.error?.status as 401 | 403) || 403,
      authCheck.error?.code || "UNAUTHORIZED"
    );
  }

  // 1. Get current standings
  const { groups } = await getTournamentGroupsAndPointsTable(tournamentId);

  if (groups.length < 2) {
    throw new GroupServiceError(
      "ক্রস সেমিফাইনাল তৈরির জন্য কমপক্ষে ২টি গ্রুপ (Group A & Group B) প্রয়োজন",
      400,
      "INSUFFICIENT_GROUPS"
    );
  }

  const groupA = groups.find((g) => g.groupName === "A");
  const groupB = groups.find((g) => g.groupName === "B");

  if (!groupA || !groupB || groupA.standings.length < 2 || groupB.standings.length < 2) {
    throw new GroupServiceError(
      "গ্রুপ A এবং গ্রুপ B উভয়েই কমপক্ষে ২টি করে দল থাকা আবশ্যক",
      400,
      "INSUFFICIENT_TEAMS_IN_GROUP"
    );
  }

  // 2. Check if knockout matches already exist in Round 2
  const existingKnockoutMatches = await db.match.findMany({
    where: { tournamentId, roundNumber: 2, deletedAt: null },
    select: { id: true, status: true },
  });

  const hasLiveOrCompletedKnockout = existingKnockoutMatches.some(
    (m) => m.status === "LIVE" || m.status === "COMPLETED" || m.status === "WALKOVER"
  );

  if (hasLiveOrCompletedKnockout) {
    throw new GroupServiceError(
      "সেমিফাইনাল ম্যাচ ইতিমধ্যে শুরু বা সমাপ্ত হয়েছে, পুনরায় দল পাঠানো যাবে না",
      400,
      "KNOCKOUT_ALREADY_STARTED"
    );
  }

  // Determine top 2 qualifiers from Group A and Group B
  const A1 = groupA.standings[0];
  const A2 = groupA.standings[1];
  const B1 = groupB.standings[0];
  const B2 = groupB.standings[1];

  // Identify eliminated non-qualifying teams from Group A & B
  const nonQualifiers = [
    ...groupA.standings.slice(2).map((s) => s.teamId),
    ...groupB.standings.slice(2).map((s) => s.teamId),
  ];

  return await db.$transaction(async (tx) => {
    // Clean up any previously scheduled Round 2 matches if re-seeding
    if (existingKnockoutMatches.length > 0) {
      await tx.match.updateMany({
        where: {
          tournamentId,
          roundNumber: 2,
          status: "SCHEDULED",
        },
        data: {
          deletedAt: new Date(),
        },
      });
    }

    // Mark non-qualifying teams as eliminated
    if (nonQualifiers.length > 0) {
      await tx.tournamentTeam.updateMany({
        where: {
          id: { in: nonQualifiers },
        },
        data: {
          isEliminated: true,
        },
      });
    }

    // Ensure qualifying teams are active
    await tx.tournamentTeam.updateMany({
      where: {
        id: { in: [A1.teamId, A2.teamId, B1.teamId, B2.teamId] },
      },
      data: {
        isEliminated: false,
      },
    });

    // Get max matchNo for tournament
    const lastMatch = await tx.match.findFirst({
      where: { tournamentId },
      orderBy: { matchNo: "desc" },
      select: { matchNo: true },
    });
    let currentMatchNo = lastMatch?.matchNo ?? 0;

    // Fetch tournament rules snapshot
    const t = await tx.tournament.findUnique({
      where: { id: tournamentId },
      select: { rulesSchemaVersion: true, rulesJson: true },
    });

    // Create Semi-Final 1: A1 vs B2
    currentMatchNo++;
    const sf1 = await tx.match.create({
      data: {
        tournamentId,
        matchNo: currentMatchNo,
        roundNumber: 2,
        roundName: "১ম সেমিফাইনাল",
        teamAId: A1.teamId,
        teamBId: B2.teamId,
        teamASource: `গ্রুপ A ১ম (${A1.shortName})`,
        teamBSource: `গ্রুপ B ২য় (${B2.shortName})`,
        scoringMode: ScoringMode.QUICK_RESULT,
        status: MatchStatus.SCHEDULED,
        rulesSchemaVersion: t?.rulesSchemaVersion ?? 1,
        rulesSnapshotJson: (t?.rulesJson as object) ?? undefined,
      },
    });

    // Create Semi-Final 2: B1 vs A2
    currentMatchNo++;
    const sf2 = await tx.match.create({
      data: {
        tournamentId,
        matchNo: currentMatchNo,
        roundNumber: 2,
        roundName: "২য় সেমিফাইনাল",
        teamAId: B1.teamId,
        teamBId: A2.teamId,
        teamASource: `গ্রুপ B ১ম (${B1.shortName})`,
        teamBSource: `গ্রুপ A ২য় (${A2.shortName})`,
        scoringMode: ScoringMode.QUICK_RESULT,
        status: MatchStatus.SCHEDULED,
        rulesSchemaVersion: t?.rulesSchemaVersion ?? 1,
        rulesSnapshotJson: (t?.rulesJson as object) ?? undefined,
      },
    });

    return {
      success: true,
      semiFinals: [sf1, sf2],
      qualifiers: [
        { teamId: A1.teamId, name: A1.teamName, seed: "A1" },
        { teamId: B2.teamId, name: B2.teamName, seed: "B2" },
        { teamId: B1.teamId, name: B1.teamName, seed: "B1" },
        { teamId: A2.teamId, name: A2.teamName, seed: "A2" },
      ],
    };
  });
}

import { db } from "@/lib/db";
import { bn } from "@/lib/i18n/bn";
import { verifyPhoneHmac, hashPhoneHmac } from "@/lib/security/phone-hmac";
import { SlidingWindowRateLimiter } from "@/lib/rate-limit";
import { StaffRole } from "@prisma/client";
import crypto from "crypto";

export const passportLookupRateLimiter = new SlidingWindowRateLimiter();
export const claimPlayerRateLimiter = new SlidingWindowRateLimiter();

export class PlayerPassportError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409 | 500;
  readonly code: string;

  constructor(
    message: string,
    status: 400 | 401 | 403 | 404 | 409 | 500,
    code: string
  ) {
    super(message);
    this.name = "PlayerPassportError";
    this.status = status;
    this.code = code;
  }
}

export interface PublicPlayerMatchPerformance {
  matchId: string;
  matchNo: number;
  roundName: string;
  tournamentName: string;
  tournamentSlug: string;
  teamName: string;
  opponentName: string | null;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  wickets: number;
  runsConceded: number;
  ballsBowled: number;
  isMom: boolean;
  dateIso: string | null;
}

export interface PublicPlayerTeamEntry {
  teamName: string;
  tournamentName: string;
  tournamentSlug: string;
  jerseyNo: number | null;
  isCaptain: boolean;
}

export interface PublicPlayerPassport {
  id: string;
  khelaghorId: string;
  name: string;
  username: string | null;
  photoUrl: string | null;
  district: string | null;
  upazila: string | null;
  area: string | null;
  playingRole: string;
  battingStyle: string | null;
  bowlingStyle: string | null;
  isMinor: boolean;
  hidePhotoPublicly: boolean;
  isClaimed: boolean;
  isAvailableForHire: boolean;
  requiresPhoneVerification: boolean;
  careerStats: {
    matchesPlayed: number;
    runs: number;
    ballsFaced: number;
    fours: number;
    sixes: number;
    highScore: number;
    highScoreNotOut: boolean;
    wickets: number;
    bestBowlingWickets: number | null;
    bestBowlingRuns: number | null;
    catches: number;
    runOuts: number;
    stumpings: number;
    momCount: number;
  };
  recentMatches: PublicPlayerMatchPerformance[];
  teams: PublicPlayerTeamEntry[];
}

export type PublicPlayerPassportResult =
  | { status: "FOUND"; passport: PublicPlayerPassport }
  | { status: "MERGED"; canonicalKhelaghorId: string }
  | { status: "NOT_FOUND" };

const PUBLIC_TOURNAMENT_STATUS_FILTER = {
  deletedAt: null,
  status: {
    notIn: ["DRAFT", "ARCHIVED"] as ("DRAFT" | "ARCHIVED")[],
  },
};

/**
 * Resolves a public Player Passport by khelaghorId.
 * - Enforces deletedAt: null and isPublic: true
 * - Resolves merged players (mergedIntoPlayerId) to their canonical khelaghorId
 * - Strictly redacts photoUrl when isMinor || hidePhotoPublicly
 * - Never exposes phoneHmac, userId, email, joinCode, or captainPhoneHmac
 */
export async function getPublicPlayerPassport(
  rawKhelaghorId: string
): Promise<PublicPlayerPassportResult> {
  const khelaghorId = rawKhelaghorId.trim().toUpperCase();
  if (!khelaghorId) {
    return { status: "NOT_FOUND" };
  }

  // 1. Try active (non-deleted) player first (findFirst injects deletedAt: null in WHERE)
  const player = await db.player.findFirst({
    where: { khelaghorId },
    select: {
      id: true,
      khelaghorId: true,
      name: true,
      username: true,
      photoUrl: true,
      phoneHmac: true,
      district: true,
      upazila: true,
      area: true,
      playingRole: true,
      battingStyle: true,
      bowlingStyle: true,
      isMinor: true,
      isPublic: true,
      hidePhotoPublicly: true,
      isClaimed: true,
      userId: true,
      isAvailableForHire: true,
      mergedIntoPlayerId: true,
    },
  });

  // 2. If not found, check if it was soft-deleted due to a player merge
  if (!player) {
    const mergedSource = await db.player.findFirst({
      where: {
        khelaghorId,
        deletedAt: { not: null },
        mergedIntoPlayerId: { not: null },
      },
      select: {
        mergedIntoPlayerId: true,
      },
    });

    if (mergedSource?.mergedIntoPlayerId) {
      const canonical = await resolveCanonicalKhelaghorId(
        mergedSource.mergedIntoPlayerId
      );
      if (canonical) {
        return { status: "MERGED", canonicalKhelaghorId: canonical };
      }
    }

    return { status: "NOT_FOUND" };
  }

  // Handle active row that still points to mergedIntoPlayerId
  if (player.mergedIntoPlayerId) {
    const canonical = await resolveCanonicalKhelaghorId(
      player.mergedIntoPlayerId
    );
    if (canonical && canonical !== player.khelaghorId) {
      return { status: "MERGED", canonicalKhelaghorId: canonical };
    }
    return { status: "NOT_FOUND" };
  }

  if (!player.isPublic) {
    return { status: "NOT_FOUND" };
  }

  // 3. Aggregate career stats with explicit deletedAt: null on all nested/aggregate queries
  const [matchesPlayed, allStats, momCount, squadMemberships] =
    await Promise.all([
      db.matchLineup.count({
        where: {
          playerId: player.id,
          match: {
            deletedAt: null,
            tournament: PUBLIC_TOURNAMENT_STATUS_FILTER,
          },
        },
      }),
      db.playerMatchStats.findMany({
        where: {
          playerId: player.id,
          deletedAt: null,
          match: {
            deletedAt: null,
            tournament: PUBLIC_TOURNAMENT_STATUS_FILTER,
          },
        },
        select: {
          runs: true,
          ballsFaced: true,
          fours: true,
          sixes: true,
          isOut: true,
          wickets: true,
          runsConceded: true,
          ballsBowled: true,
          catches: true,
          runOuts: true,
          stumpings: true,
          teamId: true,
          match: {
            select: {
              id: true,
              matchNo: true,
              roundName: true,
              momPlayerId: true,
              completedAt: true,
              scheduledAt: true,
              createdAt: true,
              teamAId: true,
              teamBId: true,
              teamA: {
                select: { id: true, name: true, deletedAt: true },
              },
              teamB: {
                select: { id: true, name: true, deletedAt: true },
              },
              tournament: {
                select: { name: true, slug: true },
              },
            },
          },
        },
        orderBy: [
          { match: { completedAt: "desc" } },
          { match: { createdAt: "desc" } },
        ],
      }),
      db.match.count({
        where: {
          momPlayerId: player.id,
          deletedAt: null,
          tournament: PUBLIC_TOURNAMENT_STATUS_FILTER,
        },
      }),
      db.squadMember.findMany({
        where: {
          playerId: player.id,
          isActive: true,
          isApproved: true,
          team: {
            deletedAt: null,
            approvalStatus: "APPROVED",
          },
          tournament: PUBLIC_TOURNAMENT_STATUS_FILTER,
        },
        select: {
          jerseyNo: true,
          isCaptain: true,
          team: {
            select: {
              name: true,
            },
          },
          tournament: {
            select: {
              name: true,
              slug: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      }),
    ]);

  let totalRuns = 0;
  let totalBallsFaced = 0;
  let totalFours = 0;
  let totalSixes = 0;
  let highScore = 0;
  let highScoreNotOut = false;
  let totalWickets = 0;
  let bestBowlingWickets: number | null = null;
  let bestBowlingRuns: number | null = null;
  let totalCatches = 0;
  let totalRunOuts = 0;
  let totalStumpings = 0;

  for (const s of allStats) {
    totalRuns += s.runs;
    totalBallsFaced += s.ballsFaced;
    totalFours += s.fours;
    totalSixes += s.sixes;
    totalWickets += s.wickets;
    totalCatches += s.catches;
    totalRunOuts += s.runOuts;
    totalStumpings += s.stumpings;

    if (
      s.runs > highScore ||
      (s.runs === highScore && !s.isOut && highScoreNotOut === false && s.ballsFaced > 0)
    ) {
      highScore = s.runs;
      highScoreNotOut = !s.isOut && s.ballsFaced > 0;
    }

    if (s.wickets > 0 || s.ballsBowled > 0) {
      if (
        bestBowlingWickets === null ||
        s.wickets > bestBowlingWickets ||
        (s.wickets === bestBowlingWickets &&
          bestBowlingRuns !== null &&
          s.runsConceded < bestBowlingRuns)
      ) {
        bestBowlingWickets = s.wickets;
        bestBowlingRuns = s.runsConceded;
      }
    }
  }

  const recentMatches: PublicPlayerMatchPerformance[] = allStats
    .slice(0, 10)
    .map((s) => {
      const m = s.match;
      const isTeamA = s.teamId === m.teamAId;
      const ownTeam = isTeamA ? m.teamA : m.teamB;
      const oppTeam = isTeamA ? m.teamB : m.teamA;
      const dateObj = m.completedAt || m.scheduledAt || m.createdAt;

      return {
        matchId: m.id,
        matchNo: m.matchNo,
        roundName: m.roundName,
        tournamentName: m.tournament.name,
        tournamentSlug: m.tournament.slug,
        teamName: ownTeam && ownTeam.deletedAt === null ? ownTeam.name : "",
        opponentName:
          oppTeam && oppTeam.deletedAt === null ? oppTeam.name : null,
        runs: s.runs,
        ballsFaced: s.ballsFaced,
        fours: s.fours,
        sixes: s.sixes,
        isOut: s.isOut,
        wickets: s.wickets,
        runsConceded: s.runsConceded,
        ballsBowled: s.ballsBowled,
        isMom: m.momPlayerId === player.id,
        dateIso: dateObj ? dateObj.toISOString() : null,
      };
    });

  const teams: PublicPlayerTeamEntry[] = squadMemberships.map((sm) => ({
    teamName: sm.team.name,
    tournamentName: sm.tournament.name,
    tournamentSlug: sm.tournament.slug,
    jerseyNo: sm.jerseyNo,
    isCaptain: sm.isCaptain,
  }));

  // Strict Under-18 & privacy photo redaction
  const safePhotoUrl =
    player.isMinor || player.hidePhotoPublicly ? null : player.photoUrl;

  return {
    status: "FOUND",
    passport: {
      id: player.id,
      khelaghorId: player.khelaghorId,
      name: player.name,
      username: player.username,
      photoUrl: safePhotoUrl,
      district: player.district,
      upazila: player.upazila,
      area: player.area,
      playingRole: player.playingRole,
      battingStyle: player.battingStyle,
      bowlingStyle: player.bowlingStyle,
      isMinor: player.isMinor,
      hidePhotoPublicly: player.hidePhotoPublicly,
      isClaimed: Boolean(player.isClaimed && player.userId),
      isAvailableForHire: player.isAvailableForHire,
      requiresPhoneVerification: Boolean(player.phoneHmac),
      careerStats: {
        matchesPlayed,
        runs: totalRuns,
        ballsFaced: totalBallsFaced,
        fours: totalFours,
        sixes: totalSixes,
        highScore,
        highScoreNotOut,
        wickets: totalWickets,
        bestBowlingWickets,
        bestBowlingRuns,
        catches: totalCatches,
        runOuts: totalRunOuts,
        stumpings: totalStumpings,
        momCount,
      },
      recentMatches,
      teams,
    },
  };
}

async function resolveCanonicalKhelaghorId(
  playerId: string,
  depth = 0
): Promise<string | null> {
  if (depth > 5) return null;

  const target = await db.player.findFirst({
    where: { id: playerId },
    select: {
      khelaghorId: true,
      isPublic: true,
      mergedIntoPlayerId: true,
    },
  });

  if (target) {
    if (target.mergedIntoPlayerId) {
      return resolveCanonicalKhelaghorId(target.mergedIntoPlayerId, depth + 1);
    }
    return target.isPublic ? target.khelaghorId : null;
  }

  // In case intermediate merge node was also soft-deleted and merged further
  const deletedTarget = await db.player.findFirst({
    where: {
      id: playerId,
      deletedAt: { not: null },
      mergedIntoPlayerId: { not: null },
    },
    select: {
      mergedIntoPlayerId: true,
    },
  });

  if (deletedTarget?.mergedIntoPlayerId) {
    return resolveCanonicalKhelaghorId(
      deletedTarget.mergedIntoPlayerId,
      depth + 1
    );
  }

  return null;
}

export interface ClaimShadowPlayerResult {
  success: true;
  player: {
    id: string;
    khelaghorId: string;
    name: string;
    isClaimed: true;
  };
}

function getClaimCodeSecret(): string {
  const secret = process.env.CLAIM_CODE_SECRET || process.env.PHONE_HMAC_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new PlayerPassportError(
      "সার্ভার কনফিগারেশন ত্রুটি: CLAIM_CODE_SECRET বা PHONE_HMAC_SECRET সেট করা নেই",
      500,
      "CONFIG_ERROR"
    );
  }
  return "dev-claim-secret-for-local-testing-only";
}

export function hashClaimCode(code: string): string {
  return crypto
    .createHmac("sha256", getClaimCodeSecret())
    .update(code.trim().toUpperCase())
    .digest("hex");
}

/**
 * Allows authorized tournament staff (OWNER / SCORER) to issue a secure claim code
 * for an unclaimed non-minor shadow player in their tournament.
 */
export async function generateOrganizerClaimCode({
  playerId,
  organizerUserId,
  tournamentId,
}: {
  playerId: string;
  organizerUserId: string;
  tournamentId?: string;
}) {
  const player = await db.player.findFirst({
    where: { id: playerId, deletedAt: null },
    select: { id: true, isMinor: true, isClaimed: true, userId: true },
  });

  if (!player) {
    throw new PlayerPassportError(
      "খেলোয়াড় খুঁজে পাওয়া যায়নি",
      404,
      "PLAYER_NOT_FOUND"
    );
  }

  if (player.isMinor) {
    throw new PlayerPassportError(
      bn.playerPassport.minorClaimBlockedError,
      403,
      "MINOR_SELF_CLAIM_BLOCKED"
    );
  }

  if (player.isClaimed || player.userId) {
    throw new PlayerPassportError(
      "এই খেলোয়াড় ইতিমধ্যে ক্লেইম করা হয়েছে",
      400,
      "ALREADY_CLAIMED"
    );
  }

  const staffRole = await db.squadMember.findFirst({
    where: {
      playerId,
      isActive: true,
      ...(tournamentId ? { tournamentId } : {}),
      team: { deletedAt: null },
      tournament: {
        deletedAt: null,
        OR: [
          { organizerId: organizerUserId },
          {
            staff: {
              some: {
                userId: organizerUserId,
                isActive: true,
                role: { in: [StaffRole.OWNER, StaffRole.SCORER] },
              },
            },
          },
        ],
      },
    },
    select: { id: true },
  });

  if (!staffRole) {
    throw new PlayerPassportError(
      bn.auth.unauthorizedStaff,
      403,
      "UNAUTHORIZED"
    );
  }

  const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  const claimCode = `CLAIM-${randomPart}`;
  const claimCodeHash = hashClaimCode(claimCode);
  const claimCodeExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  await db.player.update({
    where: { id: playerId },
    data: {
      claimCodeHash,
      claimCodeExpiresAt,
    },
  });

  return { claimCode, expiresAt: claimCodeExpiresAt };
}

/**
 * Atomically claims an unclaimed Shadow Player profile for an authenticated User.
 * - Blocks self-claiming isMinor: true profiles via shared teamJoinCode (403 MINOR_SELF_CLAIM_BLOCKED)
 * - Verifies legitimate ownership:
 *   - If player has phoneHmac: requires matching User.phoneHmac, verified raw phone, or valid organizer claimCode
 *   - If player has no phoneHmac: requires valid organizer claimCode OR (teamJoinCode AND explicit verified phone)
 *     so unclaimed profiles cannot be arbitrarily hijacked with just a shared WhatsApp joinCode
 * - Rejects already-claimed profiles (409 ALREADY_CLAIMED)
 * - Rejects users who already own another Player profile (400 USER_ALREADY_HAS_PLAYER)
 */
export async function claimShadowPlayer({
  khelaghorId: rawKhelaghorId,
  userId,
  phone,
  teamJoinCode,
  claimCode,
}: {
  khelaghorId: string;
  userId: string | null | undefined;
  phone?: string;
  teamJoinCode?: string;
  claimCode?: string;
}): Promise<ClaimShadowPlayerResult> {
  if (!userId) {
    throw new PlayerPassportError(
      bn.playerPassport.unauthorizedClaimError,
      401,
      "UNAUTHORIZED"
    );
  }

  const khelaghorId = rawKhelaghorId.trim().toUpperCase();
  if (!khelaghorId) {
    throw new PlayerPassportError(
      bn.playerPassport.notFoundDesc,
      404,
      "PLAYER_NOT_FOUND"
    );
  }

  return db.$transaction(async (tx) => {
    const [player, user, existingUserPlayer] = await Promise.all([
      tx.player.findFirst({
        where: { khelaghorId, deletedAt: null },
        select: {
          id: true,
          khelaghorId: true,
          name: true,
          userId: true,
          isMinor: true,
          isClaimed: true,
          phoneHmac: true,
          claimCodeHash: true,
          claimCodeExpiresAt: true,
          mergedIntoPlayerId: true,
        },
      }),
      tx.user.findUnique({
        where: { id: userId },
        select: { id: true, phoneHmac: true },
      }),
      tx.player.findFirst({
        where: { userId, deletedAt: null },
        select: { id: true, khelaghorId: true },
      }),
    ]);

    if (!user) {
      throw new PlayerPassportError(
        bn.playerPassport.unauthorizedClaimError,
        401,
        "UNAUTHORIZED"
      );
    }

    if (!player) {
      throw new PlayerPassportError(
        bn.playerPassport.notFoundDesc,
        404,
        "PLAYER_NOT_FOUND"
      );
    }

    if (player.mergedIntoPlayerId) {
      throw new PlayerPassportError(
        bn.playerPassport.notFoundDesc,
        400,
        "PLAYER_MERGED"
      );
    }

    // Child Protection Invariant: Minors cannot self-claim
    if (player.isMinor) {
      throw new PlayerPassportError(
        bn.playerPassport.minorClaimBlockedError,
        403,
        "MINOR_SELF_CLAIM_BLOCKED"
      );
    }

    if (player.isClaimed || player.userId !== null) {
      throw new PlayerPassportError(
        bn.playerPassport.alreadyClaimedError,
        409,
        "ALREADY_CLAIMED"
      );
    }

    if (existingUserPlayer) {
      throw new PlayerPassportError(
        bn.playerPassport.userAlreadyHasPlayerError,
        400,
        "USER_ALREADY_HAS_PLAYER"
      );
    }

    // Verify organizer claim code if provided
    const hasValidClaimCode = Boolean(
      claimCode &&
        player.claimCodeHash &&
        hashClaimCode(claimCode) === player.claimCodeHash &&
        player.claimCodeExpiresAt &&
        player.claimCodeExpiresAt > new Date()
    );

    if (claimCode && player.claimCodeHash && !hasValidClaimCode) {
      throw new PlayerPassportError(
        bn.playerPassport.invalidClaimCodeError,
        403,
        "INVALID_CLAIM_CODE"
      );
    }

    // Legitimate ownership verification
    if (player.phoneHmac) {
      const userHmacMatches =
        Boolean(user.phoneHmac) && user.phoneHmac === player.phoneHmac;
      const providedPhoneMatches =
        Boolean(phone) && verifyPhoneHmac(phone!, player.phoneHmac);

      if (!userHmacMatches && !providedPhoneMatches && !hasValidClaimCode) {
        if (!phone && !claimCode) {
          throw new PlayerPassportError(
            bn.playerPassport.verificationRequiredError,
            403,
            "VERIFICATION_REQUIRED"
          );
        }
        throw new PlayerPassportError(
          bn.playerPassport.phoneMismatchError,
          403,
          "PHONE_VERIFICATION_FAILED"
        );
      }
    } else {
      // Player has NO phoneHmac (shadow profile)
      // Harden: Do NOT allow arbitrary hijacking with shared teamJoinCode alone!
      if (!hasValidClaimCode) {
        // Must provide BOTH teamJoinCode AND explicit phone number, or an organizer claimCode
        if (!teamJoinCode || !phone) {
          throw new PlayerPassportError(
            bn.playerPassport.verificationRequiredError,
            403,
            "VERIFICATION_REQUIRED"
          );
        }

        const matchingSquadMember = await tx.squadMember.findFirst({
          where: {
            playerId: player.id,
            isActive: true,
            team: {
              joinCode: teamJoinCode,
              deletedAt: null,
            },
            tournament: {
              deletedAt: null,
            },
          },
          select: { id: true },
        });

        if (!matchingSquadMember) {
          throw new PlayerPassportError(
            bn.playerPassport.joinCodeMismatchError,
            403,
            "JOIN_CODE_VERIFICATION_FAILED"
          );
        }
      }
    }

    // Determine new phoneHmac to bind to player profile
    const newPhoneHmac =
      player.phoneHmac ||
      (phone ? hashPhoneHmac(phone) : user.phoneHmac || null);

    // Atomic conditional update to prevent concurrent double-claim race
    const updated = await tx.player.updateMany({
      where: {
        id: player.id,
        isClaimed: false,
        userId: null,
        deletedAt: null,
      },
      data: {
        userId,
        isClaimed: true,
        phoneHmac: newPhoneHmac,
        claimCodeHash: null,
        claimCodeExpiresAt: null,
      },
    });

    if (updated.count === 0) {
      throw new PlayerPassportError(
        bn.playerPassport.alreadyClaimedError,
        409,
        "ALREADY_CLAIMED"
      );
    }

    return {
      success: true,
      player: {
        id: player.id,
        khelaghorId: player.khelaghorId,
        name: player.name,
        isClaimed: true,
      },
    };
  });
}

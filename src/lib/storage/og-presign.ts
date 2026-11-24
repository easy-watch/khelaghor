import { db } from "@/lib/db";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { createPresignedUploadUrl, getMatchCardKey } from "@/lib/storage/r2";
import { bn } from "@/lib/i18n/bn";

export interface MatchOgPresignParams {
  tournamentId: string;
  matchId: string;
  userId: string | null | undefined;
  contentType?: string;
  expiresInSeconds?: number;
}

export interface MatchOgPresignSuccess {
  success: true;
  uploadUrl: string;
  publicUrl: string;
  key: string;
  ogVersion: number;
  expiresIn: number;
}

export interface MatchOgPresignFailure {
  success: false;
  status: 400 | 401 | 403 | 404 | 500;
  error: string;
  code: string;
}

export type MatchOgPresignResult = MatchOgPresignSuccess | MatchOgPresignFailure;

/**
 * Core handler for generating Cloudflare R2 presigned upload URLs for match OG cards.
 *
 * ARCHITECTURAL INVARIANTS:
 * 1. Gated strictly to authenticated TournamentStaff (OWNER / SCORER).
 * 2. Writes versioned keys: `og/t/{tid}/m/{mid}-v{ogVersion}.webp` to bust Facebook/WhatsApp cache.
 * 3. Match must belong to the tournament and not be soft-deleted.
 */
export async function handleMatchOgPresign(
  params: MatchOgPresignParams
): Promise<MatchOgPresignResult> {
  const {
    tournamentId,
    matchId,
    userId,
    contentType = "image/webp",
    expiresInSeconds = 300,
  } = params;

  // 1. Gated strictly to authenticated users
  if (!userId) {
    return {
      success: false,
      status: 401,
      error: bn.auth.loginRequired,
      code: "UNAUTHENTICATED",
    };
  }

  // 2. Gated exclusively to active TournamentStaff (OWNER / SCORER)
  const staffCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER", // OWNER also satisfies SCORER
  });

  if (!staffCheck.authorized) {
    return {
      success: false,
      status: staffCheck.error?.status || 403,
      error: staffCheck.error?.message || bn.auth.unauthorizedStaff,
      code: staffCheck.error?.code || "NOT_STAFF",
    };
  }

  // 3. Match verification within tournament
  const match = await db.match.findFirst({
    where: {
      id: matchId,
      tournamentId,
      deletedAt: null,
    },
    select: {
      id: true,
      ogVersion: true,
    },
  });

  if (!match) {
    return {
      success: false,
      status: 404,
      error: bn.common.empty,
      code: "MATCH_NOT_FOUND",
    };
  }

  // 4. Generate versioned key: og/t/{tid}/m/{mid}-v{v}.webp
  const key = getMatchCardKey(tournamentId, matchId, match.ogVersion);

  // 5. Generate Cloudflare R2 presigned PUT upload URL
  const presigned = await createPresignedUploadUrl({
    key,
    contentType,
    expiresInSeconds,
  });

  return {
    success: true,
    uploadUrl: presigned.uploadUrl,
    publicUrl: presigned.publicUrl,
    key: presigned.key,
    ogVersion: match.ogVersion,
    expiresIn: presigned.expiresIn,
  };
}

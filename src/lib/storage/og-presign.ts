import { db } from "@/lib/db";
import { checkStaffAuthority } from "@/lib/auth/staff";
import {
  createPresignedUploadUrl,
  getMatchCardKey,
  getTournamentBannerKey,
  deleteR2AssetByUrl,
} from "@/lib/storage/r2";
import { bn } from "@/lib/i18n/bn";
import { revalidatePath } from "next/cache";

export const ALLOWED_OG_MIME_TYPES = [
  "image/webp",
  "image/png",
  "image/jpeg",
] as const;
export type AllowedOgMimeType = (typeof ALLOWED_OG_MIME_TYPES)[number];
export const MAX_OG_UPLOAD_BYTES = 500 * 1024; // 500 KB limit for OG uploads

export interface MatchOgPresignParams {
  tournamentId: string;
  matchId: string;
  userId: string | null | undefined;
  contentType?: string;
  contentLength?: number;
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

export interface SaveMatchOgImageParams {
  tournamentId: string;
  matchId: string;
  userId: string | null | undefined;
  ogImageUrl: string;
}

export interface SaveMatchOgImageSuccess {
  success: true;
  ogImageUrl: string;
  ogVersion: number;
}

export type SaveMatchOgImageResult = SaveMatchOgImageSuccess | MatchOgPresignFailure;

export interface TournamentOgPresignParams {
  tournamentId: string;
  userId: string | null | undefined;
  contentType?: string;
  contentLength?: number;
  expiresInSeconds?: number;
}

export interface SaveTournamentOgImageParams {
  tournamentId: string;
  userId: string | null | undefined;
  ogImageUrl: string;
}

export interface SaveTournamentOgImageSuccess {
  success: true;
  ogImageUrl: string;
  ogVersion: number;
}

export type SaveTournamentOgImageResult =
  | SaveTournamentOgImageSuccess
  | MatchOgPresignFailure;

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
    contentLength,
    expiresInSeconds = 300,
  } = params;

  // 1. Strict MIME type validation (H1 security guardrail)
  if (!ALLOWED_OG_MIME_TYPES.includes(contentType as AllowedOgMimeType)) {
    return {
      success: false,
      status: 400,
      error: "অননুমোদিত ফাইলের ধরন (শুধুমাত্র WebP, PNG বা JPEG গ্রহণযোগ্য)",
      code: "INVALID_CONTENT_TYPE",
    };
  }

  // 1b. Content length validation (bounded to 500 KB)
  if (
    contentLength !== undefined &&
    (contentLength <= 0 || contentLength > MAX_OG_UPLOAD_BYTES)
  ) {
    return {
      success: false,
      status: 400,
      error: "ফাইলের সাইজ ৫০০ KB এর বেশি হতে পারবে না",
      code: "FILE_TOO_LARGE",
    };
  }

  // 2. Gated strictly to authenticated users
  if (!userId) {
    return {
      success: false,
      status: 401,
      error: bn.auth.loginRequired,
      code: "UNAUTHENTICATED",
    };
  }

  // 3. Gated exclusively to active TournamentStaff (OWNER / SCORER)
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

  // 4. Match verification within tournament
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

  // 5. Generate versioned key: og/t/{tid}/m/{mid}-v{v}.webp
  const key = getMatchCardKey(tournamentId, matchId, match.ogVersion);

  // 6. Generate Cloudflare R2 presigned PUT upload URL with signed ContentLength
  const presigned = await createPresignedUploadUrl({
    key,
    contentType,
    contentLength,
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

/**
 * Saves the uploaded R2 card CDN URL to Match.ogImageUrl in the database.
 * Strictly gated to TournamentStaff (OWNER / SCORER).
 * Cleans up superseded R2 OG images to prevent orphaned storage bloat.
 * Revalidates public match scorecard and tournament hub paths.
 */
export async function handleSaveMatchOgImage(
  params: SaveMatchOgImageParams
): Promise<SaveMatchOgImageResult> {
  const { tournamentId, matchId, userId, ogImageUrl } = params;

  if (!userId) {
    return {
      success: false,
      status: 401,
      error: bn.auth.loginRequired,
      code: "UNAUTHENTICATED",
    };
  }

  if (
    !ogImageUrl ||
    typeof ogImageUrl !== "string" ||
    (!ogImageUrl.startsWith("http://") && !ogImageUrl.startsWith("https://"))
  ) {
    return {
      success: false,
      status: 400,
      error: "Valid ogImageUrl is required",
      code: "INVALID_OG_IMAGE_URL",
    };
  }

  const staffCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });

  if (!staffCheck.authorized) {
    return {
      success: false,
      status: staffCheck.error?.status || 403,
      error: staffCheck.error?.message || bn.auth.unauthorizedStaff,
      code: staffCheck.error?.code || "NOT_STAFF",
    };
  }

  const match = await db.match.findFirst({
    where: {
      id: matchId,
      tournamentId,
      deletedAt: null,
    },
    select: {
      id: true,
      ogImageUrl: true,
      ogVersion: true,
      tournament: {
        select: { slug: true },
      },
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

  // Clean up superseded R2 card if replacing with a different image
  const oldOgImageUrl = match.ogImageUrl;
  if (oldOgImageUrl && oldOgImageUrl !== ogImageUrl) {
    void deleteR2AssetByUrl(oldOgImageUrl);
  }

  const updatedMatch = await db.match.update({
    where: { id: matchId },
    data: { ogImageUrl },
    select: {
      id: true,
      ogImageUrl: true,
      ogVersion: true,
    },
  });

  try {
    revalidatePath(`/m/${matchId}`);
    if (match.tournament?.slug) {
      revalidatePath(`/t/${match.tournament.slug}`);
    }
  } catch {
    // Revalidation errors in test context are harmless
  }

  return {
    success: true,
    ogImageUrl: updatedMatch.ogImageUrl!,
    ogVersion: updatedMatch.ogVersion,
  };
}

/**
 * Generates presigned upload URL for tournament-level OG cards (e.g. Champion card).
 */
export async function handleTournamentOgPresign(
  params: TournamentOgPresignParams
): Promise<MatchOgPresignResult> {
  const {
    tournamentId,
    userId,
    contentType = "image/webp",
    contentLength,
    expiresInSeconds = 300,
  } = params;

  // 1. Strict MIME type validation (H1 security guardrail)
  if (!ALLOWED_OG_MIME_TYPES.includes(contentType as AllowedOgMimeType)) {
    return {
      success: false,
      status: 400,
      error: "অননুমোদিত ফাইলের ধরন (শুধুমাত্র WebP, PNG বা JPEG গ্রহণযোগ্য)",
      code: "INVALID_CONTENT_TYPE",
    };
  }

  // 1b. Content length validation (bounded to 500 KB)
  if (
    contentLength !== undefined &&
    (contentLength <= 0 || contentLength > MAX_OG_UPLOAD_BYTES)
  ) {
    return {
      success: false,
      status: 400,
      error: "ফাইলের সাইজ ৫০০ KB এর বেশি হতে পারবে না",
      code: "FILE_TOO_LARGE",
    };
  }

  if (!userId) {
    return {
      success: false,
      status: 401,
      error: bn.auth.loginRequired,
      code: "UNAUTHENTICATED",
    };
  }

  const staffCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });

  if (!staffCheck.authorized) {
    return {
      success: false,
      status: staffCheck.error?.status || 403,
      error: staffCheck.error?.message || bn.auth.unauthorizedStaff,
      code: staffCheck.error?.code || "NOT_STAFF",
    };
  }

  const tournament = await db.tournament.findFirst({
    where: {
      id: tournamentId,
      deletedAt: null,
    },
    select: {
      id: true,
      ogVersion: true,
    },
  });

  if (!tournament) {
    return {
      success: false,
      status: 404,
      error: bn.common.empty,
      code: "TOURNAMENT_NOT_FOUND",
    };
  }

  const key = getTournamentBannerKey(tournamentId, tournament.ogVersion);
  const presigned = await createPresignedUploadUrl({
    key,
    contentType,
    contentLength,
    expiresInSeconds,
  });

  return {
    success: true,
    uploadUrl: presigned.uploadUrl,
    publicUrl: presigned.publicUrl,
    key: presigned.key,
    ogVersion: tournament.ogVersion,
    expiresIn: presigned.expiresIn,
  };
}

/**
 * Saves uploaded tournament champion/banner card CDN URL to Tournament.ogImageUrl.
 * Cleans up superseded R2 tournament OG images.
 */
export async function handleSaveTournamentOgImage(
  params: SaveTournamentOgImageParams
): Promise<SaveTournamentOgImageResult> {
  const { tournamentId, userId, ogImageUrl } = params;

  if (!userId) {
    return {
      success: false,
      status: 401,
      error: bn.auth.loginRequired,
      code: "UNAUTHENTICATED",
    };
  }

  if (
    !ogImageUrl ||
    typeof ogImageUrl !== "string" ||
    (!ogImageUrl.startsWith("http://") && !ogImageUrl.startsWith("https://"))
  ) {
    return {
      success: false,
      status: 400,
      error: "Valid ogImageUrl is required",
      code: "INVALID_OG_IMAGE_URL",
    };
  }

  const staffCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "SCORER",
  });

  if (!staffCheck.authorized) {
    return {
      success: false,
      status: staffCheck.error?.status || 403,
      error: staffCheck.error?.message || bn.auth.unauthorizedStaff,
      code: staffCheck.error?.code || "NOT_STAFF",
    };
  }

  const tournament = await db.tournament.findFirst({
    where: {
      id: tournamentId,
      deletedAt: null,
    },
    select: {
      id: true,
      slug: true,
      ogVersion: true,
      ogImageUrl: true,
    },
  });

  if (!tournament) {
    return {
      success: false,
      status: 404,
      error: bn.common.empty,
      code: "TOURNAMENT_NOT_FOUND",
    };
  }

  // Clean up superseded tournament R2 card if replacing with a different image
  const oldOgImageUrl = tournament.ogImageUrl;
  if (oldOgImageUrl && oldOgImageUrl !== ogImageUrl) {
    void deleteR2AssetByUrl(oldOgImageUrl);
  }

  const updatedTournament = await db.tournament.update({
    where: { id: tournamentId },
    data: { ogImageUrl },
    select: {
      id: true,
      ogImageUrl: true,
      ogVersion: true,
    },
  });

  try {
    revalidatePath(`/t/${tournament.slug}`);
  } catch {
    // harmless in test environment
  }

  return {
    success: true,
    ogImageUrl: updatedTournament.ogImageUrl!,
    ogVersion: updatedTournament.ogVersion,
  };
}

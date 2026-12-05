import { db } from "@/lib/db";
import { StaffRole } from "@prisma/client";
import {
  createPresignedUploadUrl,
  deleteR2AssetByUrl,
  isValidScopedR2Url,
  verifyUploadedObjectMetadata,
} from "@/lib/storage/r2";
import {
  ALLOWED_PHOTO_MIME_TYPES,
  AllowedPhotoMimeType,
  MAX_PHOTO_UPLOAD_BYTES,
} from "@/lib/player/player-photo-schema";
import { bn } from "@/lib/i18n/bn";

export interface CheckPlayerPhotoAuthorityParams {
  playerId: string;
  userId?: string | null;
  teamJoinCode?: string | null;
}

export interface PlayerAuthorityPlayerRecord {
  id: string;
  userId: string | null;
  name: string;
  isMinor: boolean;
  hidePhotoPublicly: boolean;
  photoUrl: string | null;
}

export interface PlayerPhotoAuthorityResult {
  authorized: boolean;
  player?: PlayerAuthorityPlayerRecord;
  reason?: "SELF" | "STAFF" | "CAPTAIN_OR_JOIN";
  status?: 401 | 403 | 404;
  error?: string;
  code?: string;
}

/**
 * Checks if a caller has authority to upload or update a player's avatar.
 *
 * AUTHORITY RULES:
 * 1. Self-Ownership: Logged-in user whose user.id matches player.userId.
 * 2. Tournament Staff: User is active TournamentStaff (OWNER / SCORER) for any
 *    tournament where this player has an active squad membership.
 * 3. Team Captain / Onboarding: Valid teamJoinCode matching a team where the player
 *    is an active squad member, or user is Captain of such a team.
 * 4. Soft-delete invariant: Explicit deletedAt: null on all queries.
 */
export async function checkPlayerPhotoAuthority(
  params: CheckPlayerPhotoAuthorityParams
): Promise<PlayerPhotoAuthorityResult> {
  const { playerId, userId, teamJoinCode } = params;

  // 1. Fetch player with explicit deletedAt: null
  const player = await db.player.findFirst({
    where: {
      id: playerId,
      deletedAt: null,
    },
    select: {
      id: true,
      userId: true,
      isClaimed: true,
      name: true,
      isMinor: true,
      hidePhotoPublicly: true,
      photoUrl: true,
    },
  });

  if (!player) {
    return {
      authorized: false,
      status: 404,
      error: "খেলোয়াড় খুঁজে পাওয়া যায়নি",
      code: "PLAYER_NOT_FOUND",
    };
  }

  // 2. Self-ownership check
  if (userId && player.userId && player.userId === userId) {
    return {
      authorized: true,
      player,
      reason: "SELF",
    };
  }

  // 3. Tournament Staff authority check
  if (userId) {
    const staffEnrollment = await db.squadMember.findFirst({
      where: {
        playerId,
        isActive: true,
        team: { deletedAt: null },
        tournament: {
          deletedAt: null,
          staff: {
            some: {
              userId,
              isActive: true,
              role: { in: [StaffRole.OWNER, StaffRole.SCORER] },
            },
          },
        },
      },
      select: { id: true },
    });

    if (staffEnrollment) {
      return {
        authorized: true,
        player,
        reason: "STAFF",
      };
    }
  }

  // 4. Team Captain or Onboarding joinCode check
  // Security: joinCode authority is ONLY allowed when !team.squadLocked && !player.isClaimed
  if (teamJoinCode && !player.isClaimed) {
    const teamEnrollment = await db.squadMember.findFirst({
      where: {
        playerId,
        isActive: true,
        team: {
          joinCode: teamJoinCode,
          deletedAt: null,
          squadLocked: false,
        },
        tournament: {
          deletedAt: null,
        },
      },
      select: { id: true },
    });

    if (teamEnrollment) {
      return {
        authorized: true,
        player,
        reason: "CAPTAIN_OR_JOIN",
      };
    }
  }

  // 5. Team Captain user check (when user is captain of a squad containing player)
  if (userId) {
    const captainSquad = await db.squadMember.findFirst({
      where: {
        player: {
          userId,
          deletedAt: null,
        },
        isCaptain: true,
        isActive: true,
        team: {
          deletedAt: null,
          squad: {
            some: {
              playerId,
              isActive: true,
            },
          },
        },
        tournament: { deletedAt: null },
      },
      select: { id: true },
    });

    if (captainSquad) {
      return {
        authorized: true,
        player,
        reason: "CAPTAIN_OR_JOIN",
      };
    }
  }

  // 6. Deny if neither authenticated nor authorized
  if (!userId && !teamJoinCode) {
    return {
      authorized: false,
      status: 401,
      error: bn.auth.loginRequired,
      code: "UNAUTHENTICATED",
    };
  }

  return {
    authorized: false,
    status: 403,
    error: bn.photoUpload.authorityError,
    code: "UNAUTHORIZED_PHOTO_UPDATE",
  };
}

export interface PlayerPhotoPresignParams {
  playerId: string;
  contentType: AllowedPhotoMimeType | (string & {});
  fileSize: number;
  userId?: string | null;
  teamJoinCode?: string | null;
}

export interface PlayerPhotoPresignSuccess {
  success: true;
  uploadUrl: string;
  publicUrl: string;
  key: string;
  expiresIn: number;
}

export interface PlayerPhotoPresignFailure {
  success: false;
  status: 400 | 401 | 403 | 404 | 500;
  error: string;
  code: string;
}

export type PlayerPhotoPresignResult =
  | PlayerPhotoPresignSuccess
  | PlayerPhotoPresignFailure;

/**
 * Generates an authenticated Cloudflare R2 presigned PUT URL for a player avatar.
 */
export async function handlePlayerPhotoPresign(
  params: PlayerPhotoPresignParams
): Promise<PlayerPhotoPresignResult> {
  const { playerId, contentType, fileSize, userId, teamJoinCode } = params;

  // 1. Strict MIME type validation
  if (!ALLOWED_PHOTO_MIME_TYPES.includes(contentType as AllowedPhotoMimeType)) {
    return {
      success: false,
      status: 400,
      error: bn.photoUpload.invalidMimeError,
      code: "INVALID_MIME_TYPE",
    };
  }

  // 2. Strict file size validation (<= 500 KB)
  if (!fileSize || fileSize <= 0 || fileSize > MAX_PHOTO_UPLOAD_BYTES) {
    return {
      success: false,
      status: 400,
      error: bn.photoUpload.uploadSizeTooLargeError,
      code: "FILE_TOO_LARGE",
    };
  }

  // 3. Authority check
  const authority = await checkPlayerPhotoAuthority({
    playerId,
    userId,
    teamJoinCode,
  });

  if (!authority.authorized || !authority.player) {
    return {
      success: false,
      status: authority.status || 403,
      error: authority.error || bn.photoUpload.authorityError,
      code: authority.code || "UNAUTHORIZED",
    };
  }

  // 4. Generate versioned/timestamped storage key
  const ext = contentType === "image/jpeg" ? "jpg" : contentType === "image/png" ? "png" : "webp";
  const key = `players/${playerId}/avatar-${Date.now()}.${ext}`;

  // 5. Create presigned PUT upload URL with signed ContentLength
  const presigned = await createPresignedUploadUrl({
    key,
    contentType,
    contentLength: fileSize,
    expiresInSeconds: 300,
  });

  return {
    success: true,
    uploadUrl: presigned.uploadUrl,
    publicUrl: presigned.publicUrl,
    key: presigned.key,
    expiresIn: presigned.expiresIn,
  };
}

export interface SavePlayerPhotoParams {
  playerId: string;
  photoUrl?: string | null;
  userId?: string | null;
  teamJoinCode?: string | null;
}

export interface SavePlayerPhotoSuccess {
  success: true;
  player: {
    id: string;
    name: string;
    khelaghorId: string;
    photoUrl: string | null;
    isMinor: boolean;
    hidePhotoPublicly: boolean;
  };
}

export type SavePlayerPhotoResult =
  | SavePlayerPhotoSuccess
  | PlayerPhotoPresignFailure;

/**
 * Persists an uploaded R2 avatar CDN URL to Player.photoUrl in the database.
 *
 * CHILD PROTECTION INVARIANT:
 * If player.isMinor is true, hidePhotoPublicly MUST be maintained as true.
 * Soft-delete safe: where includes deletedAt: null.
 */
export async function handleSavePlayerPhoto(
  params: SavePlayerPhotoParams
): Promise<SavePlayerPhotoResult> {
  const { playerId, photoUrl, userId, teamJoinCode } = params;

  // 1. Authority check
  const authority = await checkPlayerPhotoAuthority({
    playerId,
    userId,
    teamJoinCode,
  });

  if (!authority.authorized || !authority.player) {
    return {
      success: false,
      status: authority.status || 403,
      error: authority.error || bn.photoUpload.authorityError,
      code: authority.code || "UNAUTHORIZED",
    };
  }

  // 2. Validate photo URL scope and confirm the uploaded object's stored metadata.
  if (photoUrl !== null && photoUrl !== undefined) {
    if (!isValidScopedR2Url(photoUrl, `players/${playerId}/`)) {
      return {
        success: false,
        status: 400,
        error: "সঠিক ছবির URL দিন",
        code: "INVALID_PHOTO_URL",
      };
    }

    const key = photoUrl.slice(photoUrl.indexOf(`players/${playerId}/`));
    const extension = key.split(".").pop()?.toLowerCase();
    const expectedContentType =
      extension === "jpg" || extension === "jpeg"
        ? "image/jpeg"
        : extension === "png"
          ? "image/png"
          : extension === "webp"
            ? "image/webp"
            : null;
    if (
      !expectedContentType ||
      !(await verifyUploadedObjectMetadata(key, { contentType: expectedContentType }))
    ) {
      return {
        success: false,
        status: 400,
        error: "আপলোড করা ছবির ধরন বা সাইজ যাচাই করা যায়নি",
        code: "UPLOADED_OBJECT_INVALID",
      };
    }
  }

  // 3. Child Protection Guard:
  // If player is a minor, always enforce hidePhotoPublicly = true
  const isMinor = authority.player.isMinor;
  const hidePhotoPublicly = isMinor ? true : authority.player.hidePhotoPublicly;

  // Clean up superseded R2 player avatar if replacing with a different URL or removing
  const oldPhotoUrl = authority.player.photoUrl;
  const newPhotoUrl = photoUrl ?? null;
  if (oldPhotoUrl && oldPhotoUrl !== newPhotoUrl) {
    void deleteR2AssetByUrl(oldPhotoUrl);
  }

  // 4. Update player in database with explicit deletedAt: null check
  const updatedPlayer = await db.player.update({
    where: {
      id: playerId,
      deletedAt: null,
    },
    data: {
      photoUrl: photoUrl ?? null,
      hidePhotoPublicly,
    },
    select: {
      id: true,
      name: true,
      khelaghorId: true,
      photoUrl: true,
      isMinor: true,
      hidePhotoPublicly: true,
    },
  });

  return {
    success: true,
    player: updatedPlayer,
  };
}

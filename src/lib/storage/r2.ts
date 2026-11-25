import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || "khelaghor-media";
export const R2_PUBLIC_BASE_URL = (
  process.env.R2_PUBLIC_BASE_URL || "https://pub-93d81a45e72a4995aaa546d1a459a40a.r2.dev"
).replace(/\/+$/, "");

let _r2Client: S3Client | null = null;

/**
 * Returns a configured S3-compatible client for Cloudflare R2.
 * Lazy getter ensures latest environment variables are evaluated.
 */
export function getR2Client(): S3Client {
  const accountId = process.env.R2_ACCOUNT_ID || "ce238720cbdfc30c8a64671eaaa2eb72";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID || "mock-key";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || "mock-secret";
  const endpoint = process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`;

  if (_r2Client && process.env.NODE_ENV !== "test") {
    return _r2Client;
  }

  _r2Client = new S3Client({
    region: "auto",
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  return _r2Client;
}

/**
 * Singleton Cloudflare R2 S3-compatible client.
 */
export const r2Client = getR2Client();

/**
 * Builds versioned match result card key:
 * `og/t/{tournamentId}/m/{matchId}-v{version}.webp`
 */
export function getMatchCardKey(
  tournamentId: string,
  matchId: string,
  version: number = 1
): string {
  return `og/t/${tournamentId}/m/${matchId}-v${version}.webp`;
}

/**
 * Builds versioned tournament banner key:
 * `og/t/{tournamentId}/banner-v{version}.webp`
 */
export function getTournamentBannerKey(
  tournamentId: string,
  version: number = 1
): string {
  return `og/t/${tournamentId}/banner-v${version}.webp`;
}

/**
 * Builds versioned player avatar key:
 * `players/{playerId}/avatar-v{version}.webp`
 */
export function getPlayerAvatarKey(
  playerId: string,
  version: number = 1
): string {
  return `players/${playerId}/avatar-v${version}.webp`;
}

/**
 * Resolves a storage key to its public CDN URL.
 */
export function getPublicR2Url(key: string): string {
  if (!key) return "";
  if (key.startsWith("http://") || key.startsWith("https://")) {
    return key;
  }
  const cleanKey = key.replace(/^\/+/, "");
  return `${R2_PUBLIC_BASE_URL}/${cleanKey}`;
}

/**
 * Default fallback OG image when a tournament or match has no custom uploaded card.
 */
export function getFallbackOgImageUrl(): string {
  return "/og-fallback.webp";
}

export const MAX_UPLOAD_SIZE_BYTES = 500 * 1024; // 500 KB limit for direct R2 uploads

export interface PresignedUploadOptions {
  key: string;
  contentType?: string;
  contentLength?: number;
  expiresInSeconds?: number;
}

export interface PresignedUploadResult {
  uploadUrl: string;
  publicUrl: string;
  key: string;
  expiresIn: number;
}

/**
 * Generates an authenticated presigned PUT URL for client-side direct uploads.
 * Presigned URL expires after 5 minutes by default.
 * Enforces ContentLength server-side on R2 when specified.
 */
export async function createPresignedUploadUrl(
  options: PresignedUploadOptions,
  client: S3Client = getR2Client()
): Promise<PresignedUploadResult> {
  const {
    key,
    contentType = "image/webp",
    contentLength,
    expiresInSeconds = 300,
  } = options;

  if (contentLength !== undefined) {
    if (contentLength <= 0 || contentLength > MAX_UPLOAD_SIZE_BYTES) {
      throw new Error(
        `Invalid contentLength: must be between 1 and ${MAX_UPLOAD_SIZE_BYTES} bytes`
      );
    }
  }

  const bucketName = process.env.R2_BUCKET_NAME || R2_BUCKET_NAME;

  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
    ContentType: contentType,
    ...(contentLength !== undefined ? { ContentLength: contentLength } : {}),
  });

  const uploadUrl = await getSignedUrl(client, command, {
    expiresIn: expiresInSeconds,
  });

  return {
    uploadUrl,
    publicUrl: getPublicR2Url(key),
    key,
    expiresIn: expiresInSeconds,
  };
}

/**
 * Direct buffer upload to R2 (used in test suites or server-side workflows).
 */
export async function uploadBufferToR2(
  key: string,
  buffer: Buffer,
  contentType: string = "image/webp",
  client: S3Client = getR2Client()
): Promise<{ key: string; publicUrl: string }> {
  const bucketName = process.env.R2_BUCKET_NAME || R2_BUCKET_NAME;
  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
    Body: buffer,
    ContentType: contentType,
  });

  await client.send(command);

  return {
    key,
    publicUrl: getPublicR2Url(key),
  };
}

/**
 * Deletes an object from Cloudflare R2 (used for cleanup and testing).
 */
export async function deleteObjectFromR2(
  key: string,
  client: S3Client = getR2Client()
): Promise<void> {
  const bucketName = process.env.R2_BUCKET_NAME || R2_BUCKET_NAME;
  const command = new DeleteObjectCommand({
    Bucket: bucketName,
    Key: key,
  });
  await client.send(command);
}

/**
 * Safely extracts an R2 object key from a full CDN URL or relative path.
 * Only returns keys within allowed namespaces: `og/` and `players/`.
 */
export function extractR2KeyFromUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  try {
    let pathname = url;
    if (url.startsWith("http://") || url.startsWith("https://")) {
      const parsed = new URL(url);
      pathname = parsed.pathname;
    }
    const cleanKey = pathname.replace(/^\/+/, "");
    if (cleanKey.startsWith("og/") || cleanKey.startsWith("players/")) {
      return cleanKey;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Safely cleans up a superseded R2 asset by URL.
 * Non-blocking: ignores errors if key does not exist or client fails.
 */
export async function deleteR2AssetByUrl(
  url: string | null | undefined,
  client: S3Client = getR2Client()
): Promise<boolean> {
  const key = extractR2KeyFromUrl(url);
  if (!key) return false;
  try {
    await deleteObjectFromR2(key, client);
    return true;
  } catch {
    return false;
  }
}


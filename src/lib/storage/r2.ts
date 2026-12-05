import { S3Client, PutObjectCommand, DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || "khelaghor-media";

/**
 * Returns the configured R2 public base URL (without trailing slashes).
 * Fails closed in production if R2_PUBLIC_BASE_URL is missing.
 */
export function getR2PublicBaseUrl(): string {
  const configured = process.env.R2_PUBLIC_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Missing required R2_PUBLIC_BASE_URL environment variable in production");
  }
  return "https://r2.khelaghor.local";
}

let _r2Client: S3Client | null = null;

/**
 * Returns a configured S3-compatible client for Cloudflare R2.
 * Lazy getter ensures latest environment variables are evaluated.
 * Fails closed in production if required R2 credentials/endpoint are missing.
 */
export function getR2Client(): S3Client {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const endpoint =
    process.env.R2_ENDPOINT?.trim() ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : undefined);

  if (process.env.NODE_ENV === "production") {
    if (!accessKeyId || !secretAccessKey || !endpoint) {
      throw new Error(
        "Missing required Cloudflare R2 environment variables in production (R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_ACCOUNT_ID or R2_ENDPOINT)"
      );
    }
    // Ensure public base URL is also configured in production
    getR2PublicBaseUrl();
  }

  if (_r2Client && process.env.NODE_ENV !== "test") {
    return _r2Client;
  }

  _r2Client = new S3Client({
    region: "auto",
    endpoint: endpoint || "https://dev-r2-account.r2.cloudflarestorage.com",
    credentials: {
      accessKeyId: accessKeyId || "dev-access-key",
      secretAccessKey: secretAccessKey || "dev-secret-key",
    },
  });

  return _r2Client;
}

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
  return `${getR2PublicBaseUrl()}/${cleanKey}`;
}

/**
 * Default fallback OG image when a tournament or match has no custom uploaded card.
 */
export function getFallbackOgImageUrl(): string {
  return "/og-fallback.webp";
}

export const MAX_UPLOAD_SIZE_BYTES = 500 * 1024; // 500 KB limit for direct R2 uploads

export interface UploadedObjectMetadata {
  contentType?: string;
  contentLength?: number;
}

/** Verify stored object metadata after a direct client-to-R2 upload. */
export async function verifyUploadedObjectMetadata(
  key: string,
  expected: UploadedObjectMetadata,
  client: S3Client = getR2Client()
): Promise<boolean> {
  try {
    const result = await client.send(
      new HeadObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME || R2_BUCKET_NAME,
        Key: key,
      })
    );
    if (expected.contentType && result.ContentType !== expected.contentType) return false;
    if (
      expected.contentLength !== undefined &&
      result.ContentLength !== expected.contentLength
    ) {
      return false;
    }
    return typeof result.ContentLength === "number" && result.ContentLength > 0 &&
      result.ContentLength <= MAX_UPLOAD_SIZE_BYTES;
  } catch {
    return false;
  }
}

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
 * Validates that a submitted URL belongs to our configured R2 public origin
 * and starts with the expected scoped key prefix (e.g., `players/${playerId}/`).
 * Prevents arbitrary URL injection, path traversal, and cross-tenant deletion.
 */
export function isValidScopedR2Url(
  url: string | null | undefined,
  expectedKeyPrefix: string
): boolean {
  if (!url || typeof url !== "string") return false;
  if (!url.startsWith("http://") && !url.startsWith("https://")) return false;
  try {
    const parsed = new URL(url);
    const baseParsed = new URL(getR2PublicBaseUrl());
    if (parsed.origin !== baseParsed.origin) return false;
    const cleanPath = parsed.pathname.replace(/^\/+/, "");
    if (cleanPath.includes("..") || cleanPath.includes("\\")) return false;
    const cleanPrefix = expectedKeyPrefix.replace(/^\/+/, "");
    return cleanPath.startsWith(cleanPrefix);
  } catch {
    return false;
  }
}

/**
 * Safely extracts an R2 object key from a full CDN URL.
 * Strictly verifies parsed.origin === new URL(getR2PublicBaseUrl()).origin
 * and only returns keys within allowed namespaces: `og/` and `players/`.
 */
export function extractR2KeyFromUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    return null;
  }
  try {
    const parsed = new URL(url);
    const expectedOrigin = new URL(getR2PublicBaseUrl()).origin;
    if (parsed.origin !== expectedOrigin) {
      return null;
    }
    const cleanKey = parsed.pathname.replace(/^\/+/, "");
    if (cleanKey.includes("..") || cleanKey.includes("\\")) {
      return null;
    }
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


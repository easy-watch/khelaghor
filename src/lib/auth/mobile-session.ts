import { randomBytes, createHash } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { SignJWT, jwtVerify } from "jose";
import { db } from "@/lib/db";

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const JWT_ISSUER = "khelaghor-mobile";
const JWT_AUDIENCE = "khelaghor-android";
const googleClient = new OAuth2Client();

function accessSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("Mobile auth requires a 32-character AUTH_SECRET");
  return new TextEncoder().encode(secret);
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function issueRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

async function issueAccessToken(userId: string, sessionId: string): Promise<string> {
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(userId).setIssuer(JWT_ISSUER).setAudience(JWT_AUDIENCE)
    .setIssuedAt().setExpirationTime(`${ACCESS_TTL_SECONDS}s`).sign(accessSecret());
}

export async function createMobileSession(userId: string) {
  const refreshToken = issueRefreshToken();
  const session = await db.mobileSession.create({
    data: { userId, familyId: randomBytes(24).toString("base64url"), refreshTokenHash: hashToken(refreshToken), expiresAt: new Date(Date.now() + REFRESH_TTL_MS) },
    select: { id: true },
  });
  return { accessToken: await issueAccessToken(userId, session.id), refreshToken, expiresIn: ACCESS_TTL_SECONDS };
}

/**
 * Issues a single-use, server-generated nonce that must appear as the `nonce`
 * claim of the Google ID token. Storing only the hash keeps the plain value
 * out of the database; consumption is atomic so a token cannot be replayed.
 */
export async function createMobileAuthNonce() {
  const nonce = randomBytes(32).toString("base64url");
  await db.mobileAuthNonce.create({ data: { nonceHash: hashToken(nonce), expiresAt: new Date(Date.now() + 5 * 60 * 1000) } });
  return nonce;
}

/** Verify Google signature, issuer, expiry and configured web/server audience, then consume the nonce. */
export async function verifyMobileGoogleIdToken(idToken: string, expectedNonce: string) {
  const audience = process.env.MOBILE_GOOGLE_SERVER_CLIENT_ID || process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID;
  if (!audience) throw new Error("MOBILE_GOOGLE_SERVER_CLIENT_ID or AUTH_GOOGLE_ID is required for mobile sign-in");
  const ticket = await googleClient.verifyIdToken({ idToken, audience });
  const payload = ticket.getPayload();
  if (!payload?.sub || !payload.email || payload.email_verified !== true || payload.nonce !== expectedNonce) return null;
  const consumed = await db.mobileAuthNonce.updateMany({
    where: { nonceHash: hashToken(expectedNonce), consumedAt: null, expiresAt: { gt: new Date() } },
    data: { consumedAt: new Date() },
  });
  if (consumed.count !== 1) return null;
  return { googleId: payload.sub, email: payload.email.trim().toLowerCase(), name: payload.name?.trim() || "ক্রিকেটার", image: payload.picture ?? null };
}

/** Match by Google's immutable subject; never link by email alone. */
export async function signInMobileWithGoogle(idToken: string, nonce: string) {
  const identity = await verifyMobileGoogleIdToken(idToken, nonce);
  if (!identity) return { error: "GOOGLE_IDENTITY_INVALID" as const };
  let user = await db.user.findUnique({ where: { googleId: identity.googleId }, select: { id: true, name: true, email: true, avatarUrl: true } });
  if (user) {
    user = await db.user.update({
      where: { id: user.id },
      data: { email: identity.email, name: identity.name, avatarUrl: identity.image },
      select: { id: true, name: true, email: true, avatarUrl: true },
    });
  } else {
    const emailOwner = await db.user.findUnique({ where: { email: identity.email }, select: { id: true, googleId: true } });
    if (emailOwner) return { error: "ACCOUNT_LINK_REQUIRES_WEB_LOGIN" as const };
    user = await db.user.create({
      data: { googleId: identity.googleId, email: identity.email, name: identity.name, avatarUrl: identity.image },
      select: { id: true, name: true, email: true, avatarUrl: true },
    });
  }
  return { user, ...await createMobileSession(user.id) };
}

export async function authenticateMobileAccessSession(token: string) {
  try {
    const { payload } = await jwtVerify(token, accessSecret(), { issuer: JWT_ISSUER, audience: JWT_AUDIENCE, algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || typeof payload.sid !== "string") return null;
    const session = await db.mobileSession.findFirst({
      where: { id: payload.sid, userId: payload.sub, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userId: true },
    });
    return session ? { userId: session.userId, sessionId: session.id } : null;
  } catch {
    return null;
  }
}

export async function authenticateMobileAccessToken(token: string) {
  return (await authenticateMobileAccessSession(token))?.userId ?? null;
}

export async function rotateMobileRefreshToken(refreshToken: string) {
  if (!refreshToken || refreshToken.length > 256) return { error: "INVALID_REFRESH_TOKEN" as const };
  const tokenHash = hashToken(refreshToken);
  const existing = await db.mobileSession.findUnique({
    where: { refreshTokenHash: tokenHash },
    select: { id: true, userId: true, familyId: true, expiresAt: true, revokedAt: true },
  });
  if (!existing) return { error: "INVALID_REFRESH_TOKEN" as const };
  const now = new Date();
  if (existing.revokedAt || existing.expiresAt <= now) {
    if (existing.revokedAt) await db.mobileSession.updateMany({ where: { familyId: existing.familyId, revokedAt: null }, data: { revokedAt: now } });
    return { error: "SESSION_EXPIRED" as const };
  }
  const nextRefresh = issueRefreshToken();
  const nextId = randomBytes(24).toString("base64url");
  const rotated = await db.$transaction(async (tx) => {
    // Compare-and-revoke makes concurrent refreshes single-use; replay revokes the token family.
    const used = await tx.mobileSession.updateMany({
      where: { id: existing.id, refreshTokenHash: tokenHash, revokedAt: null, expiresAt: { gt: now } },
      data: { revokedAt: now },
    });
    if (used.count !== 1) {
      await tx.mobileSession.updateMany({ where: { familyId: existing.familyId, revokedAt: null }, data: { revokedAt: now } });
      return false;
    }
    await tx.mobileSession.create({
      data: { id: nextId, userId: existing.userId, familyId: existing.familyId, refreshTokenHash: hashToken(nextRefresh), expiresAt: existing.expiresAt, lastUsedAt: now },
    });
    return true;
  });
  if (!rotated) return { error: "SESSION_REPLAYED" as const };
  return { accessToken: await issueAccessToken(existing.userId, nextId), refreshToken: nextRefresh, expiresIn: ACCESS_TTL_SECONDS };
}

export async function revokeMobileRefreshToken(refreshToken: string | null) {
  if (!refreshToken || refreshToken.length > 256) return;
  await db.mobileSession.updateMany({
    where: { refreshTokenHash: hashToken(refreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

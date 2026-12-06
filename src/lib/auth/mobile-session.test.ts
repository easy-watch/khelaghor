import { beforeEach, describe, expect, it, vi } from "vitest";

const { verifyIdToken, nonceUpdateMany, userFindUnique, userUpdate, userCreate, sessionCreate, sessionFindFirst } = vi.hoisted(() => ({
  verifyIdToken: vi.fn(), nonceUpdateMany: vi.fn(), userFindUnique: vi.fn(), userUpdate: vi.fn(), userCreate: vi.fn(), sessionCreate: vi.fn(), sessionFindFirst: vi.fn(),
}));
vi.mock("google-auth-library", () => ({ OAuth2Client: class { verifyIdToken = verifyIdToken; } }));
vi.mock("@/lib/db", () => ({ db: {
  user: { findUnique: userFindUnique, update: userUpdate, create: userCreate },
  mobileSession: { create: sessionCreate, findFirst: sessionFindFirst },
  mobileAuthNonce: { updateMany: nonceUpdateMany },
} }));

import { authenticateMobileAccessSession, createMobileSession, signInMobileWithGoogle, verifyMobileGoogleIdToken } from "./mobile-session";

describe("native Google authentication", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("AUTH_SECRET", "a-test-only-secret-with-at-least-thirty-two-characters");
    vi.stubEnv("MOBILE_GOOGLE_SERVER_CLIENT_ID", "server-client-id.apps.googleusercontent.com");
  });

  it("verifies using server audience and normalizes only verified Google identity", async () => {
    nonceUpdateMany.mockResolvedValueOnce({ count: 1 });
    verifyIdToken.mockResolvedValueOnce({ getPayload: () => ({ sub: "google-sub", email: " Owner@Example.test ", email_verified: true, nonce: "one-time-nonce", name: "Owner" }) });
    await expect(verifyMobileGoogleIdToken("google-token", "one-time-nonce")).resolves.toEqual({ googleId: "google-sub", email: "owner@example.test", name: "Owner", image: null });
    expect(verifyIdToken).toHaveBeenCalledWith({ idToken: "google-token", audience: "server-client-id.apps.googleusercontent.com" });
  });

  it("does not link a different Google subject based only on a matching email", async () => {
    nonceUpdateMany.mockResolvedValueOnce({ count: 1 });
    verifyIdToken.mockResolvedValueOnce({ getPayload: () => ({ sub: "attacker-sub", email: "owner@example.test", email_verified: true, nonce: "once" }) });
    userFindUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "existing-user", googleId: "original-google-sub" });
    await expect(signInMobileWithGoogle("token", "once")).resolves.toEqual({ error: "ACCOUNT_LINK_REQUIRES_WEB_LOGIN" });
    expect(userCreate).not.toHaveBeenCalled();
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it("rejects unverified email and never creates a user/session", async () => {
    verifyIdToken.mockResolvedValueOnce({ getPayload: () => ({ sub: "google-sub", email: "owner@example.test", email_verified: false, nonce: "once" }) });
    await expect(signInMobileWithGoogle("token", "once")).resolves.toEqual({ error: "GOOGLE_IDENTITY_INVALID" });
    expect(userFindUnique).not.toHaveBeenCalled();
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it("binds a web-session credential to an active mobile session so revocation invalidates it", async () => {
    sessionCreate.mockResolvedValueOnce({ id: "mobile-session-1" });
    const issued = await createMobileSession("user-1");
    sessionFindFirst.mockResolvedValueOnce({ id: "mobile-session-1", userId: "user-1" });

    await expect(authenticateMobileAccessSession(issued.accessToken)).resolves.toEqual({
      userId: "user-1",
      sessionId: "mobile-session-1",
    });
    expect(sessionFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        id: "mobile-session-1",
        userId: "user-1",
        revokedAt: null,
      }),
    }));

    sessionFindFirst.mockResolvedValueOnce(null);
    await expect(authenticateMobileAccessSession(issued.accessToken)).resolves.toBeNull();
  });
});

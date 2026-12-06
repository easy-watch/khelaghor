import { NextRequest } from "next/server";
import { decode } from "next-auth/jwt";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { authenticateMobileAccessSession, userFindUnique, reportApiError } = vi.hoisted(() => ({
  authenticateMobileAccessSession: vi.fn(),
  userFindUnique: vi.fn(),
  reportApiError: vi.fn(),
}));

vi.mock("@/lib/auth/mobile-session", () => ({ authenticateMobileAccessSession }));
vi.mock("@/lib/db", () => ({ db: { user: { findUnique: userFindUnique } } }));
vi.mock("@/lib/observability/api-error", () => ({ reportApiError }));

import { POST } from "./route";

const secret = "test-auth-secret-that-is-at-least-32-characters";

describe("mobile website session endpoint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("AUTH_SECRET", secret);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("rejects requests without an authenticated mobile bearer token", async () => {
    const response = await POST(new NextRequest("https://app.example/api/mobile/auth/web-session", { method: "POST" }));

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(userFindUnique).not.toHaveBeenCalled();
  });

  it("does not issue a cookie for an invalid mobile access token", async () => {
    authenticateMobileAccessSession.mockResolvedValueOnce(null);
    const response = await POST(new NextRequest("https://app.example/api/mobile/auth/web-session", {
      method: "POST",
      headers: { authorization: "Bearer invalid-mobile-token" },
    }));

    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(userFindUnique).not.toHaveBeenCalled();
  });

  it("sets a secure Auth.js session cookie for the verified user without returning the cookie value in JSON", async () => {
    authenticateMobileAccessSession.mockResolvedValueOnce({ userId: "user-1", sessionId: "mobile-session-1" });
    userFindUnique.mockResolvedValueOnce({
      id: "user-1",
      name: "Organizer",
      email: "organizer@example.test",
      avatarUrl: "https://images.example.test/avatar.png",
    });

    const response = await POST(new NextRequest("https://app.example/api/mobile/auth/web-session", {
      method: "POST",
      headers: { authorization: "Bearer mobile-access-token" },
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("private");
    expect(response.headers.get("cache-control")).toContain("no-store");
    const cookie = response.headers.get("set-cookie");
    expect(cookie).toContain("__Secure-authjs.session-token=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    const cookieValue = cookie!.split(";")[0]!.split("=").slice(1).join("=");
    const token = await decode({
      token: cookieValue,
      secret,
      salt: "__Secure-authjs.session-token",
    });
    expect(token).toMatchObject({
      sub: "user-1",
      id: "user-1",
      userId: "user-1",
      mobileSessionId: "mobile-session-1",
      name: "Organizer",
      email: "organizer@example.test",
      picture: "https://images.example.test/avatar.png",
    });
    expect(await response.json()).toEqual({ ok: true });
  });

  it("does not issue a cookie for a missing user record", async () => {
    authenticateMobileAccessSession.mockResolvedValueOnce({ userId: "deleted-user", sessionId: "mobile-session-1" });
    userFindUnique.mockResolvedValueOnce(null);

    const response = await POST(new NextRequest("https://app.example/api/mobile/auth/web-session", {
      method: "POST",
      headers: { authorization: "Bearer mobile-access-token" },
    }));

    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});

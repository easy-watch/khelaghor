import { describe, it, expect, vi, afterEach } from "vitest";
import { getAuthSecret, getGoogleCredentials } from "@/lib/auth/auth-env";
import { GET as healthGet } from "@/app/api/health/route";
import { db } from "@/lib/db";
import { hashScorerSecret, ScorerPinError } from "@/lib/auth/scorer-pin-service";
import BanglaCardSpikePage from "@/app/spike/bangla-card/page";

describe("Batch A Pre-Launch Hardening", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it("getAuthSecret and getGoogleCredentials throw in production when missing and never fall back to mock-google-client-id", () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.AUTH_SECRET;
    delete process.env.NEXTAUTH_SECRET;
    delete process.env.AUTH_GOOGLE_ID;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.AUTH_GOOGLE_SECRET;
    delete process.env.GOOGLE_CLIENT_SECRET;

    expect(() => getAuthSecret()).toThrow();
    expect(() => getGoogleCredentials()).toThrow();

    vi.stubEnv("NODE_ENV", "development");
    const devCreds = getGoogleCredentials();
    expect(devCreds.clientId).not.toBe("mock-google-client-id");
    expect(devCreds.clientSecret).not.toBe("mock-google-client-secret");
  });

  it("health endpoint masks raw error.message in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(db, "$queryRaw").mockRejectedValueOnce(
      new Error("FATAL: password authentication failed for user neondb_owner")
    );
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await healthGet();
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.error).toBe("Service unavailable");
    expect(json.error).not.toContain("neondb_owner");
    expect(consoleSpy).toHaveBeenCalled();
  });

  it("scorer-pin-service CONFIG_ERROR returns HTTP 500 instead of 400", () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.SCORER_PIN_SECRET;
    delete process.env.AUTH_SECRET;
    delete process.env.NEXTAUTH_SECRET;

    let caught: unknown;
    try {
      hashScorerSecret("123456", "tourney-1", "pin");
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ScorerPinError);
    expect((caught as ScorerPinError).code).toBe("CONFIG_ERROR");
    expect((caught as ScorerPinError).status).toBe(500);
  });

  it("blocks /spike/bangla-card with notFound() in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => BanglaCardSpikePage()).toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });
});

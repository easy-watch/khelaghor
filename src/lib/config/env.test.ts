import { describe, expect, it } from "vitest";
import {
  assertProductionEnv,
  shouldValidateProductionEnv,
  validateProductionEnv,
} from "./env";

const validProductionEnv = {
  DATABASE_URL: "postgresql://user:password@db.example.test/app",
  PHONE_HMAC_SECRET: "p".repeat(64),
  CLAIM_CODE_SECRET: "c".repeat(64),
  SCORER_PIN_SECRET: "s".repeat(64),
  CRON_SECRET: "r".repeat(64),
  NEXT_PUBLIC_APP_URL: "https://khelaghor.example",
  AUTH_SECRET: "a".repeat(64),
  AUTH_GOOGLE_ID: "oauth-client-id",
  AUTH_GOOGLE_SECRET: "oauth-client-secret",
  FOUNDER_EMAILS: "founder@example.test",
  R2_ACCOUNT_ID: "account-id",
  R2_ACCESS_KEY_ID: "access-key",
  R2_SECRET_ACCESS_KEY: "secret-key",
  R2_BUCKET_NAME: "media",
  R2_PUBLIC_BASE_URL: "https://media.example.test",
  SENTRY_DSN: "https://public@o0.ingest.sentry.io/0",
  SENTRY_ORG: "khelaghor",
  SENTRY_PROJECT: "web",
};

describe("production environment validation", () => {
  it("accepts a complete production configuration", () => {
    expect(() => validateProductionEnv(validProductionEnv)).not.toThrow();
  });

  it("reports missing variables without echoing secret values", () => {
    expect(() => validateProductionEnv({})).toThrow(/DATABASE_URL/);
    const missingAllowlist: Record<string, string | undefined> = {
      ...validProductionEnv,
    };
    delete missingAllowlist.FOUNDER_EMAILS;
    const secret = "sensitive-value-".repeat(3);
    expect(() =>
      validateProductionEnv({ ...missingAllowlist, AUTH_SECRET: secret })
    ).toThrow(/FOUNDER_EMAILS/);
    try {
      validateProductionEnv({ ...missingAllowlist, AUTH_SECRET: secret });
    } catch (error) {
      expect((error as Error).message).not.toContain(secret);
    }
  });

  it("supports Auth.js aliases and an R2 endpoint", () => {
    const {
      AUTH_SECRET,
      AUTH_GOOGLE_ID,
      AUTH_GOOGLE_SECRET,
      R2_ACCOUNT_ID,
      ...env
    } = validProductionEnv;
    expect(R2_ACCOUNT_ID).toBe("account-id");
    expect(() =>
      validateProductionEnv({
        ...env,
        NEXTAUTH_SECRET: AUTH_SECRET,
        GOOGLE_CLIENT_ID: AUTH_GOOGLE_ID,
        GOOGLE_CLIENT_SECRET: AUTH_GOOGLE_SECRET,
        R2_ENDPOINT: "https://account.r2.cloudflarestorage.com",
      })
    ).not.toThrow();
  });

  it("accepts configured Android App Links fingerprints and rejects malformed values", () => {
    const fingerprint = "AA:".repeat(31) + "AA";
    expect(() =>
      validateProductionEnv({
        ...validProductionEnv,
        ANDROID_APP_LINK_SHA256_CERTS: `${fingerprint},${fingerprint}`,
      })
    ).not.toThrow();
    expect(() =>
      validateProductionEnv({
        ...validProductionEnv,
        ANDROID_APP_LINK_SHA256_CERTS: "not-a-certificate-fingerprint",
      })
    ).toThrow(/ANDROID_APP_LINK_SHA256_CERTS/);
  });

  it("validates only production runtime, not builds, dev, or explicit skips", () => {
    expect(shouldValidateProductionEnv({ NODE_ENV: "production" })).toBe(true);
    expect(
      shouldValidateProductionEnv({
        NODE_ENV: "production",
        NEXT_PHASE: "phase-production-build",
      })
    ).toBe(false);
    expect(shouldValidateProductionEnv({ NODE_ENV: "development" })).toBe(false);
    expect(
      shouldValidateProductionEnv({ NODE_ENV: "production", SKIP_ENV_VALIDATION: "1" })
    ).toBe(false);
    expect(() =>
      assertProductionEnv({ NODE_ENV: "production", NEXT_PHASE: "phase-production-build" })
    ).not.toThrow();
  });
});

import { z } from "zod";

/**
 * ==============================================================================
 * CENTRALIZED PRODUCTION ENVIRONMENT VALIDATION
 * ==============================================================================
 *
 * WHY THIS EXISTS:
 * Previously every module read `process.env.*` lazily and only threw on first use
 * (e.g. the first founder page load, the first cron hit, the first scorer PIN).
 * A deploy with a missing/typo'd variable would therefore "succeed" at build time
 * and only fail deep inside a request in production.
 *
 * `assertProductionEnv()` runs once at server startup (from `instrumentation.ts`)
 * and fails fast with a single aggregated, human-readable error listing EVERY
 * missing/invalid variable.
 *
 * SAFETY / ESCAPE HATCHES:
 * - Skipped during `next build` (`NEXT_PHASE === "phase-production-build"`) so CI
 *   builds and static prerendering never fail because of runtime-only secrets.
 * - Skipped outside production (dev / test).
 * - Can be bypassed explicitly with `SKIP_ENV_VALIDATION=1` (e.g. debugging).
 *
 * This module ONLY validates presence/format. It never rewrites `process.env`,
 * so existing lazy helpers (auth-env.ts, r2.ts, scorer-pin-service.ts, ...) keep
 * working unchanged and continue to fail closed on their own.
 */

const nonEmpty = z.string().trim().min(1, "must not be empty");

const urlString = z
  .string()
  .trim()
  .refine(
    (value) => {
      try {
        new URL(value);
        return true;
      } catch {
        return false;
      }
    },
    { message: "must be a valid absolute URL (e.g. https://example.com)" }
  );

const secretMin32 = z
  .string()
  .trim()
  .min(32, "must be at least 32 characters (generate with `openssl rand -hex 32`)");

const R2_NAMESPACE_KEYS = ["R2_ACCOUNT_ID", "R2_ENDPOINT"] as const;
type EnvironmentInput = Record<string, string | undefined>;

const environmentSchema = z
  .object({
    DATABASE_URL: urlString.optional(),
    PHONE_HMAC_SECRET: secretMin32.optional(),
    CLAIM_CODE_SECRET: secretMin32.optional(),
    SCORER_PIN_SECRET: secretMin32.optional(),
    CRON_SECRET: secretMin32.optional(),
    NEXT_PUBLIC_APP_URL: urlString.optional(),
    AUTH_SECRET: secretMin32.optional(),
    NEXTAUTH_SECRET: secretMin32.optional(),
    AUTH_GOOGLE_ID: nonEmpty.optional(),
    MOBILE_GOOGLE_SERVER_CLIENT_ID: nonEmpty.optional(),
    ANDROID_APP_LINK_SHA256_CERTS: z.string().trim().refine(
      (value) => value.split(",").every((fingerprint) => /^(?:[A-Fa-f0-9]{2}:){31}[A-Fa-f0-9]{2}$/.test(fingerprint.trim())),
      "must be a comma-separated list of SHA-256 certificate fingerprints",
    ).optional(),
    GOOGLE_CLIENT_ID: nonEmpty.optional(),
    AUTH_GOOGLE_SECRET: nonEmpty.optional(),
    GOOGLE_CLIENT_SECRET: nonEmpty.optional(),
    FOUNDER_EMAILS: nonEmpty.optional(),
    ADMIN_EMAILS: nonEmpty.optional(),
    R2_ACCOUNT_ID: nonEmpty.optional(),
    R2_ENDPOINT: urlString.optional(),
    R2_ACCESS_KEY_ID: nonEmpty.optional(),
    R2_SECRET_ACCESS_KEY: nonEmpty.optional(),
    R2_BUCKET_NAME: nonEmpty.optional(),
    R2_PUBLIC_BASE_URL: urlString.optional(),
    SENTRY_DSN: urlString.optional(),
    NEXT_PUBLIC_SENTRY_DSN: urlString.optional(),
    SENTRY_ORG: nonEmpty.optional(),
    SENTRY_PROJECT: nonEmpty.optional(),
  })
  .superRefine((env, ctx) => {
    const requiredKeys = [
      "DATABASE_URL",
      "PHONE_HMAC_SECRET",
      "SCORER_PIN_SECRET",
      "CRON_SECRET",
      "NEXT_PUBLIC_APP_URL",
      "R2_ACCESS_KEY_ID",
      "R2_SECRET_ACCESS_KEY",
      "R2_BUCKET_NAME",
      "R2_PUBLIC_BASE_URL",
      "SENTRY_ORG",
      "SENTRY_PROJECT",
    ] as const;
    for (const key of requiredKeys) {
      if (!env[key]) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "is required in production",
        });
      }
    }
    if (!env.CLAIM_CODE_SECRET && !env.PHONE_HMAC_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["CLAIM_CODE_SECRET"],
        message: "CLAIM_CODE_SECRET or PHONE_HMAC_SECRET must be set",
      });
    }
    if (!env.AUTH_SECRET && !env.NEXTAUTH_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["AUTH_SECRET"],
        message: "AUTH_SECRET or NEXTAUTH_SECRET must be set",
      });
    }
    if (
      !(env.AUTH_GOOGLE_ID || env.GOOGLE_CLIENT_ID) ||
      !(env.AUTH_GOOGLE_SECRET || env.GOOGLE_CLIENT_SECRET)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET"],
        message:
          "Google OAuth credentials are required (AUTH_GOOGLE_ID/AUTH_GOOGLE_SECRET or GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET)",
      });
    }
    if (!env.FOUNDER_EMAILS && !env.ADMIN_EMAILS) {
      ctx.addIssue({
        code: "custom",
        path: ["FOUNDER_EMAILS"],
        message: "FOUNDER_EMAILS or ADMIN_EMAILS must contain the admin allowlist",
      });
    }
    if (!env.R2_ACCOUNT_ID && !env.R2_ENDPOINT) {
      ctx.addIssue({
        code: "custom",
        path: [...R2_NAMESPACE_KEYS],
        message: "R2_ACCOUNT_ID or R2_ENDPOINT must be set",
      });
    }
    if (!env.SENTRY_DSN && !env.NEXT_PUBLIC_SENTRY_DSN) {
      ctx.addIssue({
        code: "custom",
        path: ["SENTRY_DSN"],
        message: "SENTRY_DSN or NEXT_PUBLIC_SENTRY_DSN must be set in production",
      });
    }
  });

/** Validate production runtime configuration without ever printing secret values. */
export function validateProductionEnv(
  env: EnvironmentInput = process.env
): void {
  const result = environmentSchema.safeParse(env);
  if (result.success) return;

  const issues = result.error.issues.map((issue) => {
    const key = issue.path.length ? issue.path.join(" / ") : "Environment";
    return `  - ${key}: ${issue.message}`;
  });

  throw new Error(
    [
      "Khelaghor production environment validation failed.",
      "Set or correct the following variables in the deployment environment:",
      ...issues,
      "See .env.example and docs/06-DEPLOYMENT-GUIDE.md. Do not put production secrets in source control.",
    ].join("\n")
  );
}

/**
 * Next invokes instrumentation during builds as well as at runtime. Validate only
 * on a production Node.js server start, never during build, development, or tests.
 */
export function shouldValidateProductionEnv(
  env: EnvironmentInput = process.env
): boolean {
  return (
    env.NODE_ENV === "production" &&
    env.NEXT_PHASE !== "phase-production-build" &&
    env.SKIP_ENV_VALIDATION !== "1"
  );
}

export function assertProductionEnv(
  env: EnvironmentInput = process.env
): void {
  if (shouldValidateProductionEnv(env)) validateProductionEnv(env);
}

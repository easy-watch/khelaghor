import { defineConfig, devices } from "@playwright/test";
import { assertSafeTestDatabase } from "./src/test/db-guard";

const baseURL = "http://127.0.0.1:3100";
const { isolatedDatabaseUrl } = assertSafeTestDatabase(process.env);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 3100",
    url: `${baseURL}/offline`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NODE_ENV: "production",
      TEST_DATABASE_URL: isolatedDatabaseUrl,
      DATABASE_URL: isolatedDatabaseUrl,
      DIRECT_URL: isolatedDatabaseUrl,
      PHONE_HMAC_SECRET: "playwright-only-phone-secret-not-for-production",
      CLAIM_CODE_SECRET: "playwright-only-claim-secret-not-for-production",
      SCORER_PIN_SECRET: "playwright-only-scorer-secret-not-for-production",
      CRON_SECRET: "playwright-only-cron-secret-not-for-production",
      AUTH_SECRET: "playwright-only-auth-secret-not-for-production",
      AUTH_GOOGLE_ID: "playwright-only-client-id",
      AUTH_GOOGLE_SECRET: "playwright-only-client-secret",
      FOUNDER_EMAILS: "playwright@example.test",
      R2_ACCOUNT_ID: "playwright-account",
      R2_ACCESS_KEY_ID: "playwright-access-key",
      R2_SECRET_ACCESS_KEY: "playwright-secret-key",
      R2_BUCKET_NAME: "playwright-test-bucket",
      R2_PUBLIC_BASE_URL: "https://media.example.test",
      SENTRY_DSN: "https://playwright@example.invalid/1",
      NEXT_PUBLIC_SENTRY_DSN: "https://playwright@example.invalid/1",
      SENTRY_ORG: "playwright",
      SENTRY_PROJECT: "playwright-e2e",
      NEXT_PUBLIC_APP_URL: baseURL,
      AUTH_URL: baseURL,
      NEXTAUTH_URL: baseURL,
    },
  },
});

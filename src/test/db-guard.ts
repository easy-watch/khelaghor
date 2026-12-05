import fs from "fs";
import path from "path";

const PROD_MARKER_REGEX = /(^|[.\-_\/])(prod|production|live)([.\-_\/]|$)/i;

function readEnvFileValue(filePath: string, key: string): string | undefined {
  if (!fs.existsSync(filePath)) return undefined;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const currentKey = line.slice(0, eqIndex).trim();
    if (currentKey !== key) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value;
  }
  return undefined;
}

function isObviousProductionDbUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    const hostAndPath = `${parsed.hostname}${parsed.pathname}`;
    return PROD_MARKER_REGEX.test(hostAndPath);
  } catch {
    return PROD_MARKER_REGEX.test(rawUrl);
  }
}

function getDatabaseIdentity(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
      return null;
    }
    const protocol = "postgresql:";
    const port = url.port || "5432";
    return `${protocol}//${url.hostname.toLowerCase()}:${port}${url.pathname}`;
  } catch {
    return null;
  }
}

function isSameDatabaseUrl(
  left: string | undefined,
  right: string | undefined
): boolean {
  if (!left || !right) return false;
  const leftIdentity = getDatabaseIdentity(left);
  const rightIdentity = getDatabaseIdentity(right);
  return leftIdentity && rightIdentity
    ? leftIdentity === rightIdentity
    : left === right;
}

export interface AssertSafeTestDbOptions {
  envFilePath?: string;
}

/**
 * Requires an isolated test database and prevents Vitest from falling back to
 * application database URLs from the environment or .env.
 */
export function assertSafeTestDatabase(
  env: Record<string, string | undefined>,
  options: AssertSafeTestDbOptions = {}
): { isolatedDatabaseUrl: string } {
  const envFile =
    options.envFilePath ?? path.resolve(process.cwd(), ".env");
  const testDatabaseUrl = (
    env.TEST_DATABASE_URL ??
    readEnvFileValue(envFile, "TEST_DATABASE_URL")
  )?.trim();
  if (!testDatabaseUrl) {
    throw new Error(
      "[TEST_DB_GUARD] TEST_DATABASE_URL is required. Refusing to use DATABASE_URL or DIRECT_URL for tests."
    );
  }

  const allowOverride =
    env.ALLOW_TEST_DB_ON_PROD === "true" || env.ALLOW_TEST_DB_ON_PROD === "1";

  if (
    !allowOverride &&
    (env.VERCEL_ENV === "production" ||
      env.APP_ENV === "production" ||
      env.RAILWAY_ENVIRONMENT === "production" ||
      env.NODE_ENV === "production")
  ) {
    throw new Error(
      "[TEST_DB_GUARD] Refusing to run Vitest while production environment flags are set."
    );
  }

  const databaseUrl = readEnvFileValue(envFile, "DATABASE_URL");
  const directUrl = readEnvFileValue(envFile, "DIRECT_URL");

  if (isObviousProductionDbUrl(testDatabaseUrl)) {
    throw new Error(
      "[TEST_DB_GUARD] TEST_DATABASE_URL points to an obvious production database. Refusing to run tests."
    );
  }

  if (
    isSameDatabaseUrl(testDatabaseUrl, databaseUrl) ||
    isSameDatabaseUrl(testDatabaseUrl, directUrl)
  ) {
    throw new Error(
      "[TEST_DB_GUARD] TEST_DATABASE_URL must be different from DATABASE_URL and DIRECT_URL."
    );
  }

  if (isSameDatabaseUrl(testDatabaseUrl, env.PRODUCTION_DATABASE_URL)) {
    throw new Error(
      "[TEST_DB_GUARD] TEST_DATABASE_URL matches PRODUCTION_DATABASE_URL. Refusing to run tests."
    );
  }

  return { isolatedDatabaseUrl: testDatabaseUrl };
}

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

export interface AssertSafeTestDbOptions {
  envFilePath?: string;
}

/**
 * Guards against accidentally running destructive Vitest DB tests against an
 * obvious production database unless explicitly allowed or isolated via TEST_DATABASE_URL.
 */
export function assertSafeTestDatabase(
  env: Record<string, string | undefined>,
  options: AssertSafeTestDbOptions = {}
): { isolatedDatabaseUrl?: string } {
  const allowOverride =
    env.ALLOW_TEST_DB_ON_PROD === "true" || env.ALLOW_TEST_DB_ON_PROD === "1";

  // Allow the explicit override to bypass environment-marker checks only when a
  // separate test database is supplied. Never let the override fall through to
  // DATABASE_URL/DIRECT_URL, since these can point at production.
  if (allowOverride && env.TEST_DATABASE_URL) {
    if (isObviousProductionDbUrl(env.TEST_DATABASE_URL)) {
      throw new Error(
        "[TEST_DB_GUARD] TEST_DATABASE_URL points to an obvious production database. Refusing to run tests."
      );
    }
    if (
      env.PRODUCTION_DATABASE_URL &&
      env.TEST_DATABASE_URL === env.PRODUCTION_DATABASE_URL
    ) {
      throw new Error(
        "[TEST_DB_GUARD] TEST_DATABASE_URL matches PRODUCTION_DATABASE_URL. Refusing to run tests."
      );
    }
    return { isolatedDatabaseUrl: env.TEST_DATABASE_URL };
  }
  if (allowOverride) {
    throw new Error(
      "[TEST_DB_GUARD] ALLOW_TEST_DB_ON_PROD requires a separate TEST_DATABASE_URL. Refusing to use DATABASE_URL/DIRECT_URL for tests."
    );
  }

  if (
    env.VERCEL_ENV === "production" ||
    env.APP_ENV === "production" ||
    env.RAILWAY_ENVIRONMENT === "production" ||
    env.NODE_ENV === "production"
  ) {
    throw new Error(
      "[TEST_DB_GUARD] Refusing to run Vitest while production environment flags (NODE_ENV/VERCEL_ENV/APP_ENV) are set. Set ALLOW_TEST_DB_ON_PROD=true to override explicitly."
    );
  }

  // If TEST_DATABASE_URL is provided, isolate onto it and still validate it
  if (env.TEST_DATABASE_URL) {
    if (isObviousProductionDbUrl(env.TEST_DATABASE_URL)) {
      throw new Error(
        "[TEST_DB_GUARD] TEST_DATABASE_URL points to an obvious production database. Refusing to run tests."
      );
    }
    if (
      env.PRODUCTION_DATABASE_URL &&
      env.TEST_DATABASE_URL === env.PRODUCTION_DATABASE_URL
    ) {
      throw new Error(
        "[TEST_DB_GUARD] TEST_DATABASE_URL matches PRODUCTION_DATABASE_URL. Refusing to run tests."
      );
    }
    return { isolatedDatabaseUrl: env.TEST_DATABASE_URL };
  }

  const envFile =
    options.envFilePath ?? path.resolve(process.cwd(), ".env");
  const databaseUrl =
    env.DATABASE_URL ?? readEnvFileValue(envFile, "DATABASE_URL");
  const directUrl = env.DIRECT_URL ?? readEnvFileValue(envFile, "DIRECT_URL");

  if (
    env.PRODUCTION_DATABASE_URL &&
    (databaseUrl === env.PRODUCTION_DATABASE_URL ||
      directUrl === env.PRODUCTION_DATABASE_URL)
  ) {
    throw new Error(
      "[TEST_DB_GUARD] DATABASE_URL or DIRECT_URL matches PRODUCTION_DATABASE_URL. Provide TEST_DATABASE_URL or set ALLOW_TEST_DB_ON_PROD=true."
    );
  }

  if (
    isObviousProductionDbUrl(databaseUrl) ||
    isObviousProductionDbUrl(directUrl)
  ) {
    throw new Error(
      "[TEST_DB_GUARD] Refusing to run Vitest against an obvious production database URL (hostname or database name contains prod/production/live). Use TEST_DATABASE_URL for isolation or ALLOW_TEST_DB_ON_PROD=true to override."
    );
  }

  return {};
}

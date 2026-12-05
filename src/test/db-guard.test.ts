import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { assertSafeTestDatabase } from "./db-guard";

function assertSafeTestDatabaseWithoutEnvFile(
  env: Record<string, string | undefined>
) {
  const directory = mkdtempSync(path.join(tmpdir(), "khelaghor-db-guard-"));
  const envFilePath = path.join(directory, ".env");
  writeFileSync(envFilePath, "", "utf8");

  try {
    return assertSafeTestDatabase(env, { envFilePath });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe("Production DB Guard for Tests", () => {
  const localTestUrl =
    "postgresql://postgres:postgres@localhost:5432/khelaghor_test";

  it("requires TEST_DATABASE_URL instead of falling back to DATABASE_URL or DIRECT_URL", () => {
    expect(() =>
      assertSafeTestDatabaseWithoutEnvFile({
        NODE_ENV: "test",
        DATABASE_URL: localTestUrl,
      })
    ).toThrow(/TEST_DATABASE_URL is required/);

    expect(() =>
      assertSafeTestDatabaseWithoutEnvFile({
        NODE_ENV: "test",
        DIRECT_URL: localTestUrl,
      })
    ).toThrow(/TEST_DATABASE_URL is required/);
  });

  it("allows a separate local test database URL", () => {
    const isolated = assertSafeTestDatabase({
      NODE_ENV: "test",
      DATABASE_URL:
        "postgresql://postgres:postgres@localhost:5432/khelaghor_dev",
      DIRECT_URL:
        "postgresql://postgres:postgres@localhost:5432/khelaghor_dev",
      TEST_DATABASE_URL: localTestUrl,
    });

    expect(isolated.isolatedDatabaseUrl).toBe(localTestUrl);
  });

  it("allows explicit process DB URLs to target the isolated local test database", () => {
    const url = "postgresql://postgres:postgres@localhost:5432/khelaghor_dev";

    const isolated = assertSafeTestDatabase({
        NODE_ENV: "test",
        DATABASE_URL: url,
        DIRECT_URL: url,
        TEST_DATABASE_URL: url,
      });

    expect(isolated.isolatedDatabaseUrl).toBe(url);
  });

  it("refuses TEST_DATABASE_URL values marked as production", () => {
    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "test",
        TEST_DATABASE_URL: "postgresql://user:pass@prod-db.neon.tech/neondb",
      })
    ).toThrow(/TEST_DATABASE_URL points to an obvious production database/);

    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "test",
        TEST_DATABASE_URL:
          "postgresql://user:pass@ep-123.neon.tech/khelaghor_production",
      })
    ).toThrow(/TEST_DATABASE_URL points to an obvious production database/);
  });

  it("refuses production flags or matching production database URLs", () => {
    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "production",
        TEST_DATABASE_URL: localTestUrl,
      })
    ).toThrow(/TEST_DB_GUARD/);

    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "test",
        VERCEL_ENV: "production",
        TEST_DATABASE_URL: localTestUrl,
      })
    ).toThrow(/TEST_DB_GUARD/);

    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "test",
        TEST_DATABASE_URL: localTestUrl,
        PRODUCTION_DATABASE_URL: localTestUrl,
      })
    ).toThrow(/matches PRODUCTION_DATABASE_URL/);
  });

  it("rejects a test URL matching DATABASE_URL or DIRECT_URL loaded from .env", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "khelaghor-db-guard-"));
    const envFilePath = path.join(directory, ".env");
    const remoteUrl = "postgresql://user:pass@db.example.test/khelaghor";
    writeFileSync(
      envFilePath,
      `DATABASE_URL="${remoteUrl}"\nDIRECT_URL="${remoteUrl}"\n`,
      "utf8"
    );

    try {
      expect(() =>
        assertSafeTestDatabase(
          {
            NODE_ENV: "test",
            TEST_DATABASE_URL: remoteUrl,
          },
          { envFilePath }
        )
      ).toThrow(/must be different from DATABASE_URL and DIRECT_URL/);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("uses TEST_DATABASE_URL from .env while keeping app database URLs separate", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "khelaghor-db-guard-"));
    const envFilePath = path.join(directory, ".env");
    const testUrl = "postgresql://postgres:postgres@localhost:5432/khelaghor_test";
    const appUrl = "postgresql://user:pass@db.example.test/khelaghor";
    writeFileSync(
      envFilePath,
      `TEST_DATABASE_URL="${testUrl}"\nDATABASE_URL="${appUrl}"\nDIRECT_URL="${appUrl}"\n`,
      "utf8"
    );

    try {
      const isolated = assertSafeTestDatabase(
        { NODE_ENV: "test" },
        { envFilePath }
      );
      expect(isolated.isolatedDatabaseUrl).toBe(testUrl);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("requires an explicit test URL even when an override is set", () => {
    expect(() =>
      assertSafeTestDatabaseWithoutEnvFile({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://user:pass@prod-db.neon.tech/khelaghor_prod",
        ALLOW_TEST_DB_ON_PROD: "true",
      })
    ).toThrow(/TEST_DATABASE_URL is required/);
  });
});

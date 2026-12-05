import { describe, it, expect } from "vitest";
import { assertSafeTestDatabase } from "./db-guard";

describe("Production DB Guard for Tests", () => {
  it("allows local and dev/staging database URLs", () => {
    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "test",
        DATABASE_URL:
          "postgresql://neondb_owner:pass@ep-restless-dawn-bi2g7u5c-pooler.c-5.ap-southeast-1.aws.neon.tech/neondb?sslmode=require",
      })
    ).not.toThrow();

    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/khelaghor_test",
      })
    ).not.toThrow();
  });

  it("refuses obvious production database hostnames or db names", () => {
    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://user:pass@prod-db.neon.tech/neondb",
      })
    ).toThrow(/TEST_DB_GUARD/);

    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://user:pass@ep-123.neon.tech/khelaghor_production",
      })
    ).toThrow(/TEST_DB_GUARD/);

    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "test",
        DIRECT_URL: "postgresql://user:pass@live-primary.db.internal/khelaghor",
      })
    ).toThrow(/TEST_DB_GUARD/);
  });

  it("refuses when production environment flags or matching PRODUCTION_DATABASE_URL are set", () => {
    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/khelaghor_test",
      })
    ).toThrow(/TEST_DB_GUARD/);

    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "test",
        VERCEL_ENV: "production",
        DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/khelaghor_test",
      })
    ).toThrow(/TEST_DB_GUARD/);

    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://user:pass@ep-123.neon.tech/neondb",
        PRODUCTION_DATABASE_URL: "postgresql://user:pass@ep-123.neon.tech/neondb",
      })
    ).toThrow(/TEST_DB_GUARD/);
  });

  it("allows explicit isolation via TEST_DATABASE_URL or explicit override", () => {
    const isolated = assertSafeTestDatabase({
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://user:pass@prod-db.neon.tech/khelaghor_prod",
      TEST_DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/khelaghor_test",
    });
    expect(isolated.isolatedDatabaseUrl).toBe(
      "postgresql://postgres:postgres@localhost:5432/khelaghor_test"
    );

    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://user:pass@prod-db.neon.tech/khelaghor_prod",
        ALLOW_TEST_DB_ON_PROD: "true",
      })
    ).toThrow(/requires a separate TEST_DATABASE_URL/);

    expect(() =>
      assertSafeTestDatabase({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://user:pass@prod-db.neon.tech/khelaghor_prod",
        ALLOW_TEST_DB_ON_PROD: "true",
        TEST_DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/khelaghor_test",
      })
    ).not.toThrow();
  });
});

import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  SlidingWindowRateLimiter,
  RATE_LIMIT_PRESETS,
} from "./rate-limit";
import { db } from "@/lib/db";

vi.mock("@/lib/db", () => ({
  db: {
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
    rateLimitBucket: { deleteMany: vi.fn() },
  },
}));

describe("SlidingWindowRateLimiter", () => {
  let limiter: SlidingWindowRateLimiter;

  beforeEach(() => {
    limiter = new SlidingWindowRateLimiter();
    vi.useRealTimers();
    vi.mocked(db.$queryRaw).mockReset();
  });

  it("allows requests up to the defined limit within the sliding window", () => {
    const config = { limit: 3, windowMs: 1000 };
    const key = "ip:192.168.1.1";

    const r1 = limiter.check(key, config);
    expect(r1.success).toBe(true);
    expect(r1.remaining).toBe(2);

    const r2 = limiter.check(key, config);
    expect(r2.success).toBe(true);
    expect(r2.remaining).toBe(1);

    const r3 = limiter.check(key, config);
    expect(r3.success).toBe(true);
    expect(r3.remaining).toBe(0);

    // 4th request exceeds limit
    const r4 = limiter.check(key, config);
    expect(r4.success).toBe(false);
    expect(r4.remaining).toBe(0);
    expect(r4.headers["Retry-After"]).toBeDefined();
    expect(parseInt(r4.headers["Retry-After"], 10)).toBeGreaterThan(0);
  });

  it("isolates rate limits per identifier key", () => {
    const config = { limit: 2, windowMs: 1000 };
    const keyA = "user:alice";
    const keyB = "user:bob";

    limiter.check(keyA, config);
    limiter.check(keyA, config);
    const rA3 = limiter.check(keyA, config);
    expect(rA3.success).toBe(false);

    // keyB should be unaffected
    const rB1 = limiter.check(keyB, config);
    expect(rB1.success).toBe(true);
    expect(rB1.remaining).toBe(1);
  });

  it("slides window forward and restores capacity after windowMs passes", () => {
    vi.useFakeTimers();
    const config = { limit: 2, windowMs: 5000 };
    const key = "phone:hash123";

    limiter.check(key, config);
    limiter.check(key, config);
    expect(limiter.check(key, config).success).toBe(false);

    // Advance time by 6 seconds (beyond window)
    vi.advanceTimersByTime(6000);

    const afterWait = limiter.check(key, config);
    expect(afterWait.success).toBe(true);
    expect(afterWait.remaining).toBe(1);
  });

  it("fails closed in production when the distributed DB rate limiter is unavailable", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.mocked(db.$queryRaw).mockRejectedValueOnce(new Error("database unavailable"));

    await expect(
      limiter.checkAsync("prod:ip:192.0.2.1", { limit: 1, windowMs: 1000 })
    ).rejects.toThrow("database unavailable");
  });

  it("uses the in-memory limiter only outside production when DB is unavailable", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.mocked(db.$queryRaw).mockRejectedValueOnce(new Error("mock DB unavailable"));

    const result = await limiter.checkAsync("test:ip:192.0.2.1", {
      limit: 1,
      windowMs: 1000,
    });
    expect(result.success).toBe(true);
  });

  it("exposes presets with interview-locked thresholds", () => {
    expect(RATE_LIMIT_PRESETS.PHONE_LOOKUP.limit).toBe(5);
    expect(RATE_LIMIT_PRESETS.PHONE_LOOKUP.windowMs).toBe(10 * 60 * 1000);

    expect(RATE_LIMIT_PRESETS.CAPTAIN_SQUAD_SUBMIT.limit).toBe(10);
    expect(RATE_LIMIT_PRESETS.CAPTAIN_SQUAD_SUBMIT.windowMs).toBe(15 * 60 * 1000);

    expect(RATE_LIMIT_PRESETS.PUBLIC_REGISTRATION.limit).toBe(3);
    expect(RATE_LIMIT_PRESETS.PUBLIC_REGISTRATION.windowMs).toBe(60 * 60 * 1000);
  });
});

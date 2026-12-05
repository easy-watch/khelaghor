import { db } from "@/lib/db";
import { getClientIp, getClientIpFromHeaders } from "@/lib/http/client-ip";
import { reportApiError } from "@/lib/observability/api-error";

export { getClientIp, getClientIpFromHeaders };

/**
 * Sliding-window rate limiter with PostgreSQL RateLimitBucket backing for
 * serverless deployments (Vercel) and safe in-memory LRU fallback for unit tests.
 */

export interface RateLimitConfig {
  /** Maximum number of requests allowed within the window */
  limit: number;
  /** Window duration in milliseconds */
  windowMs: number;
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetMs: number;
  headers: Record<string, string>;
}

export interface RateLimiterOptions {
  maxKeys?: number;
  sharedDbInTest?: boolean;
}

let limiterSequence = 0;

export class SlidingWindowRateLimiter {
  private requests: Map<string, number[]> = new Map();
  private lastPrunedAt: number = Date.now();
  private readonly pruneIntervalMs: number = 60_000;
  private readonly maxKeys: number;
  private readonly sharedDbInTest: boolean;
  private readonly instanceId: string;
  private testClearEpoch = 0;
  private keyResetEpochs: Map<string, number> = new Map();

  constructor(options: RateLimiterOptions = {}) {
    this.maxKeys = options.maxKeys ?? 10_000;
    this.sharedDbInTest = options.sharedDbInTest ?? false;
    limiterSequence += 1;
    this.instanceId = `${process.pid}-${limiterSequence}`;
  }

  /**
   * Synchronous in-memory sliding-window check.
   * Uses expired-first pruning + LRU eviction (by most recent activity)
   * so flooding random keys cannot evict actively rate-limited buckets.
   */
  check(key: string, config: RateLimitConfig): RateLimitResult {
    const now = Date.now();
    this.maybePrune(now);

    if (!this.requests.has(key) && this.requests.size >= this.maxKeys) {
      // First purge all expired entries immediately before evicting active keys
      this.pruneExpired(now);
      if (this.requests.size >= this.maxKeys) {
        this.evictLeastRecentlyUsed(now, config.windowMs);
      }
    }

    const windowStart = now - config.windowMs;
    const timestamps = this.requests.get(key) || [];
    const validTimestamps = timestamps.filter((t) => t > windowStart);

    if (validTimestamps.length >= config.limit) {
      const oldestInWindow = validTimestamps[0];
      const resetMs = Math.max(0, oldestInWindow + config.windowMs - now);
      const retryAfterSec = Math.max(1, Math.ceil(resetMs / 1000));

      // Refresh insertion order on access for true LRU semantics
      this.requests.delete(key);
      this.requests.set(key, validTimestamps);

      return {
        success: false,
        limit: config.limit,
        remaining: 0,
        resetMs,
        headers: {
          "X-RateLimit-Limit": config.limit.toString(),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": Math.ceil((now + resetMs) / 1000).toString(),
          "Retry-After": retryAfterSec.toString(),
        },
      };
    }

    validTimestamps.push(now);
    this.requests.delete(key);
    this.requests.set(key, validTimestamps);

    const remaining = config.limit - validTimestamps.length;
    const oldestInWindow = validTimestamps[0];
    const resetMs = Math.max(0, oldestInWindow + config.windowMs - now);

    return {
      success: true,
      limit: config.limit,
      remaining,
      resetMs,
      headers: {
        "X-RateLimit-Limit": config.limit.toString(),
        "X-RateLimit-Remaining": remaining.toString(),
        "X-RateLimit-Reset": Math.ceil((now + resetMs) / 1000).toString(),
      },
    };
  }

  /**
   * Read-only sliding-window check (does NOT increment the counter).
   */
  peek(key: string, config: RateLimitConfig): RateLimitResult {
    const now = Date.now();
    const windowStart = now - config.windowMs;
    const timestamps = this.requests.get(key) || [];
    const validTimestamps = timestamps.filter((t) => t > windowStart);

    if (validTimestamps.length >= config.limit) {
      const oldestInWindow = validTimestamps[0];
      const resetMs = Math.max(0, oldestInWindow + config.windowMs - now);
      const retryAfterSec = Math.max(1, Math.ceil(resetMs / 1000));
      return {
        success: false,
        limit: config.limit,
        remaining: 0,
        resetMs,
        headers: {
          "X-RateLimit-Limit": config.limit.toString(),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": Math.ceil((now + resetMs) / 1000).toString(),
          "Retry-After": retryAfterSec.toString(),
        },
      };
    }

    const remaining = config.limit - validTimestamps.length;
    const oldestInWindow = validTimestamps[0] ?? now;
    const resetMs =
      validTimestamps.length > 0
        ? Math.max(0, oldestInWindow + config.windowMs - now)
        : config.windowMs;

    return {
      success: true,
      limit: config.limit,
      remaining,
      resetMs,
      headers: {
        "X-RateLimit-Limit": config.limit.toString(),
        "X-RateLimit-Remaining": remaining.toString(),
        "X-RateLimit-Reset": Math.ceil((now + resetMs) / 1000).toString(),
      },
    };
  }

  /**
   * Serverless-safe read-only check backed by PostgreSQL RateLimitBucket.
   * Checks whether a key is already rate-limited without incrementing it.
   */
  async peekAsync(key: string, config: RateLimitConfig): Promise<RateLimitResult> {
    const memResult = this.peek(key, config);
    if (!memResult.success) {
      return memResult;
    }

    if (typeof db?.$queryRaw !== "function") {
      if (process.env.NODE_ENV === "production") {
        const error = new Error("Distributed rate limiter is unavailable in production");
        reportApiError(error, { route: "rate-limit.peekAsync" });
        throw error;
      }
      return memResult;
    }

    const dbKey = this.resolveDbKey(key);
    const now = new Date();

    try {
      const rows = await db.$queryRaw<
        Array<{ count: number; expiresAt: Date }>
      >`
        SELECT "count", "expiresAt"
        FROM "RateLimitBucket"
        WHERE "key" = ${dbKey}
        LIMIT 1
      `;

      const row = rows[0];
      if (!row) {
        return memResult;
      }

      const bucketExpiresAt = new Date(row.expiresAt);
      if (bucketExpiresAt <= now) {
        return memResult;
      }

      const count = Number(row.count);
      const resetMs = Math.max(0, bucketExpiresAt.getTime() - now.getTime());

      if (count >= config.limit) {
        const retryAfterSec = Math.max(1, Math.ceil(resetMs / 1000));
        return {
          success: false,
          limit: config.limit,
          remaining: 0,
          resetMs,
          headers: {
            "X-RateLimit-Limit": config.limit.toString(),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": Math.ceil(
              (now.getTime() + resetMs) / 1000
            ).toString(),
            "Retry-After": retryAfterSec.toString(),
          },
        };
      }

      const remaining = Math.max(0, config.limit - count);
      return {
        success: true,
        limit: config.limit,
        remaining,
        resetMs,
        headers: {
          "X-RateLimit-Limit": config.limit.toString(),
          "X-RateLimit-Remaining": remaining.toString(),
          "X-RateLimit-Reset": Math.ceil(
            (now.getTime() + resetMs) / 1000
          ).toString(),
        },
      };
    } catch (error) {
      if (process.env.NODE_ENV === "production") {
        reportApiError(error, { route: "rate-limit.peekAsync" });
        throw error;
      }
      return memResult;
    }
  }

  /**
   * Serverless-safe distributed check backed by PostgreSQL RateLimitBucket.
   * Falls back cleanly to in-memory check if DB is mocked or unavailable in unit tests.
   */
  async checkAsync(key: string, config: RateLimitConfig): Promise<RateLimitResult> {
    const memResult = this.check(key, config);
    if (!memResult.success) {
      return memResult;
    }

    if (typeof db?.$queryRaw !== "function") {
      if (process.env.NODE_ENV === "production") {
        const error = new Error("Distributed rate limiter is unavailable in production");
        reportApiError(error, { route: "rate-limit.checkAsync" });
        throw error;
      }
      return memResult;
    }

    const dbKey = this.resolveDbKey(key);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + config.windowMs);

    try {
      const rows = await db.$queryRaw<
        Array<{ count: number; windowStart: Date; expiresAt: Date }>
      >`
        INSERT INTO "RateLimitBucket" ("key", "count", "windowStart", "expiresAt", "updatedAt")
        VALUES (${dbKey}, 1, ${now}, ${expiresAt}, ${now})
        ON CONFLICT ("key") DO UPDATE SET
          "count" = CASE
            WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN 1
            ELSE "RateLimitBucket"."count" + 1
          END,
          "windowStart" = CASE
            WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN ${now}
            ELSE "RateLimitBucket"."windowStart"
          END,
          "expiresAt" = CASE
            WHEN "RateLimitBucket"."expiresAt" <= ${now} THEN ${expiresAt}
            ELSE "RateLimitBucket"."expiresAt"
          END,
          "updatedAt" = ${now}
        RETURNING "count", "windowStart", "expiresAt"
      `;

      const row = rows[0];
      if (!row) {
        if (process.env.NODE_ENV === "production") {
          const error = new Error("Distributed rate limiter returned no bucket row");
          reportApiError(error, { route: "rate-limit.checkAsync" });
          throw error;
        }
        return memResult;
      }

      const count = Number(row.count);
      const bucketExpiresAt = new Date(row.expiresAt);
      const resetMs = Math.max(0, bucketExpiresAt.getTime() - now.getTime());

      if (count > config.limit) {
        const retryAfterSec = Math.max(1, Math.ceil(resetMs / 1000));
        return {
          success: false,
          limit: config.limit,
          remaining: 0,
          resetMs,
          headers: {
            "X-RateLimit-Limit": config.limit.toString(),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": Math.ceil(
              (now.getTime() + resetMs) / 1000
            ).toString(),
            "Retry-After": retryAfterSec.toString(),
          },
        };
      }

      const remaining = Math.max(0, config.limit - count);
      return {
        success: true,
        limit: config.limit,
        remaining,
        resetMs,
        headers: {
          "X-RateLimit-Limit": config.limit.toString(),
          "X-RateLimit-Remaining": remaining.toString(),
          "X-RateLimit-Reset": Math.ceil(
            (now.getTime() + resetMs) / 1000
          ).toString(),
        },
      };
    } catch (error) {
      if (process.env.NODE_ENV === "production") {
        reportApiError(error, { route: "rate-limit.checkAsync" });
        throw error;
      }
      // Clean fallback for mocked or offline unit-test environments
      return memResult;
    }
  }

  /**
   * Resets rate limit for a specific key (useful for tests or admin override).
   */
  reset(key: string): void {
    this.requests.delete(key);
    this.keyResetEpochs.set(key, (this.keyResetEpochs.get(key) ?? 0) + 1);
    if (
      process.env.NODE_ENV !== "test" &&
      typeof db?.rateLimitBucket?.deleteMany === "function"
    ) {
      void db.rateLimitBucket.deleteMany({ where: { key } }).catch(() => {});
    }
  }

  /**
   * Clears all stored rate limit history.
   */
  clear(): void {
    this.requests.clear();
    this.testClearEpoch += 1;
    this.keyResetEpochs.clear();
  }

  private resolveDbKey(key: string): string {
    if (process.env.NODE_ENV === "test" && !this.sharedDbInTest) {
      const keyEpoch = this.keyResetEpochs.get(key) ?? 0;
      return `test:${this.instanceId}:${this.testClearEpoch}:${keyEpoch}:${key}`;
    }
    return key;
  }

  private maybePrune(now: number): void {
    if (now - this.lastPrunedAt < this.pruneIntervalMs) {
      return;
    }
    this.lastPrunedAt = now;
    this.pruneExpired(now);
  }

  private pruneExpired(now: number): void {
    const maxRetention = 3_600_000;
    for (const [key, timestamps] of this.requests.entries()) {
      const active = timestamps.filter((t) => t > now - maxRetention);
      if (active.length === 0) {
        this.requests.delete(key);
      } else {
        this.requests.set(key, active);
      }
    }
  }

  private evictLeastRecentlyUsed(now: number, currentWindowMs: number): void {
    // Prefer evicting an unblocked (1-hit or non-saturated) stale entry before any blocked entry
    let candidateKey: string | undefined;
    let candidateLastSeen = Infinity;

    for (const [key, timestamps] of this.requests.entries()) {
      const active = timestamps.filter((t) => t > now - currentWindowMs);
      if (active.length === 0) {
        this.requests.delete(key);
        return;
      }
      const lastSeen = active[active.length - 1] ?? 0;
      if (active.length === 1 && lastSeen < candidateLastSeen) {
        candidateLastSeen = lastSeen;
        candidateKey = key;
      }
    }

    if (candidateKey === undefined) {
      candidateKey = this.requests.keys().next().value;
    }
    if (candidateKey !== undefined) {
      this.requests.delete(candidateKey);
    }
  }
}

// Global singleton instance
export const rateLimiter = new SlidingWindowRateLimiter();

// Standard rate-limit policy presets
export const RATE_LIMIT_PRESETS = {
  /** Phone lookup: 5 requests per 10 minutes (blocks phone enumeration attacks) */
  PHONE_LOOKUP: {
    limit: 5,
    windowMs: 10 * 60 * 1000,
  },
  /** Captain squad submit: 10 requests per 15 minutes per joinCode+IP (CGNAT/Wi-Fi safe) */
  CAPTAIN_SQUAD_SUBMIT: {
    limit: 10,
    windowMs: 15 * 60 * 1000,
  },
  /** Squad lookup: 60 requests per minute per IP (guards /api/squad/[joinCode] against joinCode enumeration) */
  SQUAD_LOOKUP: {
    limit: 60,
    windowMs: 60 * 1000,
  },
  /** Captain squad submit per-IP burst cap: 30 requests per 15 minutes across all teams */
  SQUAD_SUBMIT_IP_BURST: {
    limit: 30,
    windowMs: 15 * 60 * 1000,
  },
  /** Public team registration: 3 registrations per hour per team/phone+IP */
  PUBLIC_REGISTRATION: {
    limit: 3,
    windowMs: 60 * 60 * 1000,
  },
  /** Public team registration per-IP+tournament burst cap: 25 per hour (safe for shared ground Wi-Fi) */
  PUBLIC_REGISTRATION_IP_BURST: {
    limit: 25,
    windowMs: 60 * 60 * 1000,
  },
  /** Individual player join via team link: 25 requests per 15 minutes per joinCode+IP (safe for 9-11 squad on shared Wi-Fi) */
  PLAYER_JOIN: {
    limit: 25,
    windowMs: 15 * 60 * 1000,
  },
  /** Profile passport lookups: 30 requests per minute */
  PROFILE_LOOKUP: {
    limit: 30,
    windowMs: 60 * 1000,
  },
  /** Target player claim burst cap: 10 attempts per 10 minutes per khelaghorId */
  CLAIM_TARGET_BURST: {
    limit: 10,
    windowMs: 10 * 60 * 1000,
  },
  /** Public analytics events: 20 requests per minute per IP (prevents spam flooding) */
  ANALYTICS_EVENT: {
    limit: 20,
    windowMs: 60 * 1000,
  },
  /** Scorer PIN authentication: 10 attempts per 10 minutes per IP+match */
  SCORER_PIN_AUTH: {
    limit: 10,
    windowMs: 10 * 60 * 1000,
  },
  /** Scorer PIN match bad-attempt burst cap: 25 bad attempts per 10 minutes per match */
  SCORER_PIN_MATCH_BURST: {
    limit: 25,
    windowMs: 10 * 60 * 1000,
  },
  /** Scorer PIN per-staff+match failure throttle: 10 bad attempts per 10 minutes */
  SCORER_PIN_STAFF_BURST: {
    limit: 10,
    windowMs: 10 * 60 * 1000,
  },
  /** Public match live polling: 120 requests per minute per IP (generous for spectators polling every 10-15s) */
  PUBLIC_LIVE_POLL: {
    limit: 120,
    windowMs: 60 * 1000,
  },
  /** Organizer writes: generous per-account hourly ceiling against compromised sessions. */
  ORGANIZER_WRITE_USER: {
    limit: 240,
    windowMs: 60 * 60 * 1000,
  },
  /** Organizer writes: shared-network-safe IP ceiling across organizer accounts. */
  ORGANIZER_WRITE_IP: {
    limit: 1200,
    windowMs: 60 * 60 * 1000,
  },
  /** Player photo presigned upload: 20 uploads per 15 minutes per IP */
  PLAYER_PHOTO_PRESIGN: {
    limit: 20,
    windowMs: 15 * 60 * 1000,
  },
} as const;

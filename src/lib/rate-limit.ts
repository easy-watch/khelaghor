/**
 * In-memory sliding-window rate limiter for Khelaghor.
 * Protects against phone enumeration, bot spam on public registrations,
 * and DDoS on captain squad submissions.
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

export class SlidingWindowRateLimiter {
  private requests: Map<string, number[]> = new Map();
  private lastPrunedAt: number = Date.now();
  private readonly pruneIntervalMs: number = 60_000; // Prune inactive keys every minute
  private readonly maxKeys: number = 10_000;

  /**
   * Evaluates a rate limit check for a given identifier within a sliding window.
   */
  check(key: string, config: RateLimitConfig): RateLimitResult {
    const now = Date.now();
    this.maybePrune(now);

    if (!this.requests.has(key) && this.requests.size >= this.maxKeys) {
      const oldestKey = this.requests.keys().next().value;
      if (oldestKey !== undefined) {
        this.requests.delete(oldestKey);
      }
    }

    const windowStart = now - config.windowMs;
    const timestamps = this.requests.get(key) || [];

    // Filter out timestamps outside the active rolling window
    const validTimestamps = timestamps.filter((t) => t > windowStart);

    if (validTimestamps.length >= config.limit) {
      // Exceeded limit
      const oldestInWindow = validTimestamps[0];
      const resetMs = Math.max(0, oldestInWindow + config.windowMs - now);
      const retryAfterSec = Math.ceil(resetMs / 1000);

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

    // Allowed request: add current timestamp
    validTimestamps.push(now);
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
   * Resets rate limit for a specific key (useful for tests or admin override).
   */
  reset(key: string): void {
    this.requests.delete(key);
  }

  /**
   * Clears all stored rate limit history.
   */
  clear(): void {
    this.requests.clear();
  }

  private maybePrune(now: number): void {
    if (now - this.lastPrunedAt < this.pruneIntervalMs) {
      return;
    }
    this.lastPrunedAt = now;

    // Remove keys where all timestamps are older than 1 hour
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
}

// Global singleton instance
export const rateLimiter = new SlidingWindowRateLimiter();

/**
 * Extracts client IP address from request headers (x-forwarded-for, x-real-ip)
 * or falls back to '127.0.0.1'.
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }
  return "127.0.0.1";
}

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
  /** Scorer PIN match burst cap: 25 attempts per 10 minutes per match (guards against distributed PIN brute-force) */
  SCORER_PIN_MATCH_BURST: {
    limit: 25,
    windowMs: 10 * 60 * 1000,
  },
  /** Public match live polling: 120 requests per minute per IP (generous for spectators polling every 10-15s) */
  PUBLIC_LIVE_POLL: {
    limit: 120,
    windowMs: 60 * 1000,
  },
  /** Player photo presigned upload: 20 uploads per 15 minutes per IP */
  PLAYER_PHOTO_PRESIGN: {
    limit: 20,
    windowMs: 15 * 60 * 1000,
  },
} as const;

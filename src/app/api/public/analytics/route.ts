import { NextRequest, NextResponse } from "next/server";
import { rateLimiter, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";
import { PublicAnalyticsEventSchema } from "@/lib/analytics/analytics-schema";
import { recordPublicAnalyticsEvent } from "@/lib/analytics/analytics-service";
import { bn } from "@/lib/i18n/bn";

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) {
    return realIp.trim();
  }
  return "127.0.0.1";
}

/**
 * Public Analytics Ingestion Endpoint.
 *
 * ARCHITECTURAL CONTRACT:
 * 1. Strictly rate-limited via sliding-window limiter (RATE_LIMIT_PRESETS.ANALYTICS_EVENT)
 *    to prevent DB flooding or bot tap spam.
 * 2. Zod-validated (.strict()) to reject unrecognized fields and guarantee ZERO PII
 *    (no raw IP, no phone number, no joinCode stored).
 * 3. Returns 429 when rate limit exceeded with standard rate-limit headers.
 */
export async function POST(req: NextRequest) {
  // 1. Sliding-window rate limit check
  const clientIp = getClientIp(req);
  const rl = rateLimiter.check(clientIp, RATE_LIMIT_PRESETS.ANALYTICS_EVENT);

  if (!rl.success) {
    return NextResponse.json(
      {
        error: bn.rateLimit.tooManyRequests,
        code: "RATE_LIMITED",
      },
      {
        status: 429,
        headers: rl.headers,
      }
    );
  }

  // 2. Parse JSON body
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  // 3. Strict Zod validation (prevents PII injection)
  const parsed = PublicAnalyticsEventSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message || "Invalid analytics event",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }

  // 4. Record event
  const result = await recordPublicAnalyticsEvent(parsed.data);

  return NextResponse.json(
    { success: result.success },
    { status: 201, headers: rl.headers }
  );
}

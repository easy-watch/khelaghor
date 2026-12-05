import { NextRequest, NextResponse } from "next/server";
import { getPublicLiveMatchState } from "@/lib/public/public-hub-service";
import { createCachedResponse } from "@/lib/http/etag";
import { rateLimiter, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/http/client-ip";
import { bn } from "@/lib/i18n/bn";
import { reportApiError } from "@/lib/observability/api-error";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
      const { id } = await params;

    // Rate limiting: 120 polls per minute per client IP
    const clientIp = getClientIp(req);
    const rl = await rateLimiter.checkAsync(
      `live-poll:${clientIp}`,
      RATE_LIMIT_PRESETS.PUBLIC_LIVE_POLL
    );
    if (!rl.success) {
      return NextResponse.json(
        { error: bn.rateLimit.tooManyRequests, code: "RATE_LIMITED" },
        { status: 429, headers: rl.headers }
      );
    }

    const sinceParam = req.nextUrl.searchParams.get("since");
    const sinceSeq = sinceParam ? Math.max(0, parseInt(sinceParam, 10) || 0) : 0;

    const data = await getPublicLiveMatchState({ matchId: id, sinceSeq });
    if (!data) {
      return NextResponse.json(
        { error: "Match not found", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    const isFinished =
      data.status === "COMPLETED" ||
      data.status === "WALKOVER" ||
      data.status === "ABANDONED";

    // CDN caching:
    // - LIVE/SCHEDULED: short edge coalescing (s-maxage=2, stale-while-revalidate=3)
    //   so 100 concurrent viewers hit 1 DB query every 2s without stale scores lingering.
    // - COMPLETED/WALKOVER/ABANDONED: longer caching since match state is final.
    return createCachedResponse(
      data,
      req,
      isFinished
        ? {
            sMaxAge: 60,
            maxAge: 10,
            staleWhileRevalidate: 300,
          }
        : {
            sMaxAge: 2,
            maxAge: 0,
            staleWhileRevalidate: 3,
          }
    );
  } catch (error) {
    reportApiError(error, { route: "/api/public/matches/[id]/live" });
    return NextResponse.json(
      { error: "Internal server error", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

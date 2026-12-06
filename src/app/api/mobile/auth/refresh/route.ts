import { NextRequest, NextResponse } from "next/server";
import { rotateMobileRefreshToken } from "@/lib/auth/mobile-session";
import { getClientIp } from "@/lib/http/client-ip";
import { SlidingWindowRateLimiter } from "@/lib/rate-limit";

const limiter = new SlidingWindowRateLimiter();
const noStore = { "Cache-Control": "private, no-store, max-age=0" };

export async function POST(request: NextRequest) {
  const rate = await limiter.checkAsync(`mobile-refresh:${getClientIp(request)}`, { limit: 30, windowMs: 60_000 });
  if (!rate.success) return NextResponse.json({ error: "Too many refresh attempts", code: "RATE_LIMITED" }, { status: 429, headers: noStore });
  try {
    const body = await request.json();
    const refreshToken = typeof body?.refreshToken === "string" ? body.refreshToken : "";
    const result = await rotateMobileRefreshToken(refreshToken);
    if ("error" in result) return NextResponse.json({ error: "Session expired. Please sign in again.", code: result.error }, { status: 401, headers: noStore });
    return NextResponse.json(result, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "Could not refresh session", code: "REFRESH_FAILED" }, { status: 401, headers: noStore });
  }
}

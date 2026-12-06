import { NextRequest, NextResponse } from "next/server";
import { createMobileAuthNonce } from "@/lib/auth/mobile-session";
import { getClientIp } from "@/lib/http/client-ip";
import { SlidingWindowRateLimiter } from "@/lib/rate-limit";

const limiter = new SlidingWindowRateLimiter();
const noStore = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(request: NextRequest) {
  const rate = await limiter.checkAsync(`mobile-nonce:${getClientIp(request)}`, { limit: 20, windowMs: 60_000 });
  if (!rate.success) return NextResponse.json({ error: "Too many attempts", code: "RATE_LIMITED" }, { status: 429, headers: noStore });
  try {
    return NextResponse.json({ nonce: await createMobileAuthNonce() }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "Could not start sign-in", code: "NONCE_FAILED" }, { status: 500, headers: noStore });
  }
}

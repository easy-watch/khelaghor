import { NextRequest, NextResponse } from "next/server";
import { signInMobileWithGoogle } from "@/lib/auth/mobile-session";
import { getClientIp } from "@/lib/http/client-ip";
import { SlidingWindowRateLimiter } from "@/lib/rate-limit";

const limiter = new SlidingWindowRateLimiter();
const noStore = { "Cache-Control": "private, no-store, max-age=0" };

export async function POST(request: NextRequest) {
  const rate = await limiter.checkAsync(`mobile-sign-in:${getClientIp(request)}`, { limit: 10, windowMs: 60_000 });
  if (!rate.success) return NextResponse.json({ error: "Too many sign-in attempts", code: "RATE_LIMITED" }, { status: 429, headers: noStore });
  try {
    const body = await request.json();
    const idToken = typeof body?.idToken === "string" ? body.idToken : "";
    const nonce = typeof body?.nonce === "string" ? body.nonce : "";
    if (!idToken || idToken.length > 12_000 || !nonce || nonce.length > 128) return NextResponse.json({ error: "Google credential and nonce are required", code: "INVALID_REQUEST" }, { status: 400, headers: noStore });
    const result = await signInMobileWithGoogle(idToken, nonce);
    if ("error" in result) return NextResponse.json({ error: result.error, code: result.error }, { status: result.error === "ACCOUNT_LINK_REQUIRES_WEB_LOGIN" ? 409 : 401, headers: noStore });
    return NextResponse.json({ user: result.user, accessToken: result.accessToken, refreshToken: result.refreshToken, expiresIn: result.expiresIn }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "Sign-in could not be completed", code: "SIGN_IN_FAILED" }, { status: 401, headers: noStore });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { encode } from "next-auth/jwt";
import { db } from "@/lib/db";
import { getAuthSecret } from "@/lib/auth/auth-env";
import { authenticateMobileAccessSession } from "@/lib/auth/mobile-session";
import { getClientIp } from "@/lib/http/client-ip";
import { SlidingWindowRateLimiter } from "@/lib/rate-limit";
import { reportApiError } from "@/lib/observability/api-error";

const limiter = new SlidingWindowRateLimiter();
const noStore = { "Cache-Control": "private, no-store, max-age=0" };
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export async function POST(request: NextRequest) {
  const rate = await limiter.checkAsync(`mobile-web-session:${getClientIp(request)}`, {
    limit: 20,
    windowMs: 60_000,
  });
  if (!rate.success) {
    return NextResponse.json(
      { error: "Too many session requests", code: "RATE_LIMITED" },
      { status: 429, headers: noStore },
    );
  }

  const authorization = request.headers.get("authorization") ?? "";
  const accessToken = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";
  if (!accessToken || accessToken.length > 12_000) {
    return NextResponse.json(
      { error: "Unauthorized", code: "UNAUTHORIZED" },
      { status: 401, headers: noStore },
    );
  }

  try {
    const mobileSession = await authenticateMobileAccessSession(accessToken);
    if (!mobileSession) {
      return NextResponse.json(
        { error: "Unauthorized", code: "UNAUTHORIZED" },
        { status: 401, headers: noStore },
      );
    }

    const user = await db.user.findUnique({
      where: { id: mobileSession.userId },
      select: { id: true, name: true, email: true, avatarUrl: true },
    });
    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized", code: "UNAUTHORIZED" },
        { status: 401, headers: noStore },
      );
    }

    const secure = request.nextUrl.protocol === "https:";
    if (process.env.NODE_ENV === "production" && !secure) {
      return NextResponse.json(
        { error: "Secure connection required", code: "HTTPS_REQUIRED" },
        { status: 400, headers: noStore },
      );
    }

    const cookieName = `${secure ? "__Secure-" : ""}authjs.session-token`;
    const sessionToken = await encode({
      token: {
        sub: user.id,
        id: user.id,
        userId: user.id,
        mobileSessionId: mobileSession.sessionId,
        name: user.name,
        email: user.email,
        picture: user.avatarUrl,
      },
      secret: getAuthSecret(),
      salt: cookieName,
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
    const cookie = [
      `${cookieName}=${sessionToken}`,
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
      secure ? "Secure" : "",
    ].filter(Boolean).join("; ");

    return NextResponse.json(
      { ok: true },
      { headers: { ...noStore, "Set-Cookie": cookie } },
    );
  } catch (error) {
    reportApiError(error, { route: "/api/mobile/auth/web-session" });
    return NextResponse.json(
      { error: "Could not create website session", code: "WEB_SESSION_FAILED" },
      { status: 500, headers: noStore },
    );
  }
}

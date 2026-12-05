import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const SCORER_SESSION_COOKIE = "kg_scorer_session";

const AUTH_COOKIES = [
  "__Secure-authjs.session-token",
  "authjs.session-token",
  "__Secure-next-auth.session-token",
  "next-auth.session-token",
] as const;

function hasSessionCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some(({ name }) =>
      AUTH_COOKIES.some((cookieName) => name === cookieName || name.startsWith(`${cookieName}.`))
    );
}

/**
 * Coarse request-boundary gate: attaches a correlation id for logs/Sentry and
 * rejects clearly unauthenticated organizer traffic early. Authoritative
 * authorization stays inside each route/page (`auth()`, `checkStaffAuthority`).
 *
 * Cache Components prerenders a static shell, so nonce-based script policies
 * would block the framework bundles in that shell before client hydration.
 * All pages therefore use a static-compatible enforced CSP.
 */

function buildPublicCsp(): string {
  const isDev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://vercel.live https://*.sentry.io`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https: wss:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApiRequest = pathname.startsWith("/api/");
  const isOrganizerPage =
    pathname === "/organizer" || pathname.startsWith("/organizer/");
  const isOrganizerLogin = pathname === "/organizer/login";
  const isTournamentWrite =
    pathname === "/api/tournaments" || pathname.startsWith("/api/tournaments/");
  const isMutation = !["GET", "HEAD", "OPTIONS"].includes(request.method);
  const requestId = randomUUID();

  if (isOrganizerPage && !isOrganizerLogin && !hasSessionCookie(request)) {
    const loginUrl = new URL("/organizer/login", request.url);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${request.nextUrl.search}`);
    const response = NextResponse.redirect(loginUrl);
    response.headers.set("x-request-id", requestId);
    return response;
  }

  const hasScorerSession = Boolean(request.cookies.get(SCORER_SESSION_COOKIE)?.value);
  if (
    isApiRequest &&
    isTournamentWrite &&
    isMutation &&
    !hasSessionCookie(request) &&
    !hasScorerSession
  ) {
    return NextResponse.json(
      { error: "Authentication required", code: "UNAUTHENTICATED" },
      { status: 401, headers: { "x-request-id": requestId } }
    );
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  if (!isApiRequest) {
    response.headers.set("Content-Security-Policy", buildPublicCsp());
  }
  response.headers.set("x-request-id", requestId);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?)$).*)",
  ],
};

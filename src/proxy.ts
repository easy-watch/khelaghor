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
 * Dynamic operator pages receive a fresh nonce CSP; public cacheable pages keep
 * a static-compatible enforced CSP without forcing nonce-based dynamic rendering.
 */

function isNonceProtectedPage(pathname: string): boolean {
  return (
    pathname === "/organizer" ||
    pathname.startsWith("/organizer/") ||
    pathname === "/founder" ||
    pathname.startsWith("/founder/") ||
    pathname === "/scorer" ||
    pathname.startsWith("/scorer/")
  );
}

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

function buildNonceCsp(nonce: string): string {
  const isDev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'${isDev ? " 'unsafe-inline'" : ""}`,
    "style-src-attr 'unsafe-inline'",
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
  const nonceProtected = !isApiRequest && isNonceProtectedPage(pathname);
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

  if (nonceProtected) {
    const nonce = Buffer.from(randomUUID()).toString("base64");
    const csp = buildNonceCsp(nonce);
    requestHeaders.set("x-nonce", nonce);
    requestHeaders.set("Content-Security-Policy", csp);
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set("Content-Security-Policy", csp);
    response.headers.set("x-request-id", requestId);
    return response;
  }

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

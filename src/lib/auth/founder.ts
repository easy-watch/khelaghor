import { bn } from "@/lib/i18n/bn";

export class FounderAuthError extends Error {
  readonly status: 401 | 403;
  readonly code: "UNAUTHENTICATED" | "FORBIDDEN";

  constructor(message: string, status: 401 | 403, code: "UNAUTHENTICATED" | "FORBIDDEN") {
    super(message);
    this.name = "FounderAuthError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Returns the parsed list of normalized founder / admin emails from environment variables.
 * Comma-separated allowlist, e.g. "founder@khelaghor.app,admin@khelaghor.app".
 */
export function getFounderEmails(): string[] {
  const raw = process.env.FOUNDER_EMAILS || process.env.ADMIN_EMAILS || "";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Determines whether the given email address is in the founder allowlist.
 * Case-insensitive comparison. Empty/null/undefined emails always return false.
 */
export function isFounderEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const allowlist = getFounderEmails();
  return allowlist.includes(normalized);
}

export interface FounderAuthorityResult {
  authorized: boolean;
  status: 200 | 401 | 403;
  code?: "UNAUTHENTICATED" | "FORBIDDEN";
  message?: string;
}

/**
 * Checks if the current session belongs to an authorized founder.
 *
 * Rules:
 * 1. Must be authenticated with an active session user ID (else 401).
 * 2. User's email must exist in FOUNDER_EMAILS / ADMIN_EMAILS allowlist (else 403).
 * 3. Never leaks platform-wide founder metrics to unauthenticated users or non-founder organizers.
 */
export function checkFounderAuthority(
  session: { user?: { id?: string; email?: string | null } } | null
): FounderAuthorityResult {
  if (!session?.user?.id) {
    return {
      authorized: false,
      status: 401,
      code: "UNAUTHENTICATED",
      message: bn.auth.loginRequired,
    };
  }

  const userEmail = session.user.email;
  if (!isFounderEmail(userEmail)) {
    return {
      authorized: false,
      status: 403,
      code: "FORBIDDEN",
      message: bn.founder.forbiddenDesc,
    };
  }

  return {
    authorized: true,
    status: 200,
  };
}

/**
 * Enforces founder authority, throwing a FounderAuthError if unauthenticated (401)
 * or forbidden (403).
 */
export function requireFounderAuthority(
  session: { user?: { id?: string; email?: string | null } } | null
): void {
  const result = checkFounderAuthority(session);
  if (!result.authorized) {
    throw new FounderAuthError(
      result.message || bn.founder.forbiddenDesc,
      result.status as 401 | 403,
      result.code || "FORBIDDEN"
    );
  }
}

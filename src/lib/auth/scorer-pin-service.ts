import crypto from "crypto";
import { db } from "@/lib/db";
import { checkStaffAuthority, requireStaffAuthority } from "@/lib/auth/staff";
import { StaffRole, TournamentStaff } from "@prisma/client";
import { bn } from "@/lib/i18n/bn";

export const SCORER_SESSION_COOKIE = "kg_scorer_session";

const BANGLA_TO_ASCII_DIGITS: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

export function getScorerPinSecret(overrideSecret?: string): string {
  if (overrideSecret) return overrideSecret;
  if (process.env.SCORER_PIN_SECRET) return process.env.SCORER_PIN_SECRET;
  if (process.env.NODE_ENV === "production") {
    const authSecret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
    if (!authSecret) {
      throw new ScorerPinError(
        "সার্ভার কনফিগারেশন ত্রুটি: SCORER_PIN_SECRET বা AUTH_SECRET সেট করা নেই",
        500,
        "CONFIG_ERROR"
      );
    }
    return authSecret;
  }
  return (
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "khelaghor-dev-auth-secret-minimum-32-chars"
  );
}

export function normalizeScorerPin(
  rawPin: string,
  minLength: 4 | 6 = 4
): string {
  const converted = rawPin
    .trim()
    .replace(/[০-৯]/g, (d) => BANGLA_TO_ASCII_DIGITS[d] || d)
    .replace(/\s+/g, "");

  const pattern = minLength === 6 ? /^\d{6,8}$/ : /^\d{4,8}$/;
  if (!pattern.test(converted)) {
    throw new ScorerPinError(
      minLength === 6
        ? "পিন অবশ্যই ৬ থেকে ৮ সংখ্যার হতে হবে।"
        : "পিন অবশ্যই ৪ থেকে ৮ সংখ্যার হতে হবে।",
      400,
      "INVALID_PIN_FORMAT"
    );
  }
  return converted;
}

export function hashScorerSecret(
  value: string,
  tournamentId: string,
  kind: "pin" | "token",
  secret?: string
): string {
  return crypto
    .createHmac("sha256", getScorerPinSecret(secret))
    .update(`scorer-${kind}:${tournamentId}:${value}`)
    .digest("hex");
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  try {
    const aBuf = Buffer.from(aHex, "hex");
    const bBuf = Buffer.from(bHex, "hex");
    if (aBuf.length === 0 || aBuf.length !== bBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(aBuf, bBuf);
  } catch {
    return false;
  }
}

export class ScorerPinError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 429 | 500;
  readonly code: string;

  constructor(
    message: string,
    status: 400 | 401 | 403 | 404 | 429 | 500,
    code: string
  ) {
    super(message);
    this.name = "ScorerPinError";
    this.status = status;
    this.code = code;
  }
}

export interface SafeScorerPinLink {
  id: string;
  tournamentId: string;
  label: string;
  role: StaffRole;
  scopedMatchId: string | null;
  pinExpiresAt: Date | null;
  isActive: boolean;
  createdAt: Date;
}

export interface CreateScorerPinLinkInput {
  tournamentId: string;
  actorUserId: string | null | undefined;
  label: string;
  customPin?: string | null;
  scopedMatchId?: string | null;
  expiresInHours?: number | null;
}

export interface CreateScorerPinLinkResult {
  staff: SafeScorerPinLink;
  pin: string;
  linkToken: string;
}

/**
 * Generates a time-bounded or match-scoped TournamentStaff.SCORER PIN-link.
 * Strictly restricted to Tournament OWNER (per Prisma StaffRole schema).
 * Raw PIN and linkToken are returned ONCE and never stored in plaintext.
 */
export async function createScorerPinLink(
  input: CreateScorerPinLinkInput
): Promise<CreateScorerPinLinkResult> {
  await requireStaffAuthority(input.tournamentId, input.actorUserId, "OWNER");

  const label = input.label.trim();
  if (label.length < 1 || label.length > 60) {
    throw new ScorerPinError(
      "স্কোরারের নাম ১ থেকে ৬০ অক্ষরের মধ্যে হতে হবে।",
      400,
      "INVALID_LABEL"
    );
  }

  let scopedMatchId: string | null = null;
  if (input.scopedMatchId && input.scopedMatchId.trim().length > 0) {
    const match = await db.match.findFirst({
      where: {
        id: input.scopedMatchId.trim(),
        tournamentId: input.tournamentId,
        deletedAt: null,
        tournament: { deletedAt: null },
      },
      select: { id: true },
    });
    if (!match) {
      throw new ScorerPinError(bn.scorer.matchNotFound, 404, "MATCH_NOT_FOUND");
    }
    scopedMatchId = match.id;
  }

  let pinExpiresAt: Date | null = null;
  if (input.expiresInHours !== undefined && input.expiresInHours !== null) {
    const hours = Number(input.expiresInHours);
    if (!Number.isFinite(hours) || hours < 1 || hours > 720) {
      throw new ScorerPinError(
        "মেয়াদকাল ১ থেকে ৭২০ ঘণ্টার মধ্যে হতে হবে।",
        400,
        "INVALID_EXPIRY"
      );
    }
    pinExpiresAt = new Date(Date.now() + hours * 3600 * 1000);
  }

  const rawPin =
    input.customPin && input.customPin.trim().length > 0
      ? normalizeScorerPin(input.customPin, 6)
      : String(crypto.randomInt(100000, 1000000));

  const linkToken = crypto.randomBytes(24).toString("base64url");

  const scorerPinHash = hashScorerSecret(rawPin, input.tournamentId, "pin");
  const pinTokenHash = hashScorerSecret(linkToken, input.tournamentId, "token");

  const created = await db.tournamentStaff.create({
    data: {
      tournamentId: input.tournamentId,
      userId: null,
      label,
      role: StaffRole.SCORER,
      scorerPinHash,
      pinTokenHash,
      scopedMatchId,
      pinExpiresAt,
      isActive: true,
    },
    select: {
      id: true,
      tournamentId: true,
      label: true,
      role: true,
      scopedMatchId: true,
      pinExpiresAt: true,
      isActive: true,
      createdAt: true,
    },
  });

  return {
    staff: created,
    pin: rawPin,
    linkToken,
  };
}

/**
 * Lists Scorer PIN-link staff rows for a tournament (OWNER only).
 * Never selects or returns `scorerPinHash` or `pinTokenHash`.
 */
export async function listScorerPinLinks({
  tournamentId,
  actorUserId,
}: {
  tournamentId: string;
  actorUserId: string | null | undefined;
}): Promise<SafeScorerPinLink[]> {
  await requireStaffAuthority(tournamentId, actorUserId, "OWNER");

  return db.tournamentStaff.findMany({
    where: {
      tournamentId,
      role: StaffRole.SCORER,
      userId: null,
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      tournamentId: true,
      label: true,
      role: true,
      scopedMatchId: true,
      pinExpiresAt: true,
      isActive: true,
      createdAt: true,
    },
  });
}

/**
 * Revokes a Scorer PIN-link immediately (OWNER only), clearing hashes and setting `isActive: false`.
 */
export async function revokeScorerPinLink({
  tournamentId,
  staffId,
  actorUserId,
}: {
  tournamentId: string;
  staffId: string;
  actorUserId: string | null | undefined;
}): Promise<SafeScorerPinLink> {
  await requireStaffAuthority(tournamentId, actorUserId, "OWNER");

  const existing = await db.tournamentStaff.findFirst({
    where: {
      id: staffId,
      tournamentId,
      role: StaffRole.SCORER,
      userId: null,
    },
    select: { id: true },
  });

  if (!existing) {
    throw new ScorerPinError(
      "স্কোরার লিঙ্কটি পাওয়া যায়নি।",
      404,
      "SCORER_LINK_NOT_FOUND"
    );
  }

  return db.tournamentStaff.update({
    where: { id: existing.id },
    data: {
      isActive: false,
      scorerPinHash: null,
      pinTokenHash: null,
    },
    select: {
      id: true,
      tournamentId: true,
      label: true,
      role: true,
      scopedMatchId: true,
      pinExpiresAt: true,
      isActive: true,
      createdAt: true,
    },
  });
}

export interface VerifyScorerPinOrTokenResult {
  authorized: boolean;
  staff?: SafeScorerPinLink;
  status?: 400 | 401 | 403 | 404;
  code?: string;
  message?: string;
}

/**
 * Authenticates a volunteer scorer via 4–8 digit PIN or URL linkToken for a given matchId.
 * Enforces `deletedAt: null`, `isActive: true`, `scopedMatchId` match, and `pinExpiresAt`.
 */
export async function verifyScorerPinOrToken({
  matchId,
  pin,
  token,
  staffId,
}: {
  matchId: string;
  pin?: string | null;
  token?: string | null;
  staffId?: string | null;
}): Promise<VerifyScorerPinOrTokenResult> {
  const hasPin = Boolean(pin && pin.trim().length > 0);
  const hasToken = Boolean(token && token.trim().length > 0);
  if (!hasPin && !hasToken) {
    return {
      authorized: false,
      status: 400,
      code: "MISSING_CREDENTIALS",
      message: bn.scorerPin.invalidPinError,
    };
  }

  const match = await db.match.findFirst({
    where: {
      id: matchId,
      deletedAt: null,
      tournament: { deletedAt: null },
    },
    select: {
      id: true,
      tournamentId: true,
    },
  });

  if (!match) {
    return {
      authorized: false,
      status: 404,
      code: "MATCH_NOT_FOUND",
      message: bn.scorer.matchNotFound,
    };
  }

  const now = new Date();
  const candidates = await db.tournamentStaff.findMany({
    where: {
      tournamentId: match.tournamentId,
      role: StaffRole.SCORER,
      userId: null,
      isActive: true,
      ...(staffId ? { id: staffId } : {}),
      AND: [
        { OR: [{ scopedMatchId: null }, { scopedMatchId: match.id }] },
        { OR: [{ pinExpiresAt: null }, { pinExpiresAt: { gt: now } }] },
      ],
    },
    select: {
      id: true,
      tournamentId: true,
      label: true,
      role: true,
      scopedMatchId: true,
      pinExpiresAt: true,
      isActive: true,
      createdAt: true,
      scorerPinHash: true,
      pinTokenHash: true,
    },
  });

  let expectedPinHash: string | null = null;
  if (hasPin) {
    try {
      const normalized = normalizeScorerPin(pin!);
      expectedPinHash = hashScorerSecret(normalized, match.tournamentId, "pin");
    } catch {
      return {
        authorized: false,
        status: 401,
        code: "INVALID_PIN",
        message: bn.scorerPin.invalidPinError,
      };
    }
  }

  const expectedTokenHash = hasToken
    ? hashScorerSecret(token!.trim(), match.tournamentId, "token")
    : null;

  for (const row of candidates) {
    const pinMatched =
      Boolean(expectedPinHash && row.scorerPinHash) &&
      timingSafeHexEqual(expectedPinHash!, row.scorerPinHash!);
    const tokenMatched =
      Boolean(expectedTokenHash && row.pinTokenHash) &&
      timingSafeHexEqual(expectedTokenHash!, row.pinTokenHash!);

    if (pinMatched || tokenMatched) {
      return {
        authorized: true,
        staff: {
          id: row.id,
          tournamentId: row.tournamentId,
          label: row.label,
          role: row.role,
          scopedMatchId: row.scopedMatchId,
          pinExpiresAt: row.pinExpiresAt,
          isActive: row.isActive,
          createdAt: row.createdAt,
        },
      };
    }
  }

  return {
    authorized: false,
    status: 401,
    code: "INVALID_PIN",
    message: bn.scorerPin.invalidPinError,
  };
}

export interface ScorerSessionTokenPayload {
  staffId: string;
  tournamentId: string;
  issuedAt: number;
  exp: number;
}

export function signScorerSessionToken(
  payload: ScorerSessionTokenPayload,
  secret?: string
): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getScorerPinSecret(secret))
    .update(`scorer-session:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyScorerSessionToken(
  rawCookie: string | null | undefined,
  secret?: string
): ScorerSessionTokenPayload | null {
  if (!rawCookie || typeof rawCookie !== "string") return null;
  const parts = rawCookie.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getScorerPinSecret(secret))
    .update(`scorer-session:${encoded}`)
    .digest("base64url");

  try {
    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<ScorerSessionTokenPayload>;

    if (
      typeof decoded.staffId !== "string" ||
      typeof decoded.tournamentId !== "string" ||
      typeof decoded.exp !== "number" ||
      typeof decoded.issuedAt !== "number"
    ) {
      return null;
    }

    if (decoded.exp <= Date.now()) {
      return null;
    }

    return {
      staffId: decoded.staffId,
      tournamentId: decoded.tournamentId,
      issuedAt: decoded.issuedAt,
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

export type ResolvedScorerAuth =
  | {
      authorized: true;
      mode: "USER";
      userId: string;
      staffId: string;
      staff: Pick<TournamentStaff, "id" | "role" | "label" | "tournamentId">;
    }
  | {
      authorized: true;
      mode: "PIN_STAFF";
      userId: null;
      staffId: string;
      staff: Pick<
        TournamentStaff,
        "id" | "role" | "label" | "tournamentId" | "scopedMatchId" | "pinExpiresAt"
      >;
    }
  | {
      authorized: false;
      status: 401 | 403 | 404;
      code: string;
      message: string;
    };

/**
 * Verifies an active PIN-link TournamentStaff record for a specific match.
 * Always re-checks DB so revoked or expired PIN-links lock out immediately.
 */
export async function verifyPinStaffForMatch({
  tournamentId,
  matchId,
  staffId,
}: {
  tournamentId: string;
  matchId: string;
  staffId: string;
}): Promise<ResolvedScorerAuth> {
  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId },
    select: { id: true, deletedAt: true },
  });

  if (!tournament || tournament.deletedAt !== null) {
    return {
      authorized: false,
      status: 404,
      code: "TOURNAMENT_NOT_FOUND",
      message: bn.common.empty,
    };
  }

  const staff = await db.tournamentStaff.findFirst({
    where: {
      id: staffId,
      tournamentId,
      role: StaffRole.SCORER,
      userId: null,
    },
    select: {
      id: true,
      role: true,
      label: true,
      tournamentId: true,
      scopedMatchId: true,
      pinExpiresAt: true,
      isActive: true,
    },
  });

  if (!staff || !staff.isActive) {
    return {
      authorized: false,
      status: 403,
      code: "STAFF_INACTIVE",
      message: bn.auth.inactiveStaff,
    };
  }

  if (staff.scopedMatchId && staff.scopedMatchId !== matchId) {
    return {
      authorized: false,
      status: 403,
      code: "SCOPED_MATCH_MISMATCH",
      message: bn.auth.unauthorizedStaff,
    };
  }

  if (staff.pinExpiresAt && staff.pinExpiresAt.getTime() <= Date.now()) {
    return {
      authorized: false,
      status: 401,
      code: "PIN_EXPIRED",
      message: bn.scorerPin.invalidPinError,
    };
  }

  return {
    authorized: true,
    mode: "PIN_STAFF",
    userId: null,
    staffId: staff.id,
    staff,
  };
}

/**
 * Unified scorer authority resolver supporting BOTH:
 * 1. Google OAuth staff (`OWNER` or `SCORER`)
 * 2. Volunteer PIN-link staff via signed `kg_scorer_session` cookie
 */
export async function resolveScorerAuth({
  tournamentId,
  matchId,
  userId,
  scorerCookie,
}: {
  tournamentId: string;
  matchId: string;
  userId?: string | null;
  scorerCookie?: string | null;
}): Promise<ResolvedScorerAuth> {
  if (userId) {
    const userAuth = await checkStaffAuthority({
      tournamentId,
      userId,
      requiredRole: "SCORER",
    });

    if (userAuth.authorized && userAuth.staff) {
      return {
        authorized: true,
        mode: "USER",
        userId,
        staffId: userAuth.staff.id,
        staff: {
          id: userAuth.staff.id,
          role: userAuth.staff.role,
          label: userAuth.staff.label,
          tournamentId: userAuth.staff.tournamentId,
        },
      };
    }

    if (!scorerCookie) {
      return {
        authorized: false,
        status: userAuth.error?.status || 403,
        code: userAuth.error?.code || "UNAUTHORIZED",
        message: userAuth.error?.message || bn.auth.unauthorizedStaff,
      };
    }
  }

  const parsedToken = verifyScorerSessionToken(scorerCookie);
  if (parsedToken && parsedToken.tournamentId === tournamentId) {
    return verifyPinStaffForMatch({
      tournamentId,
      matchId,
      staffId: parsedToken.staffId,
    });
  }

  return {
    authorized: false,
    status: 401,
    code: "UNAUTHENTICATED",
    message: bn.auth.loginRequired,
  };
}

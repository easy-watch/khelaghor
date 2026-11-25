import { NextRequest, NextResponse } from "next/server";
import {
  SCORER_SESSION_COOKIE,
  signScorerSessionToken,
  verifyScorerPinOrToken,
} from "@/lib/auth/scorer-pin-service";
import { rateLimiter, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/http/client-ip";
import { bn } from "@/lib/i18n/bn";
import { z } from "zod";

const ScorerAuthBodySchema = z.object({
  matchId: z.string().min(1),
  pin: z.string().optional().nullable(),
  token: z.string().optional().nullable(),
  staffId: z.string().optional().nullable(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const parsed = ScorerAuthBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: bn.scorerPin.invalidPinError, code: "VALIDATION_ERROR" },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const { matchId, pin, token, staffId } = parsed.data;
  const ipKey = `scorer-pin:${ip}:${matchId}`;
  const matchKey = `scorer-pin-match:${matchId}`;
  const staffKey = staffId ? `scorer-pin-staff:${staffId}:${matchId}` : null;

  // 1. Pre-verification lockout checks (read-only peek so valid attempts never burn quota)
  // Valid signed token (magic link) bypasses match/staff PIN-guess lockouts;
  // IP check only applies to PIN guesses or failed token attempts.
  let ipLockHeaders: Record<string, string> = {};
  if (!token) {
    const ipLockCheck = await rateLimiter.peekAsync(
      ipKey,
      RATE_LIMIT_PRESETS.SCORER_PIN_AUTH
    );
    ipLockHeaders = ipLockCheck.headers;
    if (!ipLockCheck.success) {
      return NextResponse.json(
        { error: bn.scorerPin.rateLimitedError, code: "RATE_LIMITED" },
        { status: 429, headers: ipLockCheck.headers }
      );
    }

    if (staffKey) {
      // Per-staff bucket is the main limit when staffId is targeted (cannot be DoS-locked by untargeted match sprays)
      const staffLockCheck = await rateLimiter.peekAsync(
        staffKey,
        RATE_LIMIT_PRESETS.SCORER_PIN_STAFF_BURST
      );
      if (!staffLockCheck.success) {
        return NextResponse.json(
          { error: bn.scorerPin.rateLimitedError, code: "RATE_LIMITED" },
          { status: 429, headers: staffLockCheck.headers }
        );
      }
    } else {
      // Match-wide bucket guards untargeted PIN spraying (when no staffId and no signed token)
      const matchLockCheck = await rateLimiter.peekAsync(
        matchKey,
        RATE_LIMIT_PRESETS.SCORER_PIN_MATCH_BURST
      );
      if (!matchLockCheck.success) {
        return NextResponse.json(
          { error: bn.scorerPin.rateLimitedError, code: "RATE_LIMITED" },
          { status: 429, headers: matchLockCheck.headers }
        );
      }
    }
  } else if (!staffId) {
    // Token without staffId still checks per-IP limit against fake-token spray
    const ipLockCheck = await rateLimiter.peekAsync(
      ipKey,
      RATE_LIMIT_PRESETS.SCORER_PIN_AUTH
    );
    ipLockHeaders = ipLockCheck.headers;
    if (!ipLockCheck.success) {
      return NextResponse.json(
        { error: bn.scorerPin.rateLimitedError, code: "RATE_LIMITED" },
        { status: 429, headers: ipLockCheck.headers }
      );
    }
  }

  // 2. Verify PIN or magic link token
  const verification = await verifyScorerPinOrToken({
    matchId,
    pin: pin ?? null,
    token: token ?? null,
    staffId: staffId ?? null,
  });

  if (!verification.authorized || !verification.staff) {
    // 3. Record failure ONLY on invalid attempts
    const ipFail = await rateLimiter.checkAsync(
      ipKey,
      RATE_LIMIT_PRESETS.SCORER_PIN_AUTH
    );
    const staffFail = staffKey
      ? await rateLimiter.checkAsync(
          staffKey,
          RATE_LIMIT_PRESETS.SCORER_PIN_STAFF_BURST
        )
      : null;
    const matchFail =
      !token && !staffKey
        ? await rateLimiter.checkAsync(
            matchKey,
            RATE_LIMIT_PRESETS.SCORER_PIN_MATCH_BURST
          )
        : null;

    if (!ipFail.success) {
      return NextResponse.json(
        { error: bn.scorerPin.rateLimitedError, code: "RATE_LIMITED" },
        { status: 429, headers: ipFail.headers }
      );
    }
    if (staffFail && !staffFail.success) {
      return NextResponse.json(
        { error: bn.scorerPin.rateLimitedError, code: "RATE_LIMITED" },
        { status: 429, headers: staffFail.headers }
      );
    }
    if (matchFail && !matchFail.success) {
      return NextResponse.json(
        { error: bn.scorerPin.rateLimitedError, code: "RATE_LIMITED" },
        { status: 429, headers: matchFail.headers }
      );
    }

    return NextResponse.json(
      {
        error: verification.message || bn.scorerPin.invalidPinError,
        code: verification.code || "INVALID_PIN",
      },
      { status: verification.status || 401, headers: ipFail.headers }
    );
  }

  const now = Date.now();
  const defaultTtlMs = 24 * 60 * 60 * 1000;
  const maxExp = verification.staff.pinExpiresAt
    ? Math.min(verification.staff.pinExpiresAt.getTime(), now + 30 * 24 * 60 * 60 * 1000)
    : now + defaultTtlMs;

  const sessionToken = signScorerSessionToken({
    staffId: verification.staff.id,
    tournamentId: verification.staff.tournamentId,
    issuedAt: now,
    exp: maxExp,
  });

  const res = NextResponse.json(
    {
      success: true,
      staff: {
        id: verification.staff.id,
        label: verification.staff.label,
        role: verification.staff.role,
        tournamentId: verification.staff.tournamentId,
        scopedMatchId: verification.staff.scopedMatchId,
        pinExpiresAt: verification.staff.pinExpiresAt,
      },
    },
    { headers: ipLockHeaders }
  );

  res.cookies.set({
    name: SCORER_SESSION_COOKIE,
    value: sessionToken,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(maxExp),
  });

  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.set({
    name: SCORER_SESSION_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}

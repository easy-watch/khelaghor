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

  // Per-IP + match attempt rate limit (protects against single-IP brute force without DoS-locking other scorers)
  const rateCheck = await rateLimiter.checkAsync(
    `scorer-pin:${ip}:${parsed.data.matchId}`,
    RATE_LIMIT_PRESETS.SCORER_PIN_AUTH
  );

  if (!rateCheck.success) {
    return NextResponse.json(
      { error: bn.scorerPin.rateLimitedError, code: "RATE_LIMITED" },
      { status: 429, headers: rateCheck.headers }
    );
  }

  const verification = await verifyScorerPinOrToken({
    matchId: parsed.data.matchId,
    pin: parsed.data.pin ?? null,
    token: parsed.data.token ?? null,
    staffId: parsed.data.staffId ?? null,
  });

  if (!verification.authorized || !verification.staff) {
    // Only record failed attempts against the match-level bad-attempt bucket so
    // an attacker sending 25 bad PINs cannot DoS-lock a legitimate scorer's valid PIN.
    const matchBadBurst = await rateLimiter.checkAsync(
      `scorer-pin-match:${parsed.data.matchId}`,
      RATE_LIMIT_PRESETS.SCORER_PIN_MATCH_BURST
    );
    if (!matchBadBurst.success) {
      return NextResponse.json(
        { error: bn.scorerPin.rateLimitedError, code: "RATE_LIMITED" },
        { status: 429, headers: matchBadBurst.headers }
      );
    }

    return NextResponse.json(
      {
        error: verification.message || bn.scorerPin.invalidPinError,
        code: verification.code || "INVALID_PIN",
      },
      { status: verification.status || 401, headers: rateCheck.headers }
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
    { headers: rateCheck.headers }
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

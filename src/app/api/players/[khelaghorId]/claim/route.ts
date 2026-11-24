import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { ClaimPlayerInputSchema } from "@/lib/player/player-passport-schema";
import {
  claimShadowPlayer,
  claimPlayerRateLimiter,
  PlayerPassportError,
} from "@/lib/player/player-passport-service";
import { RATE_LIMIT_PRESETS } from "@/lib/rate-limit";
import { bn } from "@/lib/i18n/bn";

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip") || "unknown";
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ khelaghorId: string }> }
) {
  const { khelaghorId } = await params;
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.playerPassport.unauthorizedClaimError, code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }

  // Guard against brute-forcing verification on a single target profile
  const targetRateLimit = claimPlayerRateLimiter.check(
    `claim-target:${khelaghorId.toUpperCase()}`,
    RATE_LIMIT_PRESETS.CLAIM_TARGET_BURST
  );
  if (!targetRateLimit.success) {
    return NextResponse.json(
      {
        error: bn.playerPassport.rateLimitedClaimError,
        code: "RATE_LIMITED",
      },
      { status: 429, headers: targetRateLimit.headers }
    );
  }

  const clientIp = getClientIp(req);
  const rateLimit = claimPlayerRateLimiter.check(
    `claim:${session.user.id}:${clientIp}`,
    {
      limit: 10,
      windowMs: 10 * 60_000,
    }
  );

  if (!rateLimit.success) {
    return NextResponse.json(
      {
        error: bn.playerPassport.rateLimitedClaimError,
        code: "RATE_LIMITED",
      },
      { status: 429, headers: rateLimit.headers }
    );
  }

  let body: unknown = {};
  try {
    const rawText = await req.text();
    if (rawText.trim()) {
      body = JSON.parse(rawText);
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const parsed = ClaimPlayerInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Invalid input",
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }

  try {
    const result = await claimShadowPlayer({
      khelaghorId,
      userId: session.user.id,
      phone: parsed.data.phone,
      teamJoinCode: parsed.data.teamJoinCode,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof PlayerPassportError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }

    console.error("Claim shadow player error:", error);
    return NextResponse.json(
      { error: "Internal server error", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { authenticateMobileAccessToken } from "@/lib/auth/mobile-session";
import { getClientIp } from "@/lib/http/client-ip";
import { reportApiError } from "@/lib/observability/api-error";
import { ClaimPlayerInputSchema } from "@/lib/player/player-passport-schema";
import {
  claimPlayerRateLimiter,
  claimShadowPlayer,
  PlayerPassportError,
} from "@/lib/player/player-passport-service";
import { RATE_LIMIT_PRESETS } from "@/lib/rate-limit";

const noStore = { "Cache-Control": "private, no-store, max-age=0" };
type RouteContext = { params: Promise<{ id: string }> };

async function getMobileUserId(request: NextRequest): Promise<string | null> {
  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return null;
  const token = authorization.slice("Bearer ".length);
  if (!token || token.length > 12_000) return null;
  return authenticateMobileAccessToken(token);
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const userId = await getMobileUserId(request);
  if (!userId) {
    return NextResponse.json(
      { error: "Sign-in required", code: "UNAUTHORIZED" },
      { status: 401, headers: noStore },
    );
  }

  const { id: khelaghorId } = await params;
  const targetRateLimit = await claimPlayerRateLimiter.checkAsync(
    `claim-target:${khelaghorId.toUpperCase()}`,
    RATE_LIMIT_PRESETS.CLAIM_TARGET_BURST,
  );
  if (!targetRateLimit.success) {
    return NextResponse.json(
      { error: "অনেকবার চেষ্টা করা হয়েছে। একটু পরে আবার চেষ্টা করুন।", code: "RATE_LIMITED" },
      { status: 429, headers: { ...targetRateLimit.headers, ...noStore } },
    );
  }

  const rateLimit = await claimPlayerRateLimiter.checkAsync(
    `claim:${userId}:${getClientIp(request)}`,
    { limit: 10, windowMs: 10 * 60_000 },
  );
  if (!rateLimit.success) {
    return NextResponse.json(
      { error: "অনেকবার চেষ্টা করা হয়েছে। একটু পরে আবার চেষ্টা করুন।", code: "RATE_LIMITED" },
      { status: 429, headers: { ...rateLimit.headers, ...noStore } },
    );
  }

  let body: unknown = {};
  try {
    const rawText = await request.text();
    if (rawText.trim()) body = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400, headers: noStore },
    );
  }

  const parsed = ClaimPlayerInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input", code: "VALIDATION_ERROR" },
      { status: 400, headers: noStore },
    );
  }

  try {
    const result = await claimShadowPlayer({
      khelaghorId,
      userId,
      phone: parsed.data.phone,
      teamJoinCode: parsed.data.teamJoinCode,
      claimCode: parsed.data.claimCode,
    });
    return NextResponse.json(result, { headers: noStore });
  } catch (error) {
    if (error instanceof PlayerPassportError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status, headers: noStore },
      );
    }
    reportApiError(error, { route: "/api/mobile/players/[id]/claim" });
    return NextResponse.json(
      { error: "Internal server error", code: "INTERNAL_ERROR" },
      { status: 500, headers: noStore },
    );
  }
}

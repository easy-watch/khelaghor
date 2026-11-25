import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { rateLimiter, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/http/client-ip";
import { PlayerPhotoPresignSchema } from "@/lib/player/player-photo-schema";
import { handlePlayerPhotoPresign } from "@/lib/storage/player-photo";
import { bn } from "@/lib/i18n/bn";

export async function POST(req: NextRequest) {
  const clientIp = getClientIp(req);
  const session = await auth();

  // 1. Sliding-window rate limit
  const rl = await rateLimiter.checkAsync(
    `player-photo-presign:${clientIp}`,
    RATE_LIMIT_PRESETS.PLAYER_PHOTO_PRESIGN
  );

  if (!rl.success) {
    return NextResponse.json(
      { error: bn.rateLimit.tooManyRequests, code: "RATE_LIMITED" },
      { status: 429, headers: rl.headers }
    );
  }

  // 2. Parse request body
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const parsed = PlayerPhotoPresignSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message || "Invalid request data",
        details: parsed.error.issues,
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }

  const { playerId, contentType, fileSize, teamJoinCode } = parsed.data;

  // 3. Delegate to storage service
  const result = await handlePlayerPhotoPresign({
    playerId,
    contentType,
    fileSize,
    userId: session?.user?.id ?? null,
    teamJoinCode,
  });

  if (!result.success) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status }
    );
  }

  return NextResponse.json(result, { status: 200, headers: rl.headers });
}

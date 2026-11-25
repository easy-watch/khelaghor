import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { SavePlayerPhotoSchema } from "@/lib/player/player-photo-schema";
import { handleSavePlayerPhoto } from "@/lib/storage/player-photo";
import { rateLimiter, RATE_LIMIT_PRESETS, getClientIp } from "@/lib/rate-limit";
import { bn } from "@/lib/i18n/bn";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const clientIp = getClientIp(req);
  const rl = await rateLimiter.checkAsync(
    `player-photo-mutate:${clientIp}`,
    RATE_LIMIT_PRESETS.PLAYER_PHOTO_PRESIGN
  );
  if (!rl.success) {
    return NextResponse.json(
      { error: bn.rateLimit.tooManyRequests, code: "RATE_LIMITED" },
      { status: 429, headers: rl.headers }
    );
  }

  const { id: playerId } = await params;
  const session = await auth();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const parsed = SavePlayerPhotoSchema.safeParse(body);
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

  const { photoUrl, teamJoinCode } = parsed.data;

  const result = await handleSavePlayerPhoto({
    playerId,
    photoUrl,
    userId: session?.user?.id ?? null,
    teamJoinCode,
  });

  if (!result.success) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status }
    );
  }

  return NextResponse.json(result, { status: 200 });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const clientIp = getClientIp(req);
  const rl = await rateLimiter.checkAsync(
    `player-photo-mutate:${clientIp}`,
    RATE_LIMIT_PRESETS.PLAYER_PHOTO_PRESIGN
  );
  if (!rl.success) {
    return NextResponse.json(
      { error: bn.rateLimit.tooManyRequests, code: "RATE_LIMITED" },
      { status: 429, headers: rl.headers }
    );
  }

  const { id: playerId } = await params;
  const session = await auth();

  const url = new URL(req.url);
  const teamJoinCode = url.searchParams.get("teamJoinCode") || undefined;

  const result = await handleSavePlayerPhoto({
    playerId,
    photoUrl: null,
    userId: session?.user?.id ?? null,
    teamJoinCode,
  });

  if (!result.success) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status }
    );
  }

  return NextResponse.json(
    { success: true, message: bn.photoUpload.removeSuccessMsg, player: result.player },
    { status: 200 }
  );
}

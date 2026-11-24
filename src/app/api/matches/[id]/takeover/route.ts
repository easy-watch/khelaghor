import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  SCORER_SESSION_COOKIE,
  verifyScorerSessionToken,
} from "@/lib/auth/scorer-pin-service";
import {
  takeoverMatchScoring,
  BatchSyncError,
} from "@/lib/cricket/match-sync-service";
import { bn } from "@/lib/i18n/bn";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  const scorerCookie = req.cookies.get(SCORER_SESSION_COOKIE)?.value;
  const scorerToken = verifyScorerSessionToken(scorerCookie);

  const userId = session?.user?.id ?? null;
  const staffId = scorerToken?.staffId ?? null;

  if (!userId && !staffId) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const { id: matchId } = await params;

  try {
    const result = await takeoverMatchScoring({
      matchId,
      userId,
      staffId,
    });

    return NextResponse.json({
      ...result,
      message: bn.scorer.takeoverSuccess,
    });
  } catch (error) {
    if (error instanceof BatchSyncError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          ...(error.details ?? {}),
        },
        { status: error.status }
      );
    }

    console.error("Error taking over match scoring:", error);
    return NextResponse.json(
      { error: bn.scorer.takeoverFailed, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

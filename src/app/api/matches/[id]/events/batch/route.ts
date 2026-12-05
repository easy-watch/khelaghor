import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  SCORER_SESSION_COOKIE,
  verifyScorerSessionToken,
} from "@/lib/auth/scorer-pin-service";
import {
  syncMatchEventsBatch,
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  try {
    const result = await syncMatchEventsBatch({
      matchId,
      userId,
      staffId,
      input: body as Parameters<typeof syncMatchEventsBatch>[0]["input"],
    });

    return NextResponse.json({
      ...result,
      message: bn.scorer.syncSuccess,
    });
  } catch (error) {
    if (error instanceof BatchSyncError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          ...(error.details ?? {}),
          ...(error.code === "STALE_SCORER_EPOCH" &&
          error.details?.currentScorerEpoch !== undefined
            ? { scorerEpoch: error.details.currentScorerEpoch }
            : {}),
        },
        { status: error.status }
      );
    }

    reportApiError(error, { route: "/api/matches/[id]/events/batch/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

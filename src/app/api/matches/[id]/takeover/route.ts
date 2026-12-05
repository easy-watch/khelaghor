import { reportApiError } from "@/lib/observability/api-error";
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

  // H3: Require explicit confirmation to prevent accidental takeover
  let body: { confirm?: boolean } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    // empty body is treated as missing confirmation
  }
  if (body.confirm !== true) {
    return NextResponse.json(
      { error: bn.offline.takeoverConfirmRequired, code: "CONFIRMATION_REQUIRED" },
      { status: 400 }
    );
  }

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

    reportApiError(error, { route: "/api/matches/[id]/takeover/route.ts" });
    return NextResponse.json(
      { error: bn.scorer.takeoverFailed, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

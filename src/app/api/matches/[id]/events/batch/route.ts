import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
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
  if (!session?.user?.id) {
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
      userId: session.user.id,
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

    console.error("Error syncing match event batch:", error);
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

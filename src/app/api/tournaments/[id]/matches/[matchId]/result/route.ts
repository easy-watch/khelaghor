import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  getMatchForQuickResult,
  saveQuickResult,
  QuickResultServiceError,
} from "@/lib/match/quick-result-service";
import { bn } from "@/lib/i18n/bn";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; matchId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const { id: tournamentId, matchId } = await params;

  try {
    const data = await getMatchForQuickResult({
      tournamentId,
      matchId,
      userId: session.user.id,
    });

    return NextResponse.json(data);
  } catch (error) {
    if (error instanceof QuickResultServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/matches/[matchId]/result/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; matchId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const rateLimitResponse = await checkOrganizerWriteLimit(req, session.user.id);
  if (rateLimitResponse) return rateLimitResponse;

  const { id: tournamentId, matchId } = await params;

  try {
    const body = await req.json();
    const result = await saveQuickResult({
      tournamentId,
      matchId,
      input: body,
      userId: session.user.id,
    });

    return NextResponse.json({
      success: true,
      message: bn.quickResult.saveSuccess,
      ...result,
    });
  } catch (error) {
    if (error instanceof QuickResultServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/matches/[matchId]/result/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string; matchId: string }> }
) {
  return POST(req, context);
}

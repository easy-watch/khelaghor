import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  SCORER_SESSION_COOKIE,
  verifyScorerSessionToken,
} from "@/lib/auth/scorer-pin-service";
import {
  addInlinePlayer,
  QuickResultServiceError,
} from "@/lib/match/quick-result-service";
import { bn } from "@/lib/i18n/bn";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; teamId: string }> }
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

  const rateLimitResponse = await checkOrganizerWriteLimit(req, userId);
  if (rateLimitResponse) return rateLimitResponse;

  const { id: tournamentId, teamId } = await params;

  try {
    const body = await req.json();
    const squadMember = await addInlinePlayer({
      tournamentId,
      teamId,
      input: body,
      userId,
      staffId,
    });

    return NextResponse.json({
      success: true,
      message: bn.quickResult.inlineAddSuccess,
      squadMember,
    });
  } catch (error) {
    if (error instanceof QuickResultServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/teams/[teamId]/players/inline/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  updateMatchSchedule,
  recordWalkover,
  FixtureServiceError,
} from "@/lib/fixture/fixture-service";
import { bn } from "@/lib/i18n/bn";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";

export async function PATCH(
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

    // If walkover payload is provided
    if (body.action === "WALKOVER" || body.winnerTeamId) {
      const updatedMatch = await recordWalkover({
        tournamentId,
        matchId,
        userId: session.user.id,
        input: { winnerTeamId: body.winnerTeamId },
      });

      return NextResponse.json({
        success: true,
        message: bn.fixtures.walkoverSuccess,
        match: updatedMatch,
      });
    }

    // Otherwise, update schedule & ground
    const updatedMatch = await updateMatchSchedule({
      tournamentId,
      matchId,
      userId: session.user.id,
      input: {
        groundName: body.groundName,
        scheduledAt: body.scheduledAt,
      },
    });

    return NextResponse.json({
      success: true,
      message: bn.fixtures.scheduleUpdated,
      match: updatedMatch,
    });
  } catch (error) {
    if (error instanceof FixtureServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/matches/[matchId]/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  getTournamentLeaderboards,
  LeaderboardServiceError,
} from "@/lib/leaderboard/leaderboard-service";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { bn } from "@/lib/i18n/bn";

export const MAX_LEADERBOARD_LIMIT = 50;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tournamentId } = await params;
  const searchParams = req.nextUrl.searchParams;
  const limitParam = searchParams.get("limit");
  const rawLimit = limitParam ? parseInt(limitParam, 10) : 10;
  // Strictly enforce safe upper bound on leaderboard limit
  const limit = Math.min(
    Math.max(isNaN(rawLimit) || rawLimit < 1 ? 10 : rawLimit, 1),
    MAX_LEADERBOARD_LIMIT
  );

  // Authorization check: only authenticated staff can view leaderboards of DRAFT or ARCHIVED tournaments
  const session = await auth();
  let isStaff = false;
  if (session?.user?.id) {
    const authCheck = await checkStaffAuthority({
      tournamentId,
      userId: session.user.id,
      requiredRole: "SCORER",
    });
    isStaff = authCheck.authorized;
  }

  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId },
    select: { id: true, status: true, deletedAt: true },
  });

  if (!tournament || tournament.deletedAt !== null) {
    return NextResponse.json(
      { error: "Tournament not found", code: "NOT_FOUND" },
      { status: 404 }
    );
  }

  if (!isStaff && (tournament.status === "DRAFT" || tournament.status === "ARCHIVED")) {
    return NextResponse.json(
      { error: "Tournament not found", code: "NOT_FOUND" },
      { status: 404 }
    );
  }

  try {
    const leaderboards = await getTournamentLeaderboards(tournamentId, {
      limit,
    });

    return NextResponse.json({
      success: true,
      ...leaderboards,
    });
  } catch (error) {
    if (error instanceof LeaderboardServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/leaderboards/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

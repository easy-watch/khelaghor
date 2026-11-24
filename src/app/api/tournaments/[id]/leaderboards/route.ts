import { NextRequest, NextResponse } from "next/server";
import {
  getTournamentLeaderboards,
  LeaderboardServiceError,
} from "@/lib/leaderboard/leaderboard-service";
import { bn } from "@/lib/i18n/bn";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tournamentId } = await params;
  const searchParams = req.nextUrl.searchParams;
  const limitParam = searchParams.get("limit");
  const limit = limitParam ? parseInt(limitParam, 10) : 10;

  try {
    const leaderboards = await getTournamentLeaderboards(tournamentId, {
      limit: isNaN(limit) || limit < 1 ? 10 : limit,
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
    console.error("Unhandled error fetching leaderboards:", error);
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

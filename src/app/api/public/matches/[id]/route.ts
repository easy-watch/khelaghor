import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { reportApiError } from "@/lib/observability/api-error";
import { createCachedResponse } from "@/lib/http/etag";
import { toPublicMatchApi } from "@/lib/public/public-mappers";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
      const { id } = await params;

    const match = await db.match.findUnique({
      where: { id },
      select: {
        id: true,
        tournamentId: true,
        matchNo: true,
        roundNumber: true,
        roundName: true,
        groundName: true,
        scheduledAt: true,
        completedAt: true,
        status: true,
        scoringMode: true,
        winnerTeamId: true,
        resultType: true,
        marginRuns: true,
        marginWickets: true,
        marginBallsRemaining: true,
        ogImageUrl: true,
        ogVersion: true,
        deletedAt: true,
        tournament: {
          select: {
            id: true,
            slug: true,
            name: true,
            status: true,
            deletedAt: true,
          },
        },
        teamA: {
          select: { id: true, name: true, shortName: true, themeColor: true },
        },
        teamB: {
          select: { id: true, name: true, shortName: true, themeColor: true },
        },
        winnerTeam: {
          select: { id: true, name: true, shortName: true },
        },
        momPlayer: {
          select: {
            id: true,
            name: true,
            khelaghorId: true,
            photoUrl: true,
            isMinor: true,
            hidePhotoPublicly: true,
          },
        },
      },
    });

    // Guardrail: Never expose match if not found, soft-deleted, or tournament is DRAFT/ARCHIVED
    if (
      !match ||
      match.deletedAt !== null ||
      !match.tournament ||
      match.tournament.deletedAt !== null ||
      match.tournament.status === "DRAFT" ||
      match.tournament.status === "ARCHIVED"
    ) {
      return NextResponse.json(
        { error: "Match not found", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    // Explicit public serialization mapper: guarantees zero leakage of deletedAt or minor photos
    const publicData = toPublicMatchApi(match);

    // CDN caching helper: s-maxage=5, stale-while-revalidate=30, ETag + 304 Not Modified
    return createCachedResponse(publicData, req, {
      sMaxAge: 5,
      maxAge: 0,
      staleWhileRevalidate: 30,
    });
  } catch (error) {
    reportApiError(error, { route: "/api/public/matches/[id]" });
    return NextResponse.json(
      { error: "Internal server error", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

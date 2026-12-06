import { NextRequest, NextResponse } from "next/server";
import { reportApiError } from "@/lib/observability/api-error";
import { createCachedResponse } from "@/lib/http/etag";
import { getPublicTournamentHub } from "@/lib/public/public-hub-service";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, { params }: RouteContext) {
  try {
    const { slug } = await params;
    const data = await getPublicTournamentHub(slug);
    if (!data) {
      return NextResponse.json(
        { error: "Tournament not found", code: "NOT_FOUND" },
        { status: 404 },
      );
    }

    const responseData = {
      tournament: {
        id: data.tournament.id,
        slug: data.tournament.slug,
        name: data.tournament.name,
        format: data.tournament.format,
      },
      pointsTable: data.pointsTable.map((group) => ({
        groupName: group.groupName,
        formattedGroupName: group.formattedGroupName,
        standings: group.standings.map((standing) => ({
          rank: standing.rank,
          teamName: standing.teamName,
          shortName: standing.shortName,
          played: standing.played,
          won: standing.won,
          lost: standing.lost,
          tied: standing.tied,
          noResult: standing.noResult,
          points: standing.points,
          formattedNrr: standing.formattedNrr,
        })),
      })),
      leaderboards: {
        topRuns: data.leaderboards.topRuns.map((entry) => ({
          rank: entry.rank,
          playerName: entry.playerName,
          teamName: entry.teamName,
          runs: entry.runs,
          innings: entry.innings,
          highScore: entry.formattedHighScore,
          strikeRate: entry.formattedStrikeRate,
          hasPartialStats: entry.hasPartialStats,
        })),
        topWickets: data.leaderboards.topWickets.map((entry) => ({
          rank: entry.rank,
          playerName: entry.playerName,
          teamName: entry.teamName,
          wickets: entry.wickets,
          overs: entry.formattedOvers,
          runsConceded: entry.runsConceded,
          maidens: entry.maidens,
          economy: entry.formattedEconomy,
          bestBowling: entry.formattedBestBowling,
          hasPartialStats: entry.hasPartialStats,
        })),
        mostSixes: data.leaderboards.mostSixes.map((entry) => ({
          rank: entry.rank,
          playerName: entry.playerName,
          teamName: entry.teamName,
          sixes: entry.sixes,
          runs: entry.runs,
          hasPartialStats: entry.hasPartialStats,
        })),
        mostMom: data.leaderboards.mostMom.map((entry) => ({
          rank: entry.rank,
          playerName: entry.playerName,
          teamName: entry.teamName,
          momCount: entry.momCount,
          matchesPlayed: entry.matchesPlayed,
          impactPoints: entry.formattedTotalImpactPoints,
          hasPartialStats: entry.hasPartialStats,
        })),
      },
    };

    return createCachedResponse(responseData, request, {
      sMaxAge: 5,
      maxAge: 0,
      staleWhileRevalidate: 30,
    });
  } catch (error) {
    reportApiError(error, { route: "/api/public/tournaments/[slug]/hub" });
    return NextResponse.json(
      { error: "Internal server error", code: "INTERNAL_ERROR" },
      { status: 500 },
    );
  }
}

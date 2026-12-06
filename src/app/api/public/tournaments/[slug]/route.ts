import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { reportApiError } from "@/lib/observability/api-error";
import { createCachedResponse } from "@/lib/http/etag";
import { toPublicTournamentApi } from "@/lib/public/public-mappers";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
      const { slug } = await params;

    // Query tournament with explicit nested soft-delete safety
    const tournament = await db.tournament.findUnique({
      where: { slug },
      select: {
        id: true,
        slug: true,
        name: true,
        venue: true,
        district: true,
        upazila: true,
        startDate: true,
        pitchType: true,
        format: true,
        status: true,
        publicRegistrationOpen: true,
        ogImageUrl: true,
        ogVersion: true,
        rulesJson: true,
        deletedAt: true,
        teams: {
          where: { deletedAt: null, approvalStatus: "APPROVED" },
          select: {
            id: true,
            name: true,
            shortName: true,
            themeColor: true,
            isEliminated: true,
            registrationOrder: true,
            squad: {
              where: {
                isActive: true,
                player: { deletedAt: null },
              },
              select: {
                id: true,
                isCaptain: true,
                jerseyNo: true,
                player: {
                  select: {
                    id: true,
                    name: true,
                    khelaghorId: true,
                    playingRole: true,
                    isMinor: true,
                    hidePhotoPublicly: true,
                    isPublic: true,
                    photoUrl: true,
                    deletedAt: true,
                  },
                },
              },
              orderBy: [{ isCaptain: "desc" }, { jerseyNo: "asc" }, { createdAt: "asc" }],
            },
          },
        },
        matches: {
          where: { deletedAt: null },
          select: {
            id: true,
            matchNo: true,
            teamAId: true,
            teamBId: true,
            roundNumber: true,
            roundName: true,
            groundName: true,
            scheduledAt: true,
            status: true,
            winnerTeamId: true,
            resultType: true,
            marginRuns: true,
            marginWickets: true,
            ogImageUrl: true,
            ogVersion: true,
          },
        },
      },
    });

    // Guardrail: Never expose DRAFT, ARCHIVED, or soft-deleted tournaments on public routes
    if (
      !tournament ||
      tournament.deletedAt !== null ||
      tournament.status === "DRAFT" ||
      tournament.status === "ARCHIVED"
    ) {
      return NextResponse.json(
        { error: "Tournament not found", code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    // Explicit public serialization mapper: guarantees zero leakage of joinCode, credentials, or deletedAt
    const publicData = toPublicTournamentApi(tournament);
    const teamNames = new Map(publicData.teams.map((team) => [team.id, team.name]));
    const matchesWithTeams = publicData.matches.map((match) => {
      const source = tournament.matches.find((row) => row.id === match.id);
      return {
        ...match,
        teamAName: source?.teamAId ? teamNames.get(source.teamAId) ?? null : null,
        teamBName: source?.teamBId ? teamNames.get(source.teamBId) ?? null : null,
      };
    });

    // CDN caching helper: s-maxage=5, stale-while-revalidate=30, ETag + 304 Not Modified
    return createCachedResponse({ ...publicData, matches: matchesWithTeams }, req, {
      sMaxAge: 5,
      maxAge: 0,
      staleWhileRevalidate: 30,
    });
  } catch (error) {
    reportApiError(error, { route: "/api/public/tournaments/[slug]" });
    return NextResponse.json(
      { error: "Internal server error", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

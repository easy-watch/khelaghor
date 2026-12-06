import { NextRequest } from "next/server";
import { MatchStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { getPublicLiveMatchState } from "@/lib/public/public-hub-service";
import { createCachedResponse } from "@/lib/http/etag";
import { reportApiError } from "@/lib/observability/api-error";

export async function GET(request: NextRequest) {
  try {
    const parsedLimit = Number.parseInt(request.nextUrl.searchParams.get("limit") ?? "30", 10);
    const limit = Number.isFinite(parsedLimit) ? Math.max(1, Math.min(parsedLimit, 40)) : 30;
    const rows = await db.match.findMany({
      where: { deletedAt: null, status: MatchStatus.LIVE, isBye: false },
      select: { id: true },
      take: limit,
    });
    const states = await Promise.all(rows.map(({ id }) => getPublicLiveMatchState({ matchId: id })));
    const matches = states.flatMap((state) => {
      if (!state || state.status !== "LIVE") return [];
      const { match, tournament, innings1, innings2 } = state.scorecard;
      const current = innings2?.summary ?? innings1?.summary;
      return [{
        id: match.id,
        matchNo: match.matchNo,
        roundName: match.roundName,
        tournamentName: tournament.name,
        tournamentSlug: tournament.slug,
        teamA: match.teamA?.name ?? null,
        teamB: match.teamB?.name ?? null,
        score: current?.formattedScore ?? "—",
        overs: current?.overs ?? "0.0",
      }];
    });

    return createCachedResponse({ matches }, request, {
      sMaxAge: 2,
      maxAge: 0,
      staleWhileRevalidate: 3,
    });
  } catch (error) {
    reportApiError(error, { route: "/api/public/live-matches" });
    return Response.json({ error: "Internal server error", code: "INTERNAL_ERROR" }, { status: 500 });
  }
}

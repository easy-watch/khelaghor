import { NextRequest, NextResponse } from "next/server";
import { authenticateMobileAccessToken } from "@/lib/auth/mobile-session";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";
import { reportApiError } from "@/lib/observability/api-error";
import {
  getPlayerMergePreview,
  mergeDuplicatePlayers,
  PlayerMergeServiceError,
  searchPlayersForMerge,
} from "@/lib/player/player-merge-service";
import { MergePlayersInputSchema } from "@/lib/player/player-merge-schema";

const noStore = { "Cache-Control": "private, no-store, max-age=0" };
type RouteContext = { params: Promise<{ id: string }> };

async function mobileUserId(request: NextRequest): Promise<string | null> {
  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return null;
  const token = authorization.slice("Bearer ".length);
  if (!token || token.length > 12_000) return null;
  return authenticateMobileAccessToken(token);
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  const userId = await mobileUserId(request);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401, headers: noStore });
  }

  const { id: tournamentId } = await params;
  const playerId = request.nextUrl.searchParams.get("playerId");
  const query = request.nextUrl.searchParams.get("q");

  try {
    if (playerId) {
      const player = await getPlayerMergePreview({ tournamentId, playerId, userId });
      return NextResponse.json({ success: true, player }, { headers: noStore });
    }

    if (query !== null) {
      const players = await searchPlayersForMerge({ tournamentId, query, userId });
      return NextResponse.json({ success: true, players }, { headers: noStore });
    }

    return NextResponse.json({ success: true, players: [] }, { headers: noStore });
  } catch (error) {
    if (error instanceof PlayerMergeServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: noStore });
    }
    reportApiError(error, { route: "/api/mobile/organizer/tournaments/[id]/players/merge" });
    return NextResponse.json({ error: "Could not search players", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const userId = await mobileUserId(request);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401, headers: noStore });
  }

  const rateLimitResponse = await checkOrganizerWriteLimit(request, userId);
  if (rateLimitResponse) return rateLimitResponse;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request", code: "INVALID_REQUEST" }, { status: 400, headers: noStore });
  }

  const parsed = MergePlayersInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid players", code: "VALIDATION_ERROR" },
      { status: 400, headers: noStore },
    );
  }

  try {
    const { id: tournamentId } = await params;
    const result = await mergeDuplicatePlayers({ tournamentId, userId, ...parsed.data });
    return NextResponse.json(result, { headers: noStore });
  } catch (error) {
    if (error instanceof PlayerMergeServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: noStore });
    }
    reportApiError(error, { route: "/api/mobile/organizer/tournaments/[id]/players/merge" });
    return NextResponse.json({ error: "Could not merge players", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}

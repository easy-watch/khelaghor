import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  mergeDuplicatePlayers,
  searchPlayersForMerge,
  getPlayerMergePreview,
  PlayerMergeServiceError,
} from "@/lib/player/player-merge-service";
import { bn } from "@/lib/i18n/bn";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const { id: tournamentId } = await params;
  const searchParams = req.nextUrl.searchParams;
  const playerId = searchParams.get("playerId");
  const query = searchParams.get("q");

  try {
    if (playerId) {
      const preview = await getPlayerMergePreview({
        tournamentId,
        playerId,
        userId: session.user.id,
      });
      return NextResponse.json({ success: true, player: preview });
    }

    if (query !== null) {
      const players = await searchPlayersForMerge({
        tournamentId,
        query,
        userId: session.user.id,
      });
      return NextResponse.json({ success: true, players });
    }

    return NextResponse.json({ success: true, players: [] });
  } catch (error) {
    if (error instanceof PlayerMergeServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/players/merge/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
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

  const { id: tournamentId } = await params;

  try {
    const body = await req.json();
    const { primaryPlayerId, duplicatePlayerId } = body;

    const result = await mergeDuplicatePlayers({
      tournamentId,
      primaryPlayerId,
      duplicatePlayerId,
      userId: session.user.id,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof PlayerMergeServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/players/merge/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

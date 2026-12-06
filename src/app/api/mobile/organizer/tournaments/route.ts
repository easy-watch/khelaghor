import { NextRequest, NextResponse } from "next/server";
import { canCreateTournament } from "@/lib/auth/tournament-permission";
import { authenticateMobileAccessToken } from "@/lib/auth/mobile-session";
import { db } from "@/lib/db";
import { getOrganizerTournaments, createTournament, TournamentServiceError } from "@/lib/tournament/tournament-service";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";
import { reportApiError } from "@/lib/observability/api-error";

const noStore = { "Cache-Control": "private, no-store, max-age=0" };

async function mobileUserId(request: NextRequest): Promise<string | null> {
  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return null;
  const token = authorization.slice("Bearer ".length);
  if (!token || token.length > 12_000) return null;
  return authenticateMobileAccessToken(token);
}

export async function GET(request: NextRequest) {
  const userId = await mobileUserId(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401, headers: noStore });

  try {
    const tournaments = await getOrganizerTournaments(userId, { ownerOnly: true });
    return NextResponse.json({ tournaments }, { headers: noStore });
  } catch (error) {
    reportApiError(error, { route: "/api/mobile/organizer/tournaments" });
    return NextResponse.json({ error: "Could not load organizer tournaments", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}

export async function POST(request: NextRequest) {
  const userId = await mobileUserId(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401, headers: noStore });

  const rateLimitResponse = await checkOrganizerWriteLimit(request, userId);
  if (rateLimitResponse) return rateLimitResponse;

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request", code: "INVALID_REQUEST" }, { status: 400, headers: noStore });
    }

    const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, email: true } });
    if (!user) return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401, headers: noStore });
    const permitted = await canCreateTournament({ user });
    if (!permitted) {
      return NextResponse.json(
        { error: "Tournament creation access has not been approved", code: "TOURNAMENT_CREATION_FORBIDDEN" },
        { status: 403, headers: noStore },
      );
    }

    const tournament = await createTournament(body, userId);
    return NextResponse.json(
      { success: true, tournament, message: "Tournament created" },
      { status: 201, headers: noStore },
    );
  } catch (error) {
    if (error instanceof TournamentServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: noStore });
    }
    reportApiError(error, { route: "/api/mobile/organizer/tournaments" });
    return NextResponse.json({ error: "Could not create tournament", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}

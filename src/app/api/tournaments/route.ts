import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  createTournament,
  getOrganizerTournaments,
  TournamentServiceError,
} from "@/lib/tournament/tournament-service";
import { bn } from "@/lib/i18n/bn";
import { canCreateTournament } from "@/lib/auth/tournament-permission";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const tournaments = await getOrganizerTournaments(session.user.id);
  return NextResponse.json({ tournaments });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const rateLimitResponse = await checkOrganizerWriteLimit(req, session.user.id);
  if (rateLimitResponse) return rateLimitResponse;

  if (!(await canCreateTournament(session))) {
    return NextResponse.json(
      {
        error: bn.organizerDashboard.createPermissionHint,
        code: "TOURNAMENT_CREATION_FORBIDDEN",
      },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  try {
    const tournament = await createTournament(body, session.user.id);
    return NextResponse.json(
      {
        success: true,
        tournament,
        message: bn.tournament.createSuccess,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof TournamentServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

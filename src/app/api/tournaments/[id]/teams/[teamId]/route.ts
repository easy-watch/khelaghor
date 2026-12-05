import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  approveOrRejectTeam,
  toggleSquadLock,
  TeamServiceError,
} from "@/lib/team/team-service";
import { bn } from "@/lib/i18n/bn";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; teamId: string }> }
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

  const { id: tournamentId, teamId } = await params;

  let body: {
    action?: "APPROVE" | "REJECT";
    squadLocked?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  try {
    if (body.action === "APPROVE" || body.action === "REJECT") {
      const updated = await approveOrRejectTeam(
        tournamentId,
        teamId,
        body.action,
        session.user.id
      );
      return NextResponse.json({ success: true, team: updated });
    }

    if (typeof body.squadLocked === "boolean") {
      const updated = await toggleSquadLock(
        tournamentId,
        teamId,
        body.squadLocked,
        session.user.id
      );
      return NextResponse.json({ success: true, team: updated });
    }

    return NextResponse.json(
      { error: "No valid action or squadLocked property specified", code: "BAD_REQUEST" },
      { status: 400 }
    );
  } catch (error) {
    if (error instanceof TeamServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/teams/[teamId]/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

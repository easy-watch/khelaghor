import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { StaffAuthorizationError } from "@/lib/auth/staff";
import {
  revokeScorerPinLink,
  ScorerPinError,
} from "@/lib/auth/scorer-pin-service";
import { bn } from "@/lib/i18n/bn";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; staffId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const rateLimitResponse = await checkOrganizerWriteLimit(_req, session.user.id);
  if (rateLimitResponse) return rateLimitResponse;

  const { id: tournamentId, staffId } = await params;

  try {
    const revoked = await revokeScorerPinLink({
      tournamentId,
      staffId,
      actorUserId: session.user.id,
    });
    return NextResponse.json({ success: true, staff: revoked });
  } catch (error) {
    if (error instanceof StaffAuthorizationError || error instanceof ScorerPinError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/scorer-links/[staffId]/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

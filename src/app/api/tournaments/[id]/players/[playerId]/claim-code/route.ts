import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkStaffAuthority } from "@/lib/auth/staff";
import {
  generateOrganizerClaimCode,
  PlayerPassportError,
} from "@/lib/player/player-passport-service";
import { bn } from "@/lib/i18n/bn";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; playerId: string }> }
) {
  const { id: tournamentId, playerId } = await params;
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const staffCheck = await checkStaffAuthority({
    tournamentId,
    userId: session.user.id,
    requiredRole: "SCORER",
  });

  if (!staffCheck.authorized) {
    return NextResponse.json(
      {
        error: staffCheck.error?.message || bn.auth.unauthorizedStaff,
        code: staffCheck.error?.code || "UNAUTHORIZED",
      },
      { status: staffCheck.error?.status || 403 }
    );
  }

  const rateLimitResponse = await checkOrganizerWriteLimit(_req, session.user.id);
  if (rateLimitResponse) return rateLimitResponse;

  try {
    const result = await generateOrganizerClaimCode({
      playerId,
      organizerUserId: session.user.id,
      tournamentId,
    });

    return NextResponse.json(
      {
        success: true,
        claimCode: result.claimCode,
        expiresAt: result.expiresAt,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof PlayerPassportError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/players/[playerId]/claim-code/route.ts" });
    return NextResponse.json(
      { error: "Internal server error", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

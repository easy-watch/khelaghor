import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  softDeleteTournament,
  updateTournament,
  TournamentServiceError,
} from "@/lib/tournament/tournament-service";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { toPublicTournamentApi } from "@/lib/public/public-mappers";
import { bn } from "@/lib/i18n/bn";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // Authorization check: only authenticated staff can view DRAFT or ARCHIVED tournaments
  const session = await auth();
  let isStaff = false;
  if (session?.user?.id) {
    const authCheck = await checkStaffAuthority({
      tournamentId: id,
      userId: session.user.id,
      requiredRole: "SCORER",
    });
    isStaff = authCheck.authorized;
  }

  const tournament = await db.tournament.findUnique({
    where: { id },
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
      ogImageUrl: true,
      ogVersion: true,
      rulesJson: true,
      deletedAt: true,
      staff: {
        where: { isActive: true },
        select: { id: true, role: true, label: true },
      },
      teams: {
        where: { deletedAt: null, approvalStatus: "APPROVED" },
        select: {
          id: true,
          name: true,
          shortName: true,
          themeColor: true,
          registrationOrder: true,
          isEliminated: true,
        },
      },
      matches: {
        where: { deletedAt: null },
        select: {
          id: true,
          matchNo: true,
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

  if (!tournament || tournament.deletedAt !== null) {
    return NextResponse.json(
      { error: "Tournament not found", code: "NOT_FOUND" },
      { status: 404 }
    );
  }

  // Strictly enforce visibility: non-staff MUST receive 404 for DRAFT or ARCHIVED tournaments
  if (!isStaff && (tournament.status === "DRAFT" || tournament.status === "ARCHIVED")) {
    return NextResponse.json(
      { error: "Tournament not found", code: "NOT_FOUND" },
      { status: 404 }
    );
  }

  const safeTournament = toPublicTournamentApi(tournament);

  return NextResponse.json({ tournament: safeTournament });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const rateLimitResponse = await checkOrganizerWriteLimit(_req, session.user.id);
  if (rateLimitResponse) return rateLimitResponse;

  try {
    const result = await softDeleteTournament(id, session.user.id);
    return NextResponse.json({
      message: bn.tournament.deleteSuccess,
      ...result,
    });
  } catch (error) {
    if (error instanceof TournamentServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const rateLimitResponse = await checkOrganizerWriteLimit(req, session.user.id);
  if (rateLimitResponse) return rateLimitResponse;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  try {
    const tournament = await updateTournament(id, body, session.user.id);
    return NextResponse.json({
      message: "টুর্নামেন্টের তথ্য হালনাগাদ হয়েছে!",
      tournament,
    });
  } catch (error) {
    if (error instanceof TournamentServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

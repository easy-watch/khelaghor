import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  getTournamentGroupsAndPointsTable,
  GroupServiceError,
} from "@/lib/group/group-service";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { bn } from "@/lib/i18n/bn";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tournamentId } = await params;

  // Authorization check: only authenticated staff can view points table of DRAFT or ARCHIVED tournaments
  const session = await auth();
  let isStaff = false;
  if (session?.user?.id) {
    const authCheck = await checkStaffAuthority({
      tournamentId,
      userId: session.user.id,
      requiredRole: "SCORER",
    });
    isStaff = authCheck.authorized;
  }

  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId },
    select: { id: true, status: true, deletedAt: true },
  });

  if (!tournament || tournament.deletedAt !== null) {
    return NextResponse.json(
      { error: "Tournament not found", code: "NOT_FOUND" },
      { status: 404 }
    );
  }

  if (!isStaff && (tournament.status === "DRAFT" || tournament.status === "ARCHIVED")) {
    return NextResponse.json(
      { error: "Tournament not found", code: "NOT_FOUND" },
      { status: 404 }
    );
  }

  try {
    const data = await getTournamentGroupsAndPointsTable(tournamentId);
    return NextResponse.json({ success: true, ...data });
  } catch (error) {
    if (error instanceof GroupServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/points-table/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

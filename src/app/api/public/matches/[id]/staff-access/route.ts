import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { db } from "@/lib/db";
import { reportApiError } from "@/lib/observability/api-error";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const headers = { "Cache-Control": "private, no-store, max-age=0" };
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ isStaff: false }, { headers });
  }

  try {
    const { id: matchId } = await params;
    const match = await db.match.findFirst({
      where: { id: matchId, deletedAt: null, tournament: { deletedAt: null } },
      select: { tournamentId: true },
    });
    if (!match) return NextResponse.json({ isStaff: false }, { headers });

    const authority = await checkStaffAuthority({
      tournamentId: match.tournamentId,
      userId: session.user.id,
      requiredRole: "SCORER",
    });
    return NextResponse.json({ isStaff: authority.authorized }, { headers });
  } catch (error) {
    reportApiError(error, { route: "/api/public/matches/[id]/staff-access" });
    return NextResponse.json({ isStaff: false }, { status: 500, headers });
  }
}

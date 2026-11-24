import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  softDeleteTournament,
  TournamentServiceError,
} from "@/lib/tournament/tournament-service";
import { bn } from "@/lib/i18n/bn";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const tournament = await db.tournament.findUnique({
    where: { id },
    include: {
      staff: {
        where: { isActive: true },
        select: { id: true, userId: true, role: true, label: true },
      },
      teams: {
        where: { deletedAt: null },
        select: {
          id: true,
          name: true,
          shortName: true,
          themeColor: true,
          approvalStatus: true,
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

  return NextResponse.json({ tournament });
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
    console.error("Unhandled error deleting tournament:", error);
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

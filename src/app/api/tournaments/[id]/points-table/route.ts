import { NextRequest, NextResponse } from "next/server";
import {
  getTournamentGroupsAndPointsTable,
  GroupServiceError,
} from "@/lib/group/group-service";
import { bn } from "@/lib/i18n/bn";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tournamentId } = await params;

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
    console.error("Unhandled error fetching points table:", error);
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

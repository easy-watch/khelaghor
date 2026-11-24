import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { handleTournamentOgPresign } from "@/lib/storage/og-presign";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tournamentId } = await params;
  const session = await auth();

  const result = await handleTournamentOgPresign({
    tournamentId,
    userId: session?.user?.id,
  });

  if (!result.success) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status }
    );
  }

  return NextResponse.json(result);
}

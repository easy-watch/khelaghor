import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { handleMatchOgPresign } from "@/lib/storage/og-presign";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; matchId: string }> }
) {
  const { id: tournamentId, matchId } = await params;
  const session = await auth();

  const result = await handleMatchOgPresign({
    tournamentId,
    matchId,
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

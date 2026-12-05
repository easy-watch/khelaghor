import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";
import { handleTournamentOgPresign } from "@/lib/storage/og-presign";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tournamentId } = await params;
  const session = await auth();
  if (session?.user?.id) {
    const rateLimitResponse = await checkOrganizerWriteLimit(req, session.user.id);
    if (rateLimitResponse) return rateLimitResponse;
  }

  let body: { contentType?: string; contentLength?: number } = {};
  try {
    body = await req.json();
  } catch {
    // Body is optional
  }

  const result = await handleTournamentOgPresign({
    tournamentId,
    userId: session?.user?.id,
    contentType: body.contentType,
    contentLength: body.contentLength,
  });

  if (!result.success) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status }
    );
  }

  return NextResponse.json(result);
}

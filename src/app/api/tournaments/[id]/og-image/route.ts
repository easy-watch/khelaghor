import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";
import { handleSaveTournamentOgImage } from "@/lib/storage/og-presign";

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

  let body: { ogImageUrl?: string } = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  if (!body.ogImageUrl) {
    return NextResponse.json(
      { error: "ogImageUrl is required", code: "MISSING_OG_IMAGE_URL" },
      { status: 400 }
    );
  }

  const result = await handleSaveTournamentOgImage({
    tournamentId,
    userId: session?.user?.id,
    ogImageUrl: body.ogImageUrl,
  });

  if (!result.success) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status }
    );
  }

  return NextResponse.json(result);
}

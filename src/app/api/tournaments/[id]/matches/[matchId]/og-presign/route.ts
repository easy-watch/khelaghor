import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";
import {
  handleMatchOgPresign,
  handleSaveMatchOgImage,
} from "@/lib/storage/og-presign";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; matchId: string }> }
) {
  const { id: tournamentId, matchId } = await params;
  const session = await auth();
  const rateLimitResponse = await checkOrganizerWriteLimit(req, session?.user?.id);
  if (rateLimitResponse) return rateLimitResponse;

  let body: { contentType?: string; contentLength?: number } = {};
  try {
    body = await req.json();
  } catch {
    // Body is optional
  }

  const result = await handleMatchOgPresign({
    tournamentId,
    matchId,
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

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; matchId: string }> }
) {
  const { id: tournamentId, matchId } = await params;
  const session = await auth();
  const rateLimitResponse = await checkOrganizerWriteLimit(req, session?.user?.id);
  if (rateLimitResponse) return rateLimitResponse;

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

  const result = await handleSaveMatchOgImage({
    tournamentId,
    matchId,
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

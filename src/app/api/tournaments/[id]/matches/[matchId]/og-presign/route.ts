import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  handleMatchOgPresign,
  handleSaveMatchOgImage,
} from "@/lib/storage/og-presign";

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

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; matchId: string }> }
) {
  const { id: tournamentId, matchId } = await params;
  const session = await auth();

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

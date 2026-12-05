import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";
import { handleMatchOgPresign } from "@/lib/storage/og-presign";
import { z } from "zod";

const UploadPresignRequestSchema = z.object({
  tournamentId: z.string().min(1, "tournamentId is required"),
  matchId: z.string().min(1, "matchId is required"),
  contentType: z.literal("image/webp").default("image/webp"),
  contentLength: z.number().int().positive().max(500 * 1024).optional(),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (session?.user?.id) {
    const rateLimitResponse = await checkOrganizerWriteLimit(req, session.user.id);
    if (rateLimitResponse) return rateLimitResponse;
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const parsed = UploadPresignRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid request data",
        details: parsed.error.issues,
        code: "VALIDATION_ERROR",
      },
      { status: 400 }
    );
  }

  const { tournamentId, matchId, contentType, contentLength } = parsed.data;

  const result = await handleMatchOgPresign({
    tournamentId,
    matchId,
    userId: session?.user?.id,
    contentType,
    contentLength,
  });

  if (!result.success) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: result.status }
    );
  }

  return NextResponse.json(result);
}

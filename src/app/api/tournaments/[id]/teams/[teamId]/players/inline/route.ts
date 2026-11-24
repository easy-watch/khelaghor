import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  addInlinePlayer,
  QuickResultServiceError,
} from "@/lib/match/quick-result-service";
import { bn } from "@/lib/i18n/bn";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; teamId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const { id: tournamentId, teamId } = await params;

  try {
    const body = await req.json();
    const squadMember = await addInlinePlayer({
      tournamentId,
      teamId,
      input: body,
      userId: session.user.id,
    });

    return NextResponse.json({
      success: true,
      message: bn.quickResult.inlineAddSuccess,
      squadMember,
    });
  } catch (error) {
    if (error instanceof QuickResultServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("Error adding inline player:", error);
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

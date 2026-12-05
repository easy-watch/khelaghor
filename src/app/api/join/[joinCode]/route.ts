import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { joinTeamAsPlayer, TeamServiceError } from "@/lib/team/team-service";
import { getClientIp } from "@/lib/http/client-ip";
import { bn } from "@/lib/i18n/bn";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ joinCode: string }> }
) {
  const { joinCode } = await params;
  const clientIp = getClientIp(req);
  const session = await auth();

  try {
    const body = await req.json();
    const result = await joinTeamAsPlayer({
      joinCode,
      rawInput: body,
      userId: session?.user?.id ?? null,
      clientIp,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof TeamServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }

    reportApiError(error, { route: "/api/join/[joinCode]/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

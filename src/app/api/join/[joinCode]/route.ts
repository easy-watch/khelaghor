import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getTeamJoinDetails, joinTeamAsPlayer, TeamServiceError } from "@/lib/team/team-service";
import { getClientIp } from "@/lib/http/client-ip";
import { bn } from "@/lib/i18n/bn";
import { rateLimiter, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";

const noStore = { "Cache-Control": "private, no-store, max-age=0" };
function rateLimitHeaders(rateHeaders: HeadersInit): Headers {
  const headers = new Headers(rateHeaders);
  headers.set("Cache-Control", noStore["Cache-Control"]);
  return headers;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ joinCode: string }> }
) {
  const { joinCode } = await params;
  const clientIp = getClientIp(req);
  const rateCheck = await rateLimiter.checkAsync(
    `squad-lookup:${clientIp}`,
    RATE_LIMIT_PRESETS.SQUAD_LOOKUP
  );
  if (!rateCheck.success) {
    return NextResponse.json(
      { error: bn.rateLimit.tooManyRequests, code: "RATE_LIMITED" },
      { status: 429, headers: rateLimitHeaders(rateCheck.headers) }
    );
  }

  try {
    const data = await getTeamJoinDetails(joinCode);
    return NextResponse.json({
      success: true,
      team: {
        id: data.team.id,
        name: data.team.name,
        approvalStatus: data.team.approvalStatus,
        registrationOpen: data.team.registrationOpen,
      },
      tournament: { id: data.tournament.id, name: data.tournament.name },
      squadCount: data.squad.length,
      maxPlayers: data.maxPlayers,
      isLocked: data.isLocked,
    }, { headers: rateLimitHeaders(rateCheck.headers) });
  } catch (error) {
    if (error instanceof TeamServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status, headers: noStore }
      );
    }
    reportApiError(error, { route: "/api/join/[joinCode]/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500, headers: noStore }
    );
  }
}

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

    return NextResponse.json(result, { status: 201, headers: noStore });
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

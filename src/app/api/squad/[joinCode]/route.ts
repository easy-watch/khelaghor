import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import {
  getTeamByJoinCode,
  submitCaptainSquad,
  TeamServiceError,
} from "@/lib/team/team-service";
import { bn } from "@/lib/i18n/bn";

import { rateLimiter, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/http/client-ip";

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
      { status: 429, headers: rateCheck.headers }
    );
  }

  try {
    const data = await getTeamByJoinCode(joinCode);
    return NextResponse.json({ success: true, ...data }, { headers: rateCheck.headers });
  } catch (error) {
    if (error instanceof TeamServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/squad/[joinCode]/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ joinCode: string }> }
) {
  const { joinCode } = await params;
  const clientIp = getClientIp(req);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  try {
    const result = await submitCaptainSquad(joinCode, body, clientIp);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof TeamServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/squad/[joinCode]/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

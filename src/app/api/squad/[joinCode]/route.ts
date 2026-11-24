import { NextRequest, NextResponse } from "next/server";
import {
  getTeamByJoinCode,
  submitCaptainSquad,
  TeamServiceError,
} from "@/lib/team/team-service";
import { bn } from "@/lib/i18n/bn";

import { rateLimiter, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) {
    return realIp.trim();
  }
  return "127.0.0.1";
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ joinCode: string }> }
) {
  const { joinCode } = await params;
  const clientIp = getClientIp(req);

  const rateCheck = rateLimiter.check(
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
    console.error("Unhandled error fetching squad:", error);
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
    console.error("Unhandled error submitting squad:", error);
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

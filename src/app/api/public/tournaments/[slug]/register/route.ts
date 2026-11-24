import { NextRequest, NextResponse } from "next/server";
import {
  registerPublicTeam,
  TeamServiceError,
} from "@/lib/team/team-service";
import { bn } from "@/lib/i18n/bn";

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

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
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
    const result = await registerPublicTeam(slug, body, clientIp);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof TeamServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    console.error("Unhandled error in public team registration:", error);
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

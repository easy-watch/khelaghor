import { NextRequest, NextResponse } from "next/server";
import {
  registerPublicTeam,
  TeamServiceError,
} from "@/lib/team/team-service";
import { getClientIp } from "@/lib/http/client-ip";
import { bn } from "@/lib/i18n/bn";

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

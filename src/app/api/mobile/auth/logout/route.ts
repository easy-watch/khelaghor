import { NextRequest, NextResponse } from "next/server";
import { revokeMobileRefreshToken } from "@/lib/auth/mobile-session";

const noStore = { "Cache-Control": "private, no-store, max-age=0" };

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    await revokeMobileRefreshToken(typeof body?.refreshToken === "string" ? body.refreshToken : null);
  } catch {
    // Logout is idempotent; clear the local device token even if the request body is absent.
  }
  return NextResponse.json({ signedOut: true }, { headers: noStore });
}

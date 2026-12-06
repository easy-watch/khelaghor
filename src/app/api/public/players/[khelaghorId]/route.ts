import { NextRequest, NextResponse } from "next/server";
import { getClientIp } from "@/lib/http/client-ip";
import { reportApiError } from "@/lib/observability/api-error";
import {
  getPublicPlayerPassport,
  passportLookupRateLimiter,
  PlayerPassportError,
} from "@/lib/player/player-passport-service";

const noStore = { "Cache-Control": "private, no-store, max-age=0" };
const lookupLimit = { limit: 60, windowMs: 60_000 };

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ khelaghorId: string }> },
) {
  const ip = getClientIp(request);
  const rateLimit = await passportLookupRateLimiter.checkAsync(`passport:${ip}`, lookupLimit);
  if (!rateLimit.success) {
    return NextResponse.json(
      { error: "অনেকবার খোঁজ করা হয়েছে। একটু পরে আবার চেষ্টা করুন।", code: "RATE_LIMITED" },
      { status: 429, headers: { ...rateLimit.headers, ...noStore } },
    );
  }

  try {
    const { khelaghorId } = await params;
    const result = await getPublicPlayerPassport(khelaghorId);
    if (result.status === "NOT_FOUND") {
      return NextResponse.json(
        { error: "এই Khelaghor ID-তে কোনো পাবলিক খেলোয়াড় পাওয়া যায়নি।", code: "PLAYER_NOT_FOUND" },
        { status: 404, headers: noStore },
      );
    }
    if (result.status === "MERGED") {
      return NextResponse.json(result, { headers: noStore });
    }
    return NextResponse.json(result, { headers: noStore });
  } catch (error) {
    if (error instanceof PlayerPassportError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status, headers: noStore },
      );
    }
    reportApiError(error, { route: "/api/public/players/[khelaghorId]" });
    return NextResponse.json(
      { error: "খেলোয়াড়ের পাসপোর্ট আনা যায়নি।", code: "INTERNAL_ERROR" },
      { status: 500, headers: noStore },
    );
  }
}

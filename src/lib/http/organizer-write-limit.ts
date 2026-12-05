import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "@/lib/http/client-ip";
import { RATE_LIMIT_PRESETS, rateLimiter } from "@/lib/rate-limit";

/** Apply generous account/network limits; IP-only mode supports PIN-session scorer writes. */
export async function checkOrganizerWriteLimit(
  request: NextRequest,
  userId?: string | null
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const [userLimit, ipLimit] = await Promise.all([
    userId
      ? rateLimiter.checkAsync(
          `organizer-write:user:${userId}`,
          RATE_LIMIT_PRESETS.ORGANIZER_WRITE_USER
        )
      : Promise.resolve(null),
    rateLimiter.checkAsync(
      `organizer-write:ip:${ip}`,
      RATE_LIMIT_PRESETS.ORGANIZER_WRITE_IP
    ),
  ]);
  const exceeded =
    (userLimit && !userLimit.success ? userLimit : null) ??
    (!ipLimit.success ? ipLimit : null);
  if (!exceeded) return null;

  return NextResponse.json(
    { error: "অনেক বেশি পরিবর্তনের অনুরোধ হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।", code: "RATE_LIMITED" },
    { status: 429, headers: exceeded.headers }
  );
}

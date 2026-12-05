import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { reportApiError } from "@/lib/observability/api-error";

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!secret || !authorization?.startsWith("Bearer ")) return false;

  const supplied = Buffer.from(authorization.slice("Bearer ".length));
  const expected = Buffer.from(secret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    if (process.env.NODE_ENV === "production" && !process.env.CRON_SECRET) {
      throw new Error("CRON_SECRET is required in production");
    }

    const [rateLimitBuckets, analyticsEvents] = await Promise.all([
      db.rateLimitBucket.deleteMany({
        where: { expiresAt: { lt: new Date(Date.now() - 60 * 60 * 1000) } },
      }),
      db.analyticsEvent.deleteMany({
        where: { createdAt: { lt: new Date(Date.now() - 180 * 24 * 60 * 60 * 1000) } },
      }),
    ]);

    return NextResponse.json({
      success: true,
      deleted: {
        rateLimitBuckets: rateLimitBuckets.count,
        analyticsEvents: analyticsEvents.count,
      },
    });
  } catch (error) {
    reportApiError(error, { route: "/api/cron/cleanup" });
    return NextResponse.json({ error: "Cleanup failed" }, { status: 500 });
  }
}

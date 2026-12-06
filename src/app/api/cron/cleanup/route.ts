import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { StaffRole } from "@prisma/client";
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
    const now = new Date();
    const [rateLimitBuckets, analyticsEvents, expiredScorerLinks, expiredNonces, staleMobileSessions] = await Promise.all([
      db.rateLimitBucket.deleteMany({
        where: { expiresAt: { lt: new Date(now.getTime() - 60 * 60 * 1000) } },
      }),
      db.analyticsEvent.deleteMany({
        where: { createdAt: { lt: new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000) } },
      }),
      db.tournamentStaff.updateMany({
        where: {
          role: StaffRole.SCORER,
          userId: null,
          isActive: true,
          pinExpiresAt: { lte: now },
        },
        data: {
          isActive: false,
          scorerPinHash: null,
          pinTokenHash: null,
        },
      }),
      db.mobileAuthNonce.deleteMany({
        where: { expiresAt: { lt: now } },
      }),
      db.mobileSession.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: now } },
            { revokedAt: { lt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) } },
          ],
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      deleted: {
        rateLimitBuckets: rateLimitBuckets.count,
        analyticsEvents: analyticsEvents.count,
        expiredScorerLinks: expiredScorerLinks.count,
        expiredNonces: expiredNonces.count,
        staleMobileSessions: staleMobileSessions.count,
      },
    });
  } catch (error) {
    reportApiError(error, { route: "/api/cron/cleanup" });
    return NextResponse.json({ error: "Cleanup failed" }, { status: 500 });
  }
}

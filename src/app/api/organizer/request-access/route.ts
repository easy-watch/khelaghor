import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";
import { reportApiError } from "@/lib/observability/api-error";

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Unauthorized", code: "UNAUTHORIZED" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rateLimitResponse = await checkOrganizerWriteLimit(request, session.user.id);
  if (rateLimitResponse) return rateLimitResponse;

  try {
    const user = await db.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        email: true,
        canCreateTournament: true,
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "User record not found", code: "USER_NOT_FOUND" },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!user.email && session.user.email) {
      await db.user.updateMany({
        where: { id: user.id, email: null },
        data: {
          email: session.user.email.trim().toLowerCase(),
        },
      });
    }

    if (!user.canCreateTournament) {
      await db.user.updateMany({
        where: {
          id: user.id,
          canCreateTournament: false,
          accessRequestedAt: null,
        },
        data: { accessRequestedAt: new Date() },
      });
    }

    return NextResponse.json(
      { requested: true, alreadyApproved: user.canCreateTournament },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    reportApiError(error, { route: "/api/organizer/request-access/route.ts" });
    return NextResponse.json(
      { error: "Failed to submit access request", code: "INTERNAL_ERROR" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

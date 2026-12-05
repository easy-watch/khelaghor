import { reportApiError } from "@/lib/observability/api-error";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkFounderAuthority } from "@/lib/auth/founder";
import { getFounderStats } from "@/lib/analytics/analytics-service";
import { bn } from "@/lib/i18n/bn";

/**
 * Founder Stats JSON API Endpoint.
 * Strictly gated to authenticated users whose email is in FOUNDER_EMAILS / ADMIN_EMAILS.
 * Non-founders receive explicit 403; unauthenticated users receive 401.
 */
export async function GET() {
  const session = await auth();
  const authResult = checkFounderAuthority(session);

  if (!authResult.authorized) {
    return NextResponse.json(
      {
        error: authResult.message || bn.founder.forbiddenDesc,
        code: authResult.code,
      },
      { status: authResult.status }
    );
  }

  try {
    const stats = await getFounderStats();
    return NextResponse.json({
      success: true,
      ...stats,
    });
  } catch (error) {
    reportApiError(error, { route: "/api/founder/stats/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

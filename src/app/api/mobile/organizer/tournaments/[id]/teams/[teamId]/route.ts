import { NextRequest, NextResponse } from "next/server";
import { authenticateMobileAccessToken } from "@/lib/auth/mobile-session";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";
import { reportApiError } from "@/lib/observability/api-error";
import { approveOrRejectTeam, TeamServiceError, toggleSquadLock } from "@/lib/team/team-service";

const noStore = { "Cache-Control": "private, no-store, max-age=0" };
type RouteContext = { params: Promise<{ id: string; teamId: string }> };

async function mobileUserId(request: NextRequest): Promise<string | null> {
  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return null;
  const token = authorization.slice("Bearer ".length);
  if (!token || token.length > 12_000) return null;
  return authenticateMobileAccessToken(token);
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const userId = await mobileUserId(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401, headers: noStore });
  const rateLimitResponse = await checkOrganizerWriteLimit(request, userId);
  if (rateLimitResponse) return rateLimitResponse;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request", code: "INVALID_REQUEST" }, { status: 400, headers: noStore });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "A team action is required", code: "INVALID_REQUEST" }, { status: 400, headers: noStore });
  }

  try {
    const { id, teamId } = await params;
    const actionBody = body as { action?: unknown; squadLocked?: unknown };
    let team;
    if (actionBody.action === "APPROVE" || actionBody.action === "REJECT") {
      team = await approveOrRejectTeam(id, teamId, actionBody.action, userId);
    } else if (typeof actionBody.squadLocked === "boolean") {
      team = await toggleSquadLock(id, teamId, actionBody.squadLocked, userId);
    } else {
      return NextResponse.json({ error: "Invalid team action", code: "INVALID_REQUEST" }, { status: 400, headers: noStore });
    }
    return NextResponse.json({ success: true, team }, { headers: noStore });
  } catch (error) {
    if (error instanceof TeamServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: noStore });
    }
    reportApiError(error, { route: "/api/mobile/organizer/tournaments/[id]/teams/[teamId]" });
    return NextResponse.json({ error: "Could not update team", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}

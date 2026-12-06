import { NextRequest, NextResponse } from "next/server";
import { authenticateMobileAccessToken } from "@/lib/auth/mobile-session";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";
import { reportApiError } from "@/lib/observability/api-error";
import { bulkAddTeams, getTournamentTeams, TeamServiceError } from "@/lib/team/team-service";

const noStore = { "Cache-Control": "private, no-store, max-age=0" };
type RouteContext = { params: Promise<{ id: string }> };

async function mobileUserId(request: NextRequest): Promise<string | null> {
  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return null;
  const token = authorization.slice("Bearer ".length);
  if (!token || token.length > 12_000) return null;
  return authenticateMobileAccessToken(token);
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  const userId = await mobileUserId(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401, headers: noStore });

  try {
    const { id } = await params;
    const teams = await getTournamentTeams(id, userId);
    const safeTeams = teams.map((team) => ({
      id: team.id,
      name: team.name,
      approvalStatus: team.approvalStatus,
      squadLocked: team.squadLocked,
      registrationOrder: team.registrationOrder,
      groupName: team.groupName,
      _count: { squad: team._count.squad },
    }));
    return NextResponse.json({ success: true, teams: safeTeams }, { headers: noStore });
  } catch (error) {
    if (error instanceof TeamServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: noStore });
    }
    reportApiError(error, { route: "/api/mobile/organizer/tournaments/[id]/teams" });
    return NextResponse.json({ error: "Could not load teams", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}

export async function POST(request: NextRequest, { params }: RouteContext) {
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
  if (!body || typeof body !== "object" || typeof (body as { teamNamesText?: unknown }).teamNamesText !== "string") {
    return NextResponse.json({ error: "Team names are required", code: "INVALID_REQUEST" }, { status: 400, headers: noStore });
  }

  try {
    const { id } = await params;
    const teams = await bulkAddTeams(id, (body as { teamNamesText: string }).teamNamesText, userId);
    return NextResponse.json({ success: true, teams, count: teams.length }, { status: 201, headers: noStore });
  } catch (error) {
    if (error instanceof TeamServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: noStore });
    }
    reportApiError(error, { route: "/api/mobile/organizer/tournaments/[id]/teams" });
    return NextResponse.json({ error: "Could not add teams", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}

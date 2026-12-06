import { NextRequest, NextResponse } from "next/server";
import { authenticateMobileAccessToken } from "@/lib/auth/mobile-session";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";
import { reportApiError } from "@/lib/observability/api-error";
import {
  assignTournamentGroups,
  autoDrawGroups,
  generateGroupFixtures,
  getTournamentGroupsAndPointsTable,
  GroupServiceError,
  seedCrossKnockoutMatches,
} from "@/lib/group/group-service";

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
    const data = await getTournamentGroupsAndPointsTable(id);
    const safeData = {
      success: true,
      rules: data.rules,
      groups: data.groups.map((group) => ({
        groupName: group.groupName,
        formattedGroupName: group.formattedGroupName,
        standings: group.standings.map((standing) => ({
          teamId: standing.teamId,
          teamName: standing.teamName,
          shortName: standing.shortName,
          played: standing.played,
          won: standing.won,
          lost: standing.lost,
          tied: standing.tied,
          noResult: standing.noResult,
          points: standing.points,
          formattedNrr: standing.formattedNrr,
          rank: standing.rank,
        })),
      })),
      totalApprovedTeams: data.totalApprovedTeams,
      totalGroupMatches: data.totalGroupMatches,
      completedGroupMatches: data.completedGroupMatches,
      hasKnockoutStarted: data.hasKnockoutStarted,
      canAdvanceKnockout: data.canAdvanceKnockout,
    };
    return NextResponse.json(safeData, { headers: noStore });
  } catch (error) {
    if (error instanceof GroupServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: noStore });
    }
    reportApiError(error, { route: "/api/mobile/organizer/tournaments/[id]/groups" });
    return NextResponse.json({ error: "Could not load groups", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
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

  const payload = body as { action?: unknown; [key: string]: unknown };
  const action = payload.action;
  const { id: tournamentId } = await params;

  try {
    if (action === "ASSIGN") {
      if (!Array.isArray(payload.assignments)) {
        return NextResponse.json({ error: "গ্রুপ অ্যাসাইনমেন্টের তালিকা দিন", code: "INVALID_INPUT" }, { status: 400, headers: noStore });
      }
      const assignments = payload.assignments.filter((item): item is { teamId: string; groupName: string } =>
        Boolean(item && typeof item === "object" && typeof (item as { teamId?: unknown }).teamId === "string" && typeof (item as { groupName?: unknown }).groupName === "string"),
      );
      const result = await assignTournamentGroups({ tournamentId, userId, assignments });
      return NextResponse.json({ ...result, message: "গ্রুপ অ্যাসাইনমেন্ট সংরক্ষিত হয়েছে।" }, { headers: noStore });
    }

    if (action === "AUTO_DRAW") {
      const groupCount = Number(payload.groupCount) || 2;
      const mode = payload.mode === "RANDOM" || payload.mode === "REGISTRATION_ORDER" ? payload.mode : "BALANCED";
      const result = await autoDrawGroups({ tournamentId, userId, groupCount, mode });
      return NextResponse.json({ ...result, message: "গ্রুপ ড্র সম্পন্ন হয়েছে।" }, { headers: noStore });
    }

    if (action === "GENERATE_FIXTURES") {
      const result = await generateGroupFixtures({
        tournamentId,
        userId,
        groundName: typeof payload.groundName === "string" ? payload.groundName : undefined,
      });
      return NextResponse.json({ ...result, message: "গ্রুপ পর্বের ফিক্সচার তৈরি হয়েছে।" }, { headers: noStore });
    }

    if (action === "SEED_KNOCKOUT") {
      const result = await seedCrossKnockoutMatches({ tournamentId, userId });
      return NextResponse.json({ ...result, message: "ক্রস নকআউট ম্যাচ তৈরি হয়েছে।" }, { headers: noStore });
    }

    return NextResponse.json({ error: "অবৈধ গ্রুপ অ্যাকশন", code: "INVALID_ACTION" }, { status: 400, headers: noStore });
  } catch (error) {
    if (error instanceof GroupServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: noStore });
    }
    reportApiError(error, { route: "/api/mobile/organizer/tournaments/[id]/groups" });
    return NextResponse.json({ error: "গ্রুপ পরিবর্তন করা যায়নি", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}

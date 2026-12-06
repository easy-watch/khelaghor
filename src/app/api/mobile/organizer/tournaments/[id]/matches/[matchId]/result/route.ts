import { NextRequest, NextResponse } from "next/server";
import { authenticateMobileAccessToken } from "@/lib/auth/mobile-session";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";
import { reportApiError } from "@/lib/observability/api-error";
import { QuickResultServiceError, getMatchForQuickResult, saveQuickResult } from "@/lib/match/quick-result-service";
import { SaveQuickResultSchema } from "@/lib/match/quick-result-schema";

const noStore = { "Cache-Control": "private, no-store, max-age=0" };
type RouteContext = { params: Promise<{ id: string; matchId: string }> };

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
    const { id, matchId } = await params;
    const result = await getMatchForQuickResult({ tournamentId: id, matchId, userId });
    const teamA = result.match.teamA;
    const teamB = result.match.teamB;
    return NextResponse.json({
      tournament: { id: result.tournament.id, name: result.tournament.name, format: result.tournament.format },
      match: {
        id: result.match.id,
        matchNo: result.match.matchNo,
        roundNumber: result.match.roundNumber,
        roundName: result.match.roundName,
        status: result.match.status,
        ogVersion: result.match.ogVersion,
        winnerTeamId: result.match.winnerTeamId,
        resultType: result.match.resultType,
        teamA: teamA ? { id: teamA.id, name: teamA.name } : null,
        teamB: teamB ? { id: teamB.id, name: teamB.name } : null,
        innings: result.match.innings.map((innings) => ({
          inningsNo: innings.inningsNo,
          battingTeamId: innings.battingTeamId,
          bowlingTeamId: innings.bowlingTeamId,
          runs: innings.runs,
          wickets: innings.wickets,
          legalBalls: innings.legalBalls,
        })),
      },
      rules: {
        ballsPerOver: (result.rules as { ballsPerOver?: number } | null)?.ballsPerOver ?? 6,
        oversPerInnings: (result.rules as { oversPerInnings?: number } | null)?.oversPerInnings ?? 8,
        playersPerTeam: (result.rules as { playersPerTeam?: number } | null)?.playersPerTeam ?? 9,
        lastManStands: (result.rules as { lastManStands?: boolean } | null)?.lastManStands ?? true,
      },
      isDownstreamLocked: result.isDownstreamLocked,
    }, { headers: noStore });
  } catch (error) {
    if (error instanceof QuickResultServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: noStore });
    }
    reportApiError(error, { route: "/api/mobile/organizer/tournaments/[id]/matches/[matchId]/result" });
    return NextResponse.json({ error: "Could not load match result", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const userId = await mobileUserId(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401, headers: noStore });
  const rateLimitResponse = await checkOrganizerWriteLimit(request, userId);
  if (rateLimitResponse) return rateLimitResponse;

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request", code: "INVALID_REQUEST" }, { status: 400, headers: noStore });
  }
  const parsed = SaveQuickResultSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid match result", code: "VALIDATION_ERROR" },
      { status: 400, headers: noStore },
    );
  }

  try {
    const { id, matchId } = await params;
    const result = await saveQuickResult({
      tournamentId: id,
      matchId,
      input: parsed.data,
      userId,
    });
    return NextResponse.json({ success: true, match: { id: result.match.id, status: result.match.status } }, { headers: noStore });
  } catch (error) {
    if (error instanceof QuickResultServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: noStore });
    }
    reportApiError(error, { route: "/api/mobile/organizer/tournaments/[id]/matches/[matchId]/result" });
    return NextResponse.json({ error: "Could not save match result", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}

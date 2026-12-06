import { NextRequest, NextResponse } from "next/server";
import { authenticateMobileAccessToken } from "@/lib/auth/mobile-session";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";
import { reportApiError } from "@/lib/observability/api-error";
import { FixtureServiceError, generateFixtures, getEligibleTeamsForRound, getTournamentFixtures } from "@/lib/fixture/fixture-service";
import { GenerateFixturesSchema } from "@/lib/fixture/fixture-schema";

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
    const fixtures = await getTournamentFixtures({ tournamentId: id, userId });
    const nextRoundNumber = fixtures.maxRoundNumber + 1;
    const { eligibleTeams } = await getEligibleTeamsForRound(id, nextRoundNumber);
    const rounds = fixtures.rounds.map((round) => ({
      roundNumber: round.roundNumber,
      roundName: round.roundName,
      isCompleted: round.isCompleted,
      matches: round.matches.map((match) => ({
        id: match.id,
        matchNo: match.matchNo,
        roundNumber: match.roundNumber,
        roundName: match.roundName,
        status: match.status,
        isBye: match.isBye,
        teamA: match.teamA ? { name: match.teamA.name } : null,
        teamB: match.teamB ? { name: match.teamB.name } : null,
      })),
    }));
    return NextResponse.json({
      success: true,
      tournament: { id: fixtures.tournament.id, name: fixtures.tournament.name, slug: fixtures.tournament.slug },
      rounds,
      maxRoundNumber: fixtures.maxRoundNumber,
      eligibleTeams: eligibleTeams.map((team) => ({ id: team.id, name: team.name })),
    }, { headers: noStore });
  } catch (error) {
    if (error instanceof FixtureServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: noStore });
    }
    reportApiError(error, { route: "/api/mobile/organizer/tournaments/[id]/fixtures" });
    return NextResponse.json({ error: "Could not load fixtures", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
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
  const parsedInput = GenerateFixturesSchema.safeParse(input);
  if (!parsedInput.success) {
    return NextResponse.json(
      { error: parsedInput.error.issues[0]?.message ?? "Invalid fixture settings", code: "VALIDATION_ERROR" },
      { status: 400, headers: noStore },
    );
  }

  try {
    const { id } = await params;
    const result = await generateFixtures({ tournamentId: id, userId, input: parsedInput.data });
    return NextResponse.json({ success: true, ...result }, { headers: noStore });
  } catch (error) {
    if (error instanceof FixtureServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status, headers: noStore });
    }
    reportApiError(error, { route: "/api/mobile/organizer/tournaments/[id]/fixtures" });
    return NextResponse.json({ error: "Could not generate fixtures", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}

import { reportApiError } from "@/lib/observability/api-error";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  getTournamentGroupsAndPointsTable,
  assignTournamentGroups,
  autoDrawGroups,
  generateGroupFixtures,
  seedCrossKnockoutMatches,
  GroupServiceError,
} from "@/lib/group/group-service";
import { bn } from "@/lib/i18n/bn";
import { checkOrganizerWriteLimit } from "@/lib/http/organizer-write-limit";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tournamentId } = await params;

  try {
    const data = await getTournamentGroupsAndPointsTable(tournamentId);
    return NextResponse.json({ success: true, ...data });
  } catch (error) {
    if (error instanceof GroupServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/groups/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: bn.auth.loginRequired, code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }

  const rateLimitResponse = await checkOrganizerWriteLimit(req, session.user.id);
  if (rateLimitResponse) return rateLimitResponse;

  const { id: tournamentId } = await params;

  try {
    const body = await req.json();
    const action = body.action;

    switch (action) {
      case "ASSIGN": {
        if (!Array.isArray(body.assignments)) {
          return NextResponse.json(
            { error: "গ্রুপ অ্যাসাইনমেন্টের তালিকা দিন", code: "INVALID_INPUT" },
            { status: 400 }
          );
        }
        const result = await assignTournamentGroups({
          tournamentId,
          userId: session.user.id,
          assignments: body.assignments,
        });
        return NextResponse.json({
          ...result,
          message: bn.pointsTable.groupDrawSuccess,
        });
      }

      case "AUTO_DRAW": {
        const groupCount = Number(body.groupCount) || 2;
        const mode = body.mode || "BALANCED";
        const result = await autoDrawGroups({
          tournamentId,
          userId: session.user.id,
          groupCount,
          mode,
        });
        return NextResponse.json({
          ...result,
          message: bn.pointsTable.groupDrawSuccess,
        });
      }

      case "GENERATE_FIXTURES": {
        const result = await generateGroupFixtures({
          tournamentId,
          userId: session.user.id,
          groundName: body.groundName,
        });
        return NextResponse.json({
          ...result,
          message: "গ্রুপ পর্বের ফিক্সচার সফলভাবে তৈরি হয়েছে!",
        });
      }

      case "SEED_KNOCKOUT": {
        const result = await seedCrossKnockoutMatches({
          tournamentId,
          userId: session.user.id,
        });
        return NextResponse.json({
          ...result,
          message: bn.pointsTable.crossKnockoutSuccess,
        });
      }

      default:
        return NextResponse.json(
          { error: "অবৈধ অ্যাকশন অনুরোধ", code: "INVALID_ACTION" },
          { status: 400 }
        );
    }
  } catch (error) {
    if (error instanceof GroupServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    reportApiError(error, { route: "/api/tournaments/[id]/groups/route.ts" });
    return NextResponse.json(
      { error: bn.common.error, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

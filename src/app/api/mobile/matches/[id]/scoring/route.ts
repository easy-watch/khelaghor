import { NextRequest, NextResponse } from "next/server";
import { authenticateMobileAccessToken } from "@/lib/auth/mobile-session";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { bn } from "@/lib/i18n/bn";
import { db } from "@/lib/db";
import {
  BatchSyncError,
  syncMatchEventsBatch,
} from "@/lib/cricket/match-sync-service";
import { BatchSyncRequestSchema } from "@/lib/cricket/match-sync-schema";
import { migrateTournamentRules } from "@/lib/cricket/rules-schema";
import { computeMatchState, type ScoringEvent } from "@/lib/cricket/scoring-reducer";
import { reportApiError } from "@/lib/observability/api-error";

const noStore = { "Cache-Control": "private, no-store, max-age=0" };
type RouteContext = { params: Promise<{ id: string }> };

async function mobileUserId(request: NextRequest): Promise<string | null> {
  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return null;
  const token = authorization.slice("Bearer ".length);
  if (!token || token.length > 12_000) return null;
  return authenticateMobileAccessToken(token);
}

function eventDto(event: {
  clientUuid: string;
  eventKind: string;
  sequenceNo: number;
  scorerEpoch: number;
  inningsNo: number | null;
  targetClientUuid: string | null;
  incomingPlayerId: string | null;
  outgoingPlayerId: string | null;
  retiredReason: string | null;
  overNo: number | null;
  ballInOver: number | null;
  strikerId: string | null;
  nonStrikerId: string | null;
  bowlerId: string | null;
  runsOffBat: number;
  runsRan: number;
  extraType: string;
  extraRuns: number;
  isLegalDelivery: boolean;
  isWicket: boolean;
  wicketType: string | null;
  outPlayerId: string | null;
  fielderId: string | null;
  payloadJson: unknown;
}) {
  const payload = (event.payloadJson ?? {}) as Record<string, unknown>;
  return {
    clientUuid: event.clientUuid,
    eventKind: event.eventKind,
    sequenceNo: event.sequenceNo,
    scorerEpoch: event.scorerEpoch,
    inningsNo: event.inningsNo,
    targetClientUuid: event.targetClientUuid,
    incomingPlayerId: event.incomingPlayerId,
    outgoingPlayerId: event.outgoingPlayerId,
    retiredReason: event.retiredReason,
    overNo: event.overNo,
    ballInOver: event.ballInOver,
    strikerId: event.strikerId,
    nonStrikerId: event.nonStrikerId,
    bowlerId: event.bowlerId,
    runsOffBat: event.runsOffBat,
    runsRan: event.runsRan,
    extraType: event.extraType,
    extraRuns: event.extraRuns,
    isLegalDelivery: event.isLegalDelivery,
    isWicket: event.isWicket,
    wicketType: event.wicketType,
    outPlayerId: event.outPlayerId,
    fielderId: event.fielderId,
    teamAId: payload.teamAId ?? null,
    teamBId: payload.teamBId ?? null,
    tossWonByTeamId: payload.tossWonByTeamId ?? null,
    tossDecision: payload.tossDecision ?? null,
    battingTeamId: payload.battingTeamId ?? null,
    bowlingTeamId: payload.bowlingTeamId ?? null,
    allottedBalls: payload.allottedBalls ?? null,
    isSuperOver: payload.isSuperOver ?? null,
    crossedOnWicket: payload.crossedOnWicket,
    isBoundary: payload.isBoundary,
  };
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  const userId = await mobileUserId(request);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401, headers: noStore });
  }

  try {
    const { id: matchId } = await params;
    const match = await db.match.findFirst({
      where: { id: matchId, deletedAt: null, tournament: { deletedAt: null } },
      select: {
        id: true,
        tournamentId: true,
        matchNo: true,
        roundName: true,
        isBye: true,
        scorerEpoch: true,
        rulesSnapshotJson: true,
        tournament: {
          select: { id: true, name: true, rulesJson: true, deletedAt: true },
        },
        teamA: {
          select: {
            id: true,
            name: true,
            deletedAt: true,
            squad: {
              where: { isActive: true, player: { deletedAt: null } },
              select: { playerId: true, player: { select: { name: true, deletedAt: true } } },
            },
          },
        },
        teamB: {
          select: {
            id: true,
            name: true,
            deletedAt: true,
            squad: {
              where: { isActive: true, player: { deletedAt: null } },
              select: { playerId: true, player: { select: { name: true, deletedAt: true } } },
            },
          },
        },
        lineups: {
          where: { player: { deletedAt: null } },
          select: {
            playerId: true,
            teamId: true,
            battingOrder: true,
            isPlayingXI: true,
            isSubstitute: true,
            player: { select: { name: true, deletedAt: true } },
          },
        },
        events: {
          orderBy: [{ sequenceNo: "asc" }, { createdAt: "asc" }],
          select: {
            clientUuid: true,
            eventKind: true,
            sequenceNo: true,
            scorerEpoch: true,
            inningsNo: true,
            targetClientUuid: true,
            incomingPlayerId: true,
            outgoingPlayerId: true,
            retiredReason: true,
            overNo: true,
            ballInOver: true,
            strikerId: true,
            nonStrikerId: true,
            bowlerId: true,
            runsOffBat: true,
            runsRan: true,
            extraType: true,
            extraRuns: true,
            isLegalDelivery: true,
            isWicket: true,
            wicketType: true,
            outPlayerId: true,
            fielderId: true,
            payloadJson: true,
          },
        },
      },
    });

    if (!match || match.tournament.deletedAt !== null) {
      return NextResponse.json({ error: bn.scorer.matchNotFound, code: "MATCH_NOT_FOUND" }, { status: 404, headers: noStore });
    }

    const authorization = await checkStaffAuthority({
      tournamentId: match.tournamentId,
      userId,
      requiredRole: "SCORER",
    });
    if (!authorization.authorized) {
      return NextResponse.json(
        { error: authorization.error?.message ?? bn.auth.unauthorizedStaff, code: authorization.error?.code ?? "UNAUTHORIZED" },
        { status: authorization.error?.status ?? 403, headers: noStore },
      );
    }

    if (
      match.isBye ||
      !match.teamA ||
      match.teamA.deletedAt !== null ||
      !match.teamB ||
      match.teamB.deletedAt !== null
    ) {
      return NextResponse.json({ error: bn.scorer.invalidMatchForScoring, code: "INVALID_MATCH" }, { status: 400, headers: noStore });
    }

    const lineupByPlayer = new Map(
      match.lineups.map((lineup) => [
        lineup.playerId,
        {
          playerId: lineup.playerId,
          teamId: lineup.teamId,
          playerName: lineup.player.name,
          battingOrder: lineup.battingOrder,
          isPlayingXI: lineup.isPlayingXI,
          isSubstitute: lineup.isSubstitute,
        },
      ]),
    );
    for (const team of [match.teamA, match.teamB]) {
      for (const membership of team.squad) {
        if (!lineupByPlayer.has(membership.playerId)) {
          lineupByPlayer.set(membership.playerId, {
            playerId: membership.playerId,
            teamId: team.id,
            playerName: membership.player.name,
            battingOrder: null,
            isPlayingXI: true,
            isSubstitute: false,
          });
        }
      }
    }

    const rules = migrateTournamentRules(match.rulesSnapshotJson ?? match.tournament.rulesJson);
    const lineup = Array.from(lineupByPlayer.values());
    const events = match.events.map((event) => eventDto(event) as ScoringEvent);
    const state = computeMatchState(
      events,
      rules,
      lineup,
      { teamAId: match.teamA.id, teamBId: match.teamB.id },
    );
    return NextResponse.json({
      success: true,
      match: {
        id: match.id,
        tournamentId: match.tournament.id,
        tournamentName: match.tournament.name,
        matchNo: match.matchNo,
        roundName: match.roundName,
        scorerEpoch: match.scorerEpoch,
        teamA: { id: match.teamA.id, name: match.teamA.name },
        teamB: { id: match.teamB.id, name: match.teamB.name },
      },
      rules,
      lineup,
      context: { teamAId: match.teamA.id, teamBId: match.teamB.id },
      state,
      events,
    }, { headers: noStore });
  } catch (error) {
    reportApiError(error, { route: "/api/mobile/matches/[id]/scoring" });
    return NextResponse.json({ error: "Could not load scoring context", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const userId = await mobileUserId(request);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized", code: "UNAUTHORIZED" }, { status: 401, headers: noStore });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request", code: "INVALID_REQUEST" }, { status: 400, headers: noStore });
  }

  const parsed = BatchSyncRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? bn.scorer.invalidEventsError, code: "VALIDATION_ERROR" },
      { status: 400, headers: noStore },
    );
  }

  try {
    const { id: matchId } = await params;
    const result = await syncMatchEventsBatch({ matchId, userId, input: parsed.data });
    return NextResponse.json(result, { headers: noStore });
  } catch (error) {
    if (error instanceof BatchSyncError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          ...(error.details ?? {}),
          ...(error.code === "STALE_SCORER_EPOCH" && error.details?.currentScorerEpoch !== undefined
            ? { scorerEpoch: error.details.currentScorerEpoch }
            : {}),
        },
        { status: error.status, headers: noStore },
      );
    }
    reportApiError(error, { route: "/api/mobile/matches/[id]/scoring" });
    return NextResponse.json({ error: "Could not sync scoring events", code: "INTERNAL_ERROR" }, { status: 500, headers: noStore });
  }
}

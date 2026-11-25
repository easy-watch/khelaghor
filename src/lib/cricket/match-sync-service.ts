import { db } from "@/lib/db";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { verifyPinStaffForMatch } from "@/lib/auth/scorer-pin-service";
import { bn } from "@/lib/i18n/bn";
import { migrateTournamentRules, TournamentRules } from "./rules-schema";
import {
  computeMatchState,
  LineupPlayer,
  MatchContext,
  MatchState,
  ReducerValidationError,
  ScoringEvent,
  TossDecision,
} from "./scoring-reducer";
import { autoSuggestMoM, calculateImpactPoints } from "./mom-suggest";
import { checkDownstreamLocked } from "@/lib/match/quick-result-service";
import { recomputeTournamentEliminations } from "@/lib/fixture/elimination-service";
import { recordAnalyticsEvent } from "@/lib/analytics/analytics-service";
import { generateKhelaghorId } from "@/lib/security/khelaghor-id";
import crypto from "crypto";
import { BatchSyncRequestInput, BatchSyncRequestSchema } from "./match-sync-schema";
import {
  ExtraType,
  MatchEventKind,
  MatchResultType,
  MatchStatus,
  Prisma,
  RetiredReason,
  ScoringMode,
  TournamentFormat,
  WicketType,
} from "@prisma/client";
import { revalidatePath } from "next/cache";

export class BatchSyncError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409 | 422;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    status: 400 | 401 | 403 | 404 | 409 | 422,
    code: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "BatchSyncError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface StoredEventPayload {
  teamAId?: string | null;
  teamBId?: string | null;
  tossWonByTeamId?: string | null;
  tossDecision?: TossDecision | null;
  battingTeamId?: string | null;
  bowlingTeamId?: string | null;
  allottedBalls?: number | null;
  isSuperOver?: boolean | null;
  crossedOnWicket?: boolean;
  isBoundary?: boolean;
}

function dbEventToScoringEvent(row: {
  clientUuid: string;
  eventKind: MatchEventKind;
  sequenceNo: number;
  scorerEpoch: number;
  inningsNo: number | null;
  targetClientUuid: string | null;
  incomingPlayerId: string | null;
  outgoingPlayerId: string | null;
  retiredReason: RetiredReason | null;
  overNo: number | null;
  ballInOver: number | null;
  strikerId: string | null;
  nonStrikerId: string | null;
  bowlerId: string | null;
  runsOffBat: number;
  runsRan: number;
  extraType: ExtraType;
  extraRuns: number;
  isLegalDelivery: boolean;
  isWicket: boolean;
  wicketType: WicketType | null;
  outPlayerId: string | null;
  fielderId: string | null;
  payloadJson: Prisma.JsonValue | null;
}): ScoringEvent {
  const payload = (row.payloadJson ?? {}) as StoredEventPayload;
  return {
    clientUuid: row.clientUuid,
    eventKind: row.eventKind,
    sequenceNo: row.sequenceNo,
    scorerEpoch: row.scorerEpoch,
    inningsNo: row.inningsNo,
    isSuperOver: payload.isSuperOver ?? null,
    teamAId: payload.teamAId ?? null,
    teamBId: payload.teamBId ?? null,
    tossWonByTeamId: payload.tossWonByTeamId ?? null,
    tossDecision: payload.tossDecision ?? null,
    battingTeamId: payload.battingTeamId ?? null,
    bowlingTeamId: payload.bowlingTeamId ?? null,
    allottedBalls: payload.allottedBalls ?? null,
    targetClientUuid: row.targetClientUuid,
    incomingPlayerId: row.incomingPlayerId,
    outgoingPlayerId: row.outgoingPlayerId,
    retiredReason: row.retiredReason,
    overNo: row.overNo,
    ballInOver: row.ballInOver,
    strikerId: row.strikerId,
    nonStrikerId: row.nonStrikerId,
    bowlerId: row.bowlerId,
    runsOffBat: row.runsOffBat,
    runsRan: row.runsRan,
    extraType: row.extraType,
    extraRuns: row.extraRuns,
    isLegalDelivery: row.isLegalDelivery,
    isWicket: row.isWicket,
    wicketType: row.wicketType,
    outPlayerId: row.outPlayerId,
    fielderId: row.fielderId,
    crossedOnWicket: payload.crossedOnWicket,
    isBoundary: payload.isBoundary,
  };
}

function buildPayloadJson(ev: ScoringEvent): StoredEventPayload | undefined {
  const payload: StoredEventPayload = {};
  let hasData = false;
  if (ev.teamAId !== undefined) {
    payload.teamAId = ev.teamAId;
    hasData = true;
  }
  if (ev.teamBId !== undefined) {
    payload.teamBId = ev.teamBId;
    hasData = true;
  }
  if (ev.tossWonByTeamId !== undefined) {
    payload.tossWonByTeamId = ev.tossWonByTeamId;
    hasData = true;
  }
  if (ev.tossDecision !== undefined) {
    payload.tossDecision = ev.tossDecision;
    hasData = true;
  }
  if (ev.battingTeamId !== undefined) {
    payload.battingTeamId = ev.battingTeamId;
    hasData = true;
  }
  if (ev.bowlingTeamId !== undefined) {
    payload.bowlingTeamId = ev.bowlingTeamId;
    hasData = true;
  }
  if (ev.allottedBalls !== undefined) {
    payload.allottedBalls = ev.allottedBalls;
    hasData = true;
  }
  if (ev.isSuperOver !== undefined) {
    payload.isSuperOver = ev.isSuperOver;
    hasData = true;
  }
  if (ev.crossedOnWicket !== undefined) {
    payload.crossedOnWicket = ev.crossedOnWicket;
    hasData = true;
  }
  if (ev.isBoundary !== undefined) {
    payload.isBoundary = ev.isBoundary;
    hasData = true;
  }
  return hasData ? payload : undefined;
}

function resolveEventInningsMap(events: readonly ScoringEvent[]): Map<string, number | null> {
  const sorted = [...events].sort((a, b) => a.sequenceNo - b.sequenceNo);
  const map = new Map<string, number | null>();
  let currentInningsNo = 1;

  for (const ev of sorted) {
    if (ev.eventKind === "MATCH_START") {
      map.set(ev.clientUuid, null);
      continue;
    }
    if (ev.eventKind === "UNDO" && ev.targetClientUuid) {
      const targetInn = map.get(ev.targetClientUuid);
      map.set(ev.clientUuid, ev.inningsNo ?? targetInn ?? currentInningsNo);
      continue;
    }
    if (ev.inningsNo != null) {
      currentInningsNo = ev.inningsNo;
    }
    map.set(ev.clientUuid, currentInningsNo);
  }

  return map;
}

export interface BatchSyncResult {
  success: true;
  matchId: string;
  scorerEpoch: number;
  appliedCount: number;
  duplicateCount: number;
  lastSyncedSeq: number;
  matchStatus: MatchStatus;
  matchState: MatchState;
}

/**
 * Idempotent, epoch-guarded server batch sync for ball-by-ball scoring events.
 *
 * Guarantees:
 * 1. Enforces TournamentStaff (SCORER / OWNER) authority.
 * 2. Enforces explicit `deletedAt: null` on all match/tournament/team/player queries.
 * 3. Rejects stale devices immediately with HTTP 409 STALE_SCORER_EPOCH.
 * 4. Deduplicates events idempotently via `clientUuid` (within batch and against DB).
 * 5. Replays the full event stream through `computeMatchState` (`scoring-reducer.ts`)
 *    and rejects any invariant violation (`422 SCORING_INVARIANT_VIOLATION`) atomically.
 * 6. Persists new `MatchEvent` rows, `InningsSummary`, `MatchLineup`, `PlayerMatchStats`,
 *    `Match` status/result, and bracket/elimination updates inside one `db.$transaction`.
 */
async function authorizeScorerForMatch({
  tournamentId,
  matchId,
  userId,
  staffId,
}: {
  tournamentId: string;
  matchId: string;
  userId?: string | null;
  staffId?: string | null;
}): Promise<void> {
  if (userId) {
    const authCheck = await checkStaffAuthority({
      tournamentId,
      userId,
      requiredRole: "SCORER",
    });
    if (authCheck.authorized) return;

    if (!staffId) {
      throw new BatchSyncError(
        authCheck.error?.message || bn.auth.unauthorizedStaff,
        authCheck.error?.status || 403,
        authCheck.error?.code || "UNAUTHORIZED"
      );
    }
  }

  if (staffId) {
    const pinAuth = await verifyPinStaffForMatch({
      tournamentId,
      matchId,
      staffId,
    });
    if (pinAuth.authorized) return;

    throw new BatchSyncError(
      pinAuth.message || bn.auth.unauthorizedStaff,
      pinAuth.status || 403,
      pinAuth.code || "UNAUTHORIZED"
    );
  }

  throw new BatchSyncError(bn.auth.loginRequired, 401, "UNAUTHENTICATED");
}

export async function syncMatchEventsBatch({
  matchId,
  userId,
  staffId,
  input,
}: {
  matchId: string;
  userId?: string | null;
  staffId?: string | null;
  input: BatchSyncRequestInput;
}): Promise<BatchSyncResult> {
  const parsed = BatchSyncRequestSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new BatchSyncError(
      firstIssue?.message || bn.scorer.invalidEventsError,
      400,
      "VALIDATION_ERROR",
      { issues: parsed.error.issues }
    );
  }

  const payload = parsed.data;

  // Pre-transaction lookup to resolve tournamentId for TournamentStaff authorization
  const matchHeader = await db.match.findFirst({
    where: {
      id: matchId,
      deletedAt: null,
      tournament: { deletedAt: null },
    },
    select: {
      id: true,
      tournamentId: true,
    },
  });

  if (!matchHeader) {
    throw new BatchSyncError(bn.scorer.matchNotFound, 404, "MATCH_NOT_FOUND");
  }

  await authorizeScorerForMatch({
    tournamentId: matchHeader.tournamentId,
    matchId,
    userId,
    staffId,
  });

  let tournamentSlug: string | null = null;
  let newlyCompleted = false;
  let completedMeta: {
    matchNo: number;
    roundNumber: number;
    resultType: MatchResultType | null;
    winnerTeamId: string | null;
    momPlayerId: string | null;
  } | null = null;

  const txResult = await db.$transaction(
    async (tx) => {
      // 0. Serialize concurrent batch syncs & takeovers on this match row
      await tx.$executeRaw`SELECT id FROM "Match" WHERE id = ${matchId} FOR UPDATE`;

      // 1. Re-fetch full match graph inside transaction with explicit deletedAt: null
      const match = await tx.match.findFirst({
        where: {
          id: matchId,
          deletedAt: null,
          tournament: { deletedAt: null },
        },
        include: {
          tournament: {
            select: {
              id: true,
              slug: true,
              format: true,
              rulesJson: true,
              rulesSchemaVersion: true,
              deletedAt: true,
            },
          },
          teamA: {
            select: {
              id: true,
              name: true,
              shortName: true,
              deletedAt: true,
            },
          },
          teamB: {
            select: {
              id: true,
              name: true,
              shortName: true,
              deletedAt: true,
            },
          },
          lineups: {
            where: {
              player: { deletedAt: null },
            },
            include: {
              player: {
                select: {
                  id: true,
                  name: true,
                  deletedAt: true,
                },
              },
            },
          },
          innings: {
            orderBy: { inningsNo: "asc" },
          },
          events: {
            orderBy: [{ sequenceNo: "asc" }, { createdAt: "asc" }],
          },
        },
      });

      if (
        !match ||
        match.deletedAt !== null ||
        match.tournament.deletedAt !== null
      ) {
        throw new BatchSyncError(bn.scorer.matchNotFound, 404, "MATCH_NOT_FOUND");
      }

      tournamentSlug = match.tournament.slug;

      if (
        match.isBye ||
        !match.teamAId ||
        !match.teamBId ||
        !match.teamA ||
        match.teamA.deletedAt !== null ||
        !match.teamB ||
        match.teamB.deletedAt !== null
      ) {
        throw new BatchSyncError(
          bn.scorer.invalidMatchForScoring,
          400,
          "INVALID_MATCH"
        );
      }

      // 2. Epoch guard (reject stale devices with 409 STALE_SCORER_EPOCH)
      if (payload.scorerEpoch !== match.scorerEpoch) {
        // H3: Audit log stale epoch rejection for organizer visibility
        console.warn(
          `[STALE_EPOCH_REJECT] matchId=${matchId} incoming=${payload.scorerEpoch} current=${match.scorerEpoch} userId=${userId ?? "none"} staffId=${staffId ?? "none"}`
        );
        throw new BatchSyncError(
          bn.scorer.staleEpochApiError,
          409,
          "STALE_SCORER_EPOCH",
          {
            currentScorerEpoch: match.scorerEpoch,
            incomingScorerEpoch: payload.scorerEpoch,
          }
        );
      }

      // 3. Upsert optional lineup entries passed with the batch (e.g. initial XI + mid-match adds)
      const playerIdRemap = new Map<string, string>();
      if (payload.lineup && payload.lineup.length > 0) {
        const validTeamIds = new Set([match.teamAId, match.teamBId]);
        for (const item of payload.lineup) {
          if (!validTeamIds.has(item.teamId)) continue;
          let effectivePlayerId = item.playerId;
          let playerExists = await tx.player.findFirst({
            where: { id: item.playerId, deletedAt: null },
            select: { id: true },
          });

          // H2: Auto-create player if not found and playerName is provided (mid-match quick-add)
          if (!playerExists && item.playerName) {
            // Check if a soft-deleted player already occupies item.playerId PK to prevent P2002
            const softDeletedCollision = await tx.player.findFirst({
              where: { id: item.playerId, deletedAt: { not: null } },
              select: { id: true },
            });
            if (softDeletedCollision) {
              effectivePlayerId = crypto.randomUUID();
              playerIdRemap.set(item.playerId, effectivePlayerId);
            }

            const tempId = `TEMP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            const created = await tx.player.create({
              data: {
                id: effectivePlayerId,
                name: item.playerName,
                khelaghorId: tempId,
                playingRole: "ALL_ROUNDER",
                isClaimed: false,
                isPublic: true,
              },
              select: { id: true, seqNo: true },
            });

            let seq = created.seqNo;
            let finalKhelaghorId = generateKhelaghorId(seq);
            let attempts = 0;
            while (attempts < 50) {
              const collision = await tx.player.findUnique({
                where: { khelaghorId: finalKhelaghorId },
                select: { id: true },
              });
              if (!collision || collision.id === created.id) {
                break;
              }
              const nextSeqRes = await tx.$queryRaw<Array<{ nextval: bigint }>>`
                SELECT nextval('"Player_seqNo_seq"')
              `;
              seq = Number(nextSeqRes[0].nextval);
              finalKhelaghorId = generateKhelaghorId(seq);
              attempts++;
            }
            if (attempts >= 50) {
              throw new BatchSyncError(
                "খেলোয়াড়ের ইউনিক খেলাঘর আইডি তৈরি করা যায়নি।",
                409,
                "KHELAGHOR_ID_COLLISION"
              );
            }
            await tx.player.update({
              where: { id: created.id },
              data: { khelaghorId: finalKhelaghorId },
            });
            playerExists = { id: created.id };

            // Scope/upsert SquadMember using the (tournamentId, playerId) unique constraint
            await tx.squadMember.upsert({
              where: {
                tournamentId_playerId: {
                  tournamentId: match.tournamentId,
                  playerId: effectivePlayerId,
                },
              },
              update: {
                isActive: true,
              },
              create: {
                tournamentId: match.tournamentId,
                playerId: effectivePlayerId,
                teamId: item.teamId,
                isActive: true,
                joinedVia: "INLINE_MATCH",
              },
            });
          }

          if (!playerExists) continue;

          await tx.matchLineup.upsert({
            where: {
              matchId_playerId: {
                matchId: match.id,
                playerId: effectivePlayerId,
              },
            },
            update: {
              teamId: item.teamId,
              battingOrder: item.battingOrder ?? null,
              isPlayingXI: item.isPlayingXI ?? true,
              isSubstitute: item.isSubstitute ?? false,
            },
            create: {
              matchId: match.id,
              teamId: item.teamId,
              playerId: effectivePlayerId,
              battingOrder: item.battingOrder ?? null,
              isPlayingXI: item.isPlayingXI ?? true,
              isSubstitute: item.isSubstitute ?? false,
            },
          });
        }
      }

      // Reload lineup with squad member fallback names for accurate reducer rendering
      const refreshedLineups = await tx.matchLineup.findMany({
        where: {
          matchId: match.id,
          player: { deletedAt: null },
        },
        include: {
          player: {
            select: { id: true, name: true },
          },
        },
      });

      const squadMembers = await tx.squadMember.findMany({
        where: {
          teamId: { in: [match.teamAId, match.teamBId] },
          isActive: true,
          player: { deletedAt: null },
        },
        include: {
          player: {
            select: { id: true, name: true },
          },
        },
      });

      const lineupPlayers: LineupPlayer[] = [];
      const seenLineupIds = new Set<string>();

      for (const l of refreshedLineups) {
        seenLineupIds.add(l.playerId);
        lineupPlayers.push({
          playerId: l.playerId,
          teamId: l.teamId,
          playerName: l.player.name,
          battingOrder: l.battingOrder,
          isPlayingXI: l.isPlayingXI,
          isSubstitute: l.isSubstitute,
        });
      }

      for (const sm of squadMembers) {
        if (!seenLineupIds.has(sm.playerId)) {
          seenLineupIds.add(sm.playerId);
          lineupPlayers.push({
            playerId: sm.playerId,
            teamId: sm.teamId,
            playerName: sm.player.name,
            isPlayingXI: true,
          });
        }
      }

      const remapPlayerId = (id: string | null | undefined) =>
        id ? (playerIdRemap.get(id) ?? id) : id;

      // H2: Also ensure any player present in payload.lineup is included in lineupPlayers
      if (payload.lineup) {
        for (const item of payload.lineup) {
          const resolvedId = playerIdRemap.get(item.playerId) ?? item.playerId;
          if (!seenLineupIds.has(resolvedId)) {
            seenLineupIds.add(resolvedId);
            lineupPlayers.push({
              playerId: resolvedId,
              teamId: item.teamId,
              playerName: item.playerName || resolvedId,
              battingOrder: item.battingOrder ?? null,
              isPlayingXI: item.isPlayingXI ?? true,
              isSubstitute: item.isSubstitute ?? false,
            });
          }
        }
      }

      const playerTeamMap = new Map<string, string>();
      for (const lp of lineupPlayers) {
        playerTeamMap.set(lp.playerId, lp.teamId);
      }

      // 4. Parse frozen or tournament rules
      const rules: TournamentRules = migrateTournamentRules(
        match.rulesSnapshotJson ?? match.tournament.rulesJson
      );

      // 5. Deduplicate incoming events via clientUuid (against DB + within batch)
      const existingEvents = match.events.map(dbEventToScoringEvent);
      const existingUuids = new Set(existingEvents.map((e) => e.clientUuid));

      const newEvents: ScoringEvent[] = [];
      const batchSeenUuids = new Set<string>();
      let duplicateCount = 0;

      for (const rawEv of payload.events) {
        // H3: Reject any event explicitly specifying a mismatched scorerEpoch
        if (rawEv.scorerEpoch !== undefined && rawEv.scorerEpoch !== match.scorerEpoch) {
          throw new BatchSyncError(
            bn.scorer.staleEpochApiError,
            409,
            "STALE_SCORER_EPOCH",
            {
              currentScorerEpoch: match.scorerEpoch,
              eventScorerEpoch: rawEv.scorerEpoch,
            }
          );
        }
        if (existingUuids.has(rawEv.clientUuid) || batchSeenUuids.has(rawEv.clientUuid)) {
          duplicateCount += 1;
          continue;
        }
        batchSeenUuids.add(rawEv.clientUuid);
        newEvents.push({
          ...rawEv,
          strikerId: remapPlayerId(rawEv.strikerId),
          nonStrikerId: remapPlayerId(rawEv.nonStrikerId),
          bowlerId: remapPlayerId(rawEv.bowlerId),
          outPlayerId: remapPlayerId(rawEv.outPlayerId),
          fielderId: remapPlayerId(rawEv.fielderId),
          incomingPlayerId: remapPlayerId(rawEv.incomingPlayerId),
          outgoingPlayerId: remapPlayerId(rawEv.outgoingPlayerId),
          scorerEpoch: match.scorerEpoch,
        });
      }

      // 6. Replay FULL event stream through the shared pure scoring-reducer
      const combinedEvents = [...existingEvents, ...newEvents].sort(
        (a, b) => a.sequenceNo - b.sequenceNo
      );

      const storedToss = (match.tossJson ?? null) as {
        wonByTeamId?: string | null;
        decision?: TossDecision | null;
      } | null;

      const context: MatchContext = {
        teamAId: match.teamAId,
        teamBId: match.teamBId,
        tossWonByTeamId: storedToss?.wonByTeamId ?? null,
        tossDecision: storedToss?.decision ?? null,
      };

      const matchState = computeMatchState(
        combinedEvents,
        rules,
        lineupPlayers,
        context
      );

      if (matchState.validationErrors.length > 0) {
        const firstErr: ReducerValidationError = matchState.validationErrors[0];
        throw new BatchSyncError(
          firstErr.message || bn.scorer.invalidEventsError,
          422,
          "SCORING_INVARIANT_VIOLATION",
          {
            validationErrors: matchState.validationErrors,
          }
        );
      }

      const lastSyncedSeq =
        combinedEvents.length > 0
          ? combinedEvents[combinedEvents.length - 1].sequenceNo
          : 0;

      // Short-circuit cleanly if batch contained only duplicate events (idempotent retry)
      if (newEvents.length === 0) {
        return {
          success: true as const,
          matchId: match.id,
          scorerEpoch: match.scorerEpoch,
          appliedCount: 0,
          duplicateCount,
          lastSyncedSeq,
          matchStatus: match.status,
          matchState,
        };
      }

      // 7. Upsert InningsSummary snapshots derived by reducer
      const inningsIdByNo = new Map<number, string>();
      const ballSummaryMap = new Map<
        string,
        {
          overNo: number;
          ballInOver: number;
          strikerId: string;
          nonStrikerId: string | null;
          bowlerId: string;
          isLegalDelivery: boolean;
        }
      >();

      for (const innState of matchState.inningsList) {
        for (const ball of innState.recentBalls) {
          ballSummaryMap.set(ball.clientUuid, {
            overNo: ball.overNo,
            ballInOver: ball.ballInOver,
            strikerId: ball.strikerId,
            nonStrikerId: ball.nonStrikerId,
            bowlerId: ball.bowlerId,
            isLegalDelivery: ball.isLegalDelivery,
          });
        }
        for (const ball of innState.currentOverEvents) {
          ballSummaryMap.set(ball.clientUuid, {
            overNo: ball.overNo,
            ballInOver: ball.ballInOver,
            strikerId: ball.strikerId,
            nonStrikerId: ball.nonStrikerId,
            bowlerId: ball.bowlerId,
            isLegalDelivery: ball.isLegalDelivery,
          });
        }

        const battingTeamId =
          innState.battingTeamId ||
          (innState.inningsNo % 2 === 1 ? match.teamAId : match.teamBId);
        const bowlingTeamId =
          innState.bowlingTeamId ||
          (battingTeamId === match.teamAId ? match.teamBId : match.teamAId);

        const savedInnings = await tx.inningsSummary.upsert({
          where: {
            matchId_inningsNo: {
              matchId: match.id,
              inningsNo: innState.inningsNo,
            },
          },
          update: {
            isSuperOver: innState.isSuperOver,
            battingTeamId,
            bowlingTeamId,
            runs: innState.runs,
            wickets: innState.wickets,
            legalBalls: innState.legalBalls,
            allottedBalls: innState.allottedBalls,
            extrasJson: {
              wide: innState.extras.wide,
              noBall: innState.extras.noBall,
              bye: innState.extras.bye,
              legBye: innState.extras.legBye,
              penalty: innState.extras.penalty,
            },
            currentStrikerId: innState.currentStrikerId,
            currentNonStrikerId: innState.currentNonStrikerId,
            currentBowlerId: innState.currentBowlerId,
            lastEventSeq: innState.lastEventSeq,
            isCompleted: innState.isCompleted,
          },
          create: {
            matchId: match.id,
            inningsNo: innState.inningsNo,
            isSuperOver: innState.isSuperOver,
            battingTeamId,
            bowlingTeamId,
            runs: innState.runs,
            wickets: innState.wickets,
            legalBalls: innState.legalBalls,
            allottedBalls: innState.allottedBalls,
            extrasJson: {
              wide: innState.extras.wide,
              noBall: innState.extras.noBall,
              bye: innState.extras.bye,
              legBye: innState.extras.legBye,
              penalty: innState.extras.penalty,
            },
            currentStrikerId: innState.currentStrikerId,
            currentNonStrikerId: innState.currentNonStrikerId,
            currentBowlerId: innState.currentBowlerId,
            lastEventSeq: innState.lastEventSeq,
            isCompleted: innState.isCompleted,
          },
        });

        inningsIdByNo.set(innState.inningsNo, savedInnings.id);
      }

      // 8. Persist new MatchEvent rows atomically
      const eventInningsMap = resolveEventInningsMap(combinedEvents);
      for (const ev of newEvents) {
        const resolvedInnNo = eventInningsMap.get(ev.clientUuid) ?? null;
        const inningsId =
          resolvedInnNo !== null ? inningsIdByNo.get(resolvedInnNo) ?? null : null;
        const resolvedBall = ballSummaryMap.get(ev.clientUuid);
        const payloadJson = buildPayloadJson(ev);

        await tx.matchEvent.create({
          data: {
            clientUuid: ev.clientUuid,
            matchId: match.id,
            inningsId,
            inningsNo: resolvedInnNo,
            eventKind: ev.eventKind as MatchEventKind,
            sequenceNo: ev.sequenceNo,
            scorerEpoch: match.scorerEpoch,
            targetClientUuid: ev.targetClientUuid ?? null,
            incomingPlayerId: ev.incomingPlayerId ?? null,
            outgoingPlayerId: ev.outgoingPlayerId ?? null,
            retiredReason: (ev.retiredReason as RetiredReason | null) ?? null,
            overNo: ev.overNo ?? resolvedBall?.overNo ?? null,
            ballInOver: ev.ballInOver ?? resolvedBall?.ballInOver ?? null,
            strikerId: ev.strikerId ?? resolvedBall?.strikerId ?? null,
            nonStrikerId: ev.nonStrikerId ?? resolvedBall?.nonStrikerId ?? null,
            bowlerId: ev.bowlerId ?? resolvedBall?.bowlerId ?? null,
            runsOffBat: ev.runsOffBat ?? 0,
            runsRan: ev.runsRan ?? 0,
            extraType: (ev.extraType as ExtraType | undefined) ?? ExtraType.NONE,
            extraRuns: ev.extraRuns ?? 0,
            isLegalDelivery:
              ev.isLegalDelivery ?? resolvedBall?.isLegalDelivery ?? true,
            isWicket: Boolean(ev.isWicket),
            wicketType: (ev.wicketType as WicketType | null) ?? null,
            outPlayerId: ev.outPlayerId ?? null,
            fielderId: ev.fielderId ?? null,
            payloadJson: payloadJson
              ? (payloadJson as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          },
        });
      }

      // 9. Aggregate derived PlayerMatchStats across regular (non-Super Over) innings
      const regularInnings = matchState.inningsList.filter((i) => !i.isSuperOver);
      const statsByPlayer = new Map<
        string,
        {
          playerId: string;
          playerName: string;
          teamId: string;
          runs: number;
          ballsFaced: number;
          fours: number;
          sixes: number;
          isOut: boolean;
          dismissalText: string | null;
          ballsBowled: number;
          runsConceded: number;
          wickets: number;
          maidens: number;
          catches: number;
          runOuts: number;
          stumpings: number;
        }
      >();

      const getStatBucket = (
        playerId: string,
        playerName: string,
        fallbackTeamId: string
      ) => {
        let bucket = statsByPlayer.get(playerId);
        if (!bucket) {
          bucket = {
            playerId,
            playerName,
            teamId: playerTeamMap.get(playerId) ?? fallbackTeamId,
            runs: 0,
            ballsFaced: 0,
            fours: 0,
            sixes: 0,
            isOut: false,
            dismissalText: null,
            ballsBowled: 0,
            runsConceded: 0,
            wickets: 0,
            maidens: 0,
            catches: 0,
            runOuts: 0,
            stumpings: 0,
          };
          statsByPlayer.set(playerId, bucket);
        }
        return bucket;
      };

      for (const inn of regularInnings) {
        const batTeamId = inn.battingTeamId || match.teamAId;
        const bowlTeamId = inn.bowlingTeamId || match.teamBId;

        for (const batter of inn.battingCard) {
          const b = getStatBucket(
            batter.playerId,
            batter.playerName,
            batTeamId
          );
          b.runs += batter.runs;
          b.ballsFaced += batter.ballsFaced;
          b.fours += batter.fours;
          b.sixes += batter.sixes;
          b.isOut = b.isOut || batter.isOut;
          if (batter.dismissalText) {
            b.dismissalText = batter.dismissalText;
          }
        }

        for (const bowler of inn.bowlingCard) {
          const bw = getStatBucket(
            bowler.playerId,
            bowler.playerName,
            bowlTeamId
          );
          bw.ballsBowled += bowler.ballsBowled;
          bw.runsConceded += bowler.runsConceded;
          bw.wickets += bowler.wickets;
          bw.maidens += bowler.maidens;
        }

        for (const [fielderId, f] of Object.entries(inn.fieldingStats)) {
          const fl = getStatBucket(fielderId, fielderId, bowlTeamId);
          fl.catches += f.catches;
          fl.runOuts += f.runOuts;
          fl.stumpings += f.stumpings;
        }
      }

      const winnerTeamId = matchState.result.isCompleted
        ? matchState.result.winnerTeamId
        : null;

      const activePlayerIds: string[] = [];
      const playerPerformancesForMom: Array<{
        playerId: string;
        playerName: string;
        teamId: string;
        runs: number;
        ballsFaced: number;
        fours: number;
        sixes: number;
        wickets: number;
        ballsBowled: number;
        runsConceded: number;
        catches: number;
        runOuts: number;
        stumpings: number;
      }> = [];

      for (const stat of statsByPlayer.values()) {
        // Verify player exists & is not soft-deleted before writing MatchLineup / PlayerMatchStats
        const playerRecord = await tx.player.findFirst({
          where: { id: stat.playerId, deletedAt: null },
          select: { id: true, name: true },
        });
        if (!playerRecord) continue;

        activePlayerIds.push(stat.playerId);
        const isWinningTeam = Boolean(winnerTeamId && stat.teamId === winnerTeamId);
        const impactPoints = calculateImpactPoints(stat, isWinningTeam);

        await tx.matchLineup.upsert({
          where: {
            matchId_playerId: {
              matchId: match.id,
              playerId: stat.playerId,
            },
          },
          update: {
            isPlayingXI: true,
          },
          create: {
            matchId: match.id,
            teamId: stat.teamId,
            playerId: stat.playerId,
            isPlayingXI: true,
          },
        });

        await tx.playerMatchStats.upsert({
          where: {
            matchId_playerId: {
              matchId: match.id,
              playerId: stat.playerId,
            },
          },
          update: {
            teamId: stat.teamId,
            runs: stat.runs,
            ballsFaced: stat.ballsFaced,
            fours: stat.fours,
            sixes: stat.sixes,
            isOut: stat.isOut,
            dismissalText: stat.dismissalText,
            ballsBowled: stat.ballsBowled,
            runsConceded: stat.runsConceded,
            wickets: stat.wickets,
            maidens: stat.maidens,
            catches: stat.catches,
            runOuts: stat.runOuts,
            stumpings: stat.stumpings,
            isPartial: false,
            impactPoints,
            deletedAt: null,
          },
          create: {
            matchId: match.id,
            playerId: stat.playerId,
            teamId: stat.teamId,
            runs: stat.runs,
            ballsFaced: stat.ballsFaced,
            fours: stat.fours,
            sixes: stat.sixes,
            isOut: stat.isOut,
            dismissalText: stat.dismissalText,
            ballsBowled: stat.ballsBowled,
            runsConceded: stat.runsConceded,
            wickets: stat.wickets,
            maidens: stat.maidens,
            catches: stat.catches,
            runOuts: stat.runOuts,
            stumpings: stat.stumpings,
            isPartial: false,
            impactPoints,
          },
        });

        playerPerformancesForMom.push({
          playerId: stat.playerId,
          playerName: playerRecord.name,
          teamId: stat.teamId,
          runs: stat.runs,
          ballsFaced: stat.ballsFaced,
          fours: stat.fours,
          sixes: stat.sixes,
          wickets: stat.wickets,
          ballsBowled: stat.ballsBowled,
          runsConceded: stat.runsConceded,
          catches: stat.catches,
          runOuts: stat.runOuts,
          stumpings: stat.stumpings,
        });
      }

      // Clean up stats rows for players whose events were completely undone
      if (activePlayerIds.length > 0) {
        await tx.playerMatchStats.deleteMany({
          where: {
            matchId: match.id,
            playerId: { notIn: activePlayerIds },
          },
        });
      } else {
        await tx.playerMatchStats.deleteMany({
          where: { matchId: match.id },
        });
      }

      // 10. Lock both teams' Captain Squad Links once match is LIVE or COMPLETED
      if (matchState.status !== "NOT_STARTED") {
        await tx.tournamentTeam.update({
          where: { id: match.teamAId },
          data: { squadLocked: true },
        });
        await tx.tournamentTeam.update({
          where: { id: match.teamBId },
          data: { squadLocked: true },
        });
      }

      // 11. Handle Match Completion, Downstream Guard, Bracket Advancement & Elimination
      const isKnockoutRound =
        match.tournament.format === TournamentFormat.KNOCKOUT ||
        (match.tournament.format === TournamentFormat.GROUP_KNOCKOUT &&
          match.roundNumber > 1);

      const wasCompleted = match.status === MatchStatus.COMPLETED;
      const isNowCompleted =
        matchState.status === "COMPLETED" && matchState.result.isCompleted;

      const oldWinnerId = match.winnerTeamId;
      const newWinnerId = isNowCompleted ? matchState.result.winnerTeamId : null;

      if (wasCompleted && (!isNowCompleted || (oldWinnerId && oldWinnerId !== newWinnerId))) {
        const downstreamCheck = await checkDownstreamLocked(
          {
            id: match.id,
            tournamentId: match.tournamentId,
            roundNumber: match.roundNumber,
            winnerTeamId: oldWinnerId,
            nextMatchId: match.nextMatchId,
          },
          tx
        );

        if (downstreamCheck.locked) {
          throw new BatchSyncError(
            bn.scorer.downstreamMatchStarted,
            400,
            "DOWNSTREAM_MATCH_LOCKED"
          );
        }

        // Revert nextMatch slot if still SCHEDULED
        if (match.nextMatchId) {
          const nextMatch = await tx.match.findFirst({
            where: { id: match.nextMatchId, deletedAt: null },
            select: { id: true, status: true, teamAId: true, teamBId: true },
          });
          if (nextMatch && nextMatch.status === MatchStatus.SCHEDULED) {
            if (match.nextMatchSlot === "A" || nextMatch.teamAId === oldWinnerId) {
              await tx.match.update({
                where: { id: nextMatch.id },
                data: { teamAId: newWinnerId },
              });
            } else if (
              match.nextMatchSlot === "B" ||
              nextMatch.teamBId === oldWinnerId
            ) {
              await tx.match.update({
                where: { id: nextMatch.id },
                data: { teamBId: newWinnerId },
              });
            }
          }
        }
      }

      if (isNowCompleted && newWinnerId) {
        if (match.nextMatchId) {
          const nextMatch = await tx.match.findFirst({
            where: { id: match.nextMatchId, deletedAt: null },
            select: { id: true, status: true },
          });
          if (nextMatch && nextMatch.status === MatchStatus.SCHEDULED) {
            if (match.nextMatchSlot === "A") {
              await tx.match.update({
                where: { id: nextMatch.id },
                data: { teamAId: newWinnerId },
              });
            } else if (match.nextMatchSlot === "B") {
              await tx.match.update({
                where: { id: nextMatch.id },
                data: { teamBId: newWinnerId },
              });
            }
          }
        }
      }

      const momSuggestions =
        isNowCompleted && playerPerformancesForMom.length > 0
          ? autoSuggestMoM(playerPerformancesForMom, newWinnerId, 1)
          : [];
      const finalMomPlayerId = isNowCompleted
        ? match.momPlayerId ?? momSuggestions[0]?.playerId ?? null
        : null;

      const nextStatus: MatchStatus = isNowCompleted
        ? MatchStatus.COMPLETED
        : matchState.status === "NOT_STARTED"
          ? match.status
          : MatchStatus.LIVE;

      const nextTossJson =
        matchState.tossWonByTeamId && matchState.tossDecision
          ? ({
              wonByTeamId: matchState.tossWonByTeamId,
              decision: matchState.tossDecision,
            } as Prisma.InputJsonValue)
          : match.tossJson === null
            ? Prisma.JsonNull
            : (match.tossJson as Prisma.InputJsonValue);

      const updatedMatch = await tx.match.update({
        where: { id: match.id },
        data: {
          scoringMode: ScoringMode.BALL_BY_BALL,
          status: nextStatus,
          rulesSnapshotJson: (match.rulesSnapshotJson ??
            rules) as Prisma.InputJsonValue,
          tossJson: nextTossJson,
          winnerTeamId: isNowCompleted ? newWinnerId : null,
          resultType: isNowCompleted
            ? (matchState.result.resultType as MatchResultType | null)
            : null,
          marginRuns: isNowCompleted ? matchState.result.marginRuns : null,
          marginWickets: isNowCompleted ? matchState.result.marginWickets : null,
          marginBallsRemaining: isNowCompleted
            ? matchState.result.marginBallsRemaining
            : null,
          tieBreakerType: isNowCompleted
            ? matchState.result.tieBreakerType
            : null,
          momPlayerId: finalMomPlayerId,
          completedAt: isNowCompleted
            ? match.completedAt ?? new Date()
            : null,
          ogVersion: wasCompleted ? { increment: 1 } : match.ogVersion,
          ogImageUrl: wasCompleted ? null : match.ogImageUrl,
        },
        select: {
          id: true,
          status: true,
          matchNo: true,
          roundNumber: true,
          resultType: true,
          winnerTeamId: true,
          momPlayerId: true,
          scorerEpoch: true,
        },
      });

      if (isKnockoutRound) {
        await recomputeTournamentEliminations(match.tournamentId, tx);
      }

      if (!wasCompleted && isNowCompleted) {
        newlyCompleted = true;
        completedMeta = {
          matchNo: updatedMatch.matchNo,
          roundNumber: updatedMatch.roundNumber,
          resultType: updatedMatch.resultType,
          winnerTeamId: updatedMatch.winnerTeamId,
          momPlayerId: updatedMatch.momPlayerId,
        };
      }

      return {
        success: true as const,
        matchId: match.id,
        scorerEpoch: updatedMatch.scorerEpoch,
        appliedCount: newEvents.length,
        duplicateCount,
        lastSyncedSeq,
        matchStatus: updatedMatch.status,
        matchState,
      };
    },
    {
      timeout: 20000,
      maxWait: 10000,
    }
  );

  // Revalidate Next.js cache paths outside transaction
  try {
    revalidatePath(`/organizer/tournaments/${matchHeader.tournamentId}`);
    if (tournamentSlug) {
      revalidatePath(`/t/${tournamentSlug}`);
    }
    revalidatePath(`/m/${matchId}`);
    revalidatePath(`/scorer/${matchId}`);
  } catch {
    // Safe fallback in Vitest / non-Next runtime
  }

  if (newlyCompleted && completedMeta) {
    await recordAnalyticsEvent({
      eventName: "match_completed",
      actorUserId: userId ?? null,
      tournamentId: matchHeader.tournamentId,
      matchId,
      metaJson: completedMeta,
    });
  }

  return txResult;
}

export interface TakeoverMatchScoringResult {
  success: true;
  matchId: string;
  previousEpoch: number;
  scorerEpoch: number;
  matchStatus: MatchStatus;
  events: ScoringEvent[];
}

/**
 * Atomically increments `Match.scorerEpoch` so a new device (organizer or authorized
 * volunteer scorer) takes over live scoring and immediately invalidates stale phones
 * with `409 STALE_SCORER_EPOCH`.
 */
export async function takeoverMatchScoring({
  matchId,
  userId,
  staffId,
}: {
  matchId: string;
  userId?: string | null;
  staffId?: string | null;
}): Promise<TakeoverMatchScoringResult> {
  const matchHeader = await db.match.findFirst({
    where: {
      id: matchId,
      deletedAt: null,
      tournament: { deletedAt: null },
    },
    select: {
      id: true,
      tournamentId: true,
    },
  });

  if (!matchHeader) {
    throw new BatchSyncError(bn.scorer.matchNotFound, 404, "MATCH_NOT_FOUND");
  }

  await authorizeScorerForMatch({
    tournamentId: matchHeader.tournamentId,
    matchId,
    userId,
    staffId,
  });

  const txResult = await db.$transaction(async (tx) => {
    const existing = await tx.match.findFirst({
      where: {
        id: matchId,
        deletedAt: null,
        tournament: { deletedAt: null },
      },
      select: {
        id: true,
        scorerEpoch: true,
        isBye: true,
        deletedAt: true,
      },
    });

    if (!existing || existing.deletedAt !== null) {
      throw new BatchSyncError(bn.scorer.matchNotFound, 404, "MATCH_NOT_FOUND");
    }

    if (existing.isBye) {
      throw new BatchSyncError(
        bn.scorer.invalidMatchForScoring,
        400,
        "INVALID_MATCH"
      );
    }

    const updated = await tx.match.update({
      where: { id: existing.id },
      data: {
        scorerEpoch: { increment: 1 },
      },
      select: {
        id: true,
        scorerEpoch: true,
        status: true,
        events: {
          orderBy: [{ sequenceNo: "asc" }, { createdAt: "asc" }],
        },
      },
    });

    return {
      success: true as const,
      matchId: updated.id,
      previousEpoch: existing.scorerEpoch,
      scorerEpoch: updated.scorerEpoch,
      matchStatus: updated.status,
      events: updated.events.map(dbEventToScoringEvent),
    };
  });

  try {
    revalidatePath(`/scorer/${matchId}`);
  } catch {
    // Safe fallback in Vitest / non-Next runtime
  }

  return txResult;
}


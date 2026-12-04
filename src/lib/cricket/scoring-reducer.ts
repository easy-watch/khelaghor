import type { TournamentRules } from "./rules-schema";

// ============================================================================
// Pure Event-Sourced Cricket Scoring Reducer (v1.1)
// Zero React, DOM, DB, or network dependencies.
// Shared identically between the offline PWA scorer and server sync API.
// ============================================================================

export type MatchEventKind =
  | "MATCH_START"
  | "INNINGS_START"
  | "BALL"
  | "BATTER_IN"
  | "BOWLER_CHANGE"
  | "RETIRED"
  | "INNINGS_END"
  | "UNDO";

export type RetiredReason = "HURT" | "OUT";

export type ExtraType =
  | "NONE"
  | "WIDE"
  | "NO_BALL"
  | "BYE"
  | "LEG_BYE"
  | "PENALTY";

export type WicketType =
  | "BOWLED"
  | "CAUGHT"
  | "RUN_OUT"
  | "STUMPED"
  | "LBW"
  | "HIT_WICKET"
  | "OTHER";

export type MatchResultType =
  | "BY_RUNS"
  | "BY_WICKETS"
  | "TIE"
  | "SUPER_OVER"
  | "WALKOVER"
  | "ABANDONED"
  | "BYE";

export type InningsEndReason =
  | "ALL_OUT"
  | "OVERS_COMPLETED"
  | "TARGET_CHASED"
  | "MANUAL";

export type MatchLifecycleStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "INNINGS_BREAK"
  | "SUPER_OVER_BREAK"
  | "COMPLETED";

export type TossDecision = "BAT" | "BOWL";

export interface LineupPlayer {
  playerId: string;
  teamId: string;
  playerName?: string | null;
  battingOrder?: number | null;
  isPlayingXI?: boolean;
  isSubstitute?: boolean;
}

export interface ScoringEvent {
  clientUuid: string;
  eventKind: MatchEventKind;
  sequenceNo: number;
  scorerEpoch?: number;

  // Optional innings routing for multi-innings match event streams
  inningsNo?: number | null;
  isSuperOver?: boolean | null;

  // MATCH_START / INNINGS_START metadata
  teamAId?: string | null;
  teamBId?: string | null;
  tossWonByTeamId?: string | null;
  tossDecision?: TossDecision | null;
  battingTeamId?: string | null;
  bowlingTeamId?: string | null;
  allottedBalls?: number | null;

  // UNDO
  targetClientUuid?: string | null;

  // BATTER_IN / BOWLER_CHANGE / RETIRED
  incomingPlayerId?: string | null;
  outgoingPlayerId?: string | null;
  retiredReason?: RetiredReason | null;

  // BALL delivery context
  overNo?: number | null;
  ballInOver?: number | null;
  strikerId?: string | null;
  nonStrikerId?: string | null;
  bowlerId?: string | null;

  // BALL scoring & extras
  runsOffBat?: number;
  runsRan?: number;
  extraType?: ExtraType;
  extraRuns?: number;
  isLegalDelivery?: boolean;
  isBoundary?: boolean;

  // BALL wicket details
  isWicket?: boolean;
  wicketType?: WicketType | null;
  outPlayerId?: string | null;
  fielderId?: string | null;
  crossedOnWicket?: boolean;
}

export interface InningsOptions {
  inningsNo?: number;
  isSuperOver?: boolean;
  battingTeamId?: string;
  bowlingTeamId?: string;
  allottedBalls?: number | null;
  target?: number | null;
}

export interface MatchContext {
  teamAId?: string;
  teamBId?: string;
  tossWonByTeamId?: string | null;
  tossDecision?: TossDecision | null;
  allottedBallsPerInnings?: number | null;
}

export interface ExtrasBreakdown {
  total: number;
  wide: number;
  noBall: number;
  bye: number;
  legBye: number;
  penalty: number;
}

export interface BatterInningsStats {
  playerId: string;
  playerName: string;
  battingPosition: number;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  isRetiredHurt: boolean;
  isRetiredOut: boolean;
  wicketType: WicketType | null;
  dismissalText: string | null;
  outBowlerId: string | null;
  outFielderId: string | null;
  isAtCrease: boolean;
  isOnStrike: boolean;
}

export interface BowlerInningsStats {
  playerId: string;
  playerName: string;
  ballsBowled: number;
  oversFormatted: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  wides: number;
  noBalls: number;
  dots: number;
  isCurrentBowler: boolean;
  canBowlNextOver: boolean;
}

export interface FielderStats {
  playerId: string;
  catches: number;
  runOuts: number;
  stumpings: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  runs: number;
  legalBalls: number;
  oversFormatted: string;
  outPlayerId: string;
  wicketType: WicketType | "RETIRED_OUT";
  bowlerId: string | null;
  fielderId: string | null;
}

export interface BallSummary {
  clientUuid: string;
  sequenceNo: number;
  overNo: number;
  ballInOver: number;
  strikerId: string;
  nonStrikerId: string | null;
  bowlerId: string;
  runsOffBat: number;
  runsRan: number;
  extraType: ExtraType;
  extraRuns: number;
  totalRuns: number;
  isLegalDelivery: boolean;
  isWicket: boolean;
  wicketType: WicketType | null;
  outPlayerId: string | null;
  label: string;
  isBoundary?: boolean;
}

export type ValidationErrorCode =
  | "INNINGS_ALREADY_COMPLETED"
  | "NO_STRIKER_AT_CREASE"
  | "NO_BOWLER_SELECTED"
  | "BOWLER_MAX_OVERS_EXCEEDED"
  | "CONSECUTIVE_OVERS_NOT_ALLOWED"
  | "INVALID_WICKET_ON_WIDE"
  | "INVALID_WICKET_ON_NO_BALL"
  | "INVALID_WICKET_ON_BYE_OR_LEGBYE"
  | "INVALID_WICKET_ON_PENALTY"
  | "INVALID_OUT_PLAYER"
  | "INVALID_DELIVERY_PLAYER"
  | "MISSING_WICKET_TYPE"
  | "INVALID_RUNS_ON_EXTRA"
  | "BATTER_ALREADY_OUT"
  | "BATTER_ALREADY_AT_CREASE"
  | "NO_VACANT_BATTING_SLOT"
  | "OUTGOING_BATTER_NOT_AT_CREASE"
  | "DANGLING_UNDO_TARGET";

export interface ReducerValidationError {
  code: ValidationErrorCode;
  message: string;
  clientUuid: string;
  sequenceNo: number;
}

export interface InningsState {
  inningsNo: number;
  isSuperOver: boolean;
  battingTeamId: string;
  bowlingTeamId: string;

  runs: number;
  wickets: number;
  legalBalls: number;
  allottedBalls: number;
  maxWickets: number;
  oversFormatted: string;
  currentOverNo: number;
  currentBallInOver: number;
  runRate: number;
  extras: ExtrasBreakdown;

  currentStrikerId: string | null;
  currentNonStrikerId: string | null;
  currentBowlerId: string | null;
  lastOverBowlerId: string | null;

  needsBowlerChange: boolean;
  needsBatterIn: boolean;
  isLastManStanding: boolean;
  isCompleted: boolean;
  endedReason: InningsEndReason | null;

  target: number | null;
  requiredRuns: number | null;
  ballsRemaining: number | null;
  requiredRunRate: number | null;

  battingCard: BatterInningsStats[];
  bowlingCard: BowlerInningsStats[];
  fieldingStats: Record<string, FielderStats>;
  fallOfWickets: FallOfWicket[];
  currentOverEvents: BallSummary[];
  recentBalls: BallSummary[];

  lastEventSeq: number;
  activeEventCount: number;
  totalEventCount: number;
  undoneClientUuids: string[];
  validationErrors: ReducerValidationError[];
}

export interface MatchResultSummary {
  isCompleted: boolean;
  winnerTeamId: string | null;
  resultType: MatchResultType | null;
  marginRuns: number | null;
  marginWickets: number | null;
  marginBallsRemaining: number | null;
  tieBreakerType: string | null;
}

export interface ChaseState {
  target: number;
  runsNeeded: number;
  ballsRemaining: number;
  requiredRunRate: number | null;
}

export interface MatchState {
  status: MatchLifecycleStatus;
  teamAId: string | null;
  teamBId: string | null;
  tossWonByTeamId: string | null;
  tossDecision: TossDecision | null;
  currentInningsNo: number;
  innings: Record<number, InningsState>;
  inningsList: InningsState[];
  currentInnings: InningsState | null;
  chase: ChaseState | null;
  result: MatchResultSummary;
  totalEventCount: number;
  activeEventCount: number;
  undoneClientUuids: string[];
  validationErrors: ReducerValidationError[];
}

// ============================================================================
// Pure Formatting & Lookup Helpers
// ============================================================================

export function formatOvers(legalBalls: number, ballsPerOver: number): string {
  const safeBalls = Math.max(0, legalBalls);
  const safeBpo = Math.max(1, ballsPerOver);
  const completedOvers = Math.floor(safeBalls / safeBpo);
  const remainderBalls = safeBalls % safeBpo;
  return `${completedOvers}.${remainderBalls}`;
}

export function buildPlayerNameMap(
  lineup: readonly LineupPlayer[]
): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of lineup) {
    if (entry.playerName && entry.playerName.trim().length > 0) {
      map.set(entry.playerId, entry.playerName.trim());
    }
  }
  return map;
}

function getPlayerLabel(
  playerId: string | null | undefined,
  nameMap: Map<string, string>
): string {
  if (!playerId) return "";
  return nameMap.get(playerId) ?? playerId;
}

function formatDismissalText(
  wicketType: WicketType,
  bowlerId: string | null,
  fielderId: string | null,
  nameMap: Map<string, string>
): string {
  const bowlerName = getPlayerLabel(bowlerId, nameMap);
  const fielderName = getPlayerLabel(fielderId, nameMap);

  switch (wicketType) {
    case "BOWLED":
      return bowlerName ? `b ${bowlerName}` : "bowled";
    case "CAUGHT":
      if (fielderName && bowlerName) {
        return fielderId === bowlerId
          ? `c & b ${bowlerName}`
          : `c ${fielderName} b ${bowlerName}`;
      }
      return bowlerName ? `c ? b ${bowlerName}` : "caught";
    case "LBW":
      return bowlerName ? `lbw b ${bowlerName}` : "lbw";
    case "STUMPED":
      if (fielderName && bowlerName) return `st ${fielderName} b ${bowlerName}`;
      return bowlerName ? `st b ${bowlerName}` : "stumped";
    case "HIT_WICKET":
      return bowlerName ? `hit wicket b ${bowlerName}` : "hit wicket";
    case "RUN_OUT":
      return fielderName ? `run out (${fielderName})` : "run out";
    case "OTHER":
      return "out (other)";
  }
}

export function formatBallLabel(
  runsOffBat: number,
  extraType: ExtraType,
  extraRuns: number,
  isWicket: boolean,
  wicketType: WicketType | null
): string {
  const parts: string[] = [];
  if (extraType === "WIDE") {
    parts.push(extraRuns > 1 ? `${extraRuns}Wd` : "Wd");
  } else if (extraType === "NO_BALL") {
    const label = runsOffBat > 0 ? `NB+${runsOffBat}` : "NB";
    parts.push(extraRuns > 1 ? `${label}+${extraRuns - 1}` : label);
  } else if (extraType === "BYE") {
    parts.push(`${extraRuns}B`);
  } else if (extraType === "LEG_BYE") {
    parts.push(`${extraRuns}LB`);
  } else if (extraType === "PENALTY") {
    parts.push(`${extraRuns}P`);
  } else {
    parts.push(String(runsOffBat));
  }

  if (isWicket) {
    parts.push(wicketType === "RUN_OUT" ? "W(RO)" : "W");
  }
  return parts.join("+");
}

// ============================================================================
// Append-Only UNDO Resolution (Non-Mutating, Supports Chained Undos & Redos)
// ============================================================================

export interface UndoResolutionResult<T extends ScoringEvent> {
  sortedEvents: T[];
  activeEvents: T[];
  undoneClientUuids: string[];
  danglingUndoErrors: ReducerValidationError[];
}

/**
 * Resolves append-only UNDO events without mutating or deleting prior history.
 *
 * Algorithm:
 * 1. Sort a copy of events by `sequenceNo` ascending (preserving array order on ties),
 *    deduplicating identical `clientUuid`s.
 * 2. Resolve any UNDO missing `targetClientUuid` by pairing it with the latest prior
 *    active event in the same innings (if available).
 * 3. Walk backwards from the newest event to the oldest:
 *    - If an event's `clientUuid` is in `cancelledUuids`, skip it (so an undone UNDO
 *      restores its original target — supporting redo chains!).
 *    - Otherwise, if the event is `UNDO`, add its target `clientUuid` to `cancelledUuids`.
 */
export function resolveActiveEvents<T extends ScoringEvent>(
  events: readonly T[]
): UndoResolutionResult<T> {
  const seenUuids = new Set<string>();
  const indexed: { event: T; index: number }[] = [];

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (!ev || !ev.clientUuid) continue;
    if (seenUuids.has(ev.clientUuid)) continue;
    seenUuids.add(ev.clientUuid);
    indexed.push({ event: ev, index: i });
  }

  indexed.sort((a, b) => {
    if (a.event.sequenceNo !== b.event.sequenceNo) {
      return a.event.sequenceNo - b.event.sequenceNo;
    }
    return a.index - b.index;
  });

  const sortedEvents = indexed.map((item) => item.event);
  const allEventUuids = new Set(sortedEvents.map((e) => e.clientUuid));

  // If any UNDO omits targetClientUuid, compute an implicit target lazily forward
  const resolvedTargets = new Map<string, string>();
  const activeStack: T[] = [];
  for (const ev of sortedEvents) {
    if (ev.eventKind === "UNDO") {
      if (ev.targetClientUuid) {
        resolvedTargets.set(ev.clientUuid, ev.targetClientUuid);
        const targetIdx = activeStack.findIndex(
          (c) => c.clientUuid === ev.targetClientUuid
        );
        if (targetIdx !== -1) {
          activeStack.splice(targetIdx, 1);
        }
      } else {
        // Find most recent prior event in same innings (or any non-MATCH_START event)
        for (let j = activeStack.length - 1; j >= 0; j--) {
          const candidate = activeStack[j];
          if (
            candidate.eventKind !== "MATCH_START" &&
            (ev.inningsNo == null ||
              candidate.inningsNo == null ||
              candidate.inningsNo === ev.inningsNo)
          ) {
            resolvedTargets.set(ev.clientUuid, candidate.clientUuid);
            activeStack.splice(j, 1);
            break;
          }
        }
      }
    } else {
      activeStack.push(ev);
    }
  }

  const cancelledUuids = new Set<string>();
  const danglingUndoErrors: ReducerValidationError[] = [];

  for (let i = sortedEvents.length - 1; i >= 0; i--) {
    const ev = sortedEvents[i];
    if (cancelledUuids.has(ev.clientUuid)) {
      continue;
    }
    if (ev.eventKind === "UNDO") {
      const targetUuid = resolvedTargets.get(ev.clientUuid);
      if (!targetUuid || !allEventUuids.has(targetUuid)) {
        danglingUndoErrors.push({
          code: "DANGLING_UNDO_TARGET",
          message: `UNDO event ${ev.clientUuid} points to missing target ${targetUuid ?? "none"}`,
          clientUuid: ev.clientUuid,
          sequenceNo: ev.sequenceNo,
        });
      } else {
        cancelledUuids.add(targetUuid);
      }
    }
  }

  const activeEvents = sortedEvents.filter(
    (ev) => ev.eventKind !== "UNDO" && !cancelledUuids.has(ev.clientUuid)
  );

  return {
    sortedEvents,
    activeEvents,
    undoneClientUuids: Array.from(cancelledUuids),
    danglingUndoErrors,
  };
}

// ============================================================================
// Cricket Rule Checks (Wicket Matrix, Legal Delivery, Bowler Quotas)
// ============================================================================

const WIDE_ALLOWED_WICKETS = new Set<WicketType>([
  "STUMPED",
  "RUN_OUT",
  "HIT_WICKET",
  "OTHER",
]);

const NO_BALL_ALLOWED_WICKETS = new Set<WicketType>(["RUN_OUT", "OTHER"]);
const BYE_LEGBYE_ALLOWED_WICKETS = new Set<WicketType>(["RUN_OUT", "OTHER"]);

const BOWLER_CREDITED_WICKETS = new Set<WicketType>([
  "BOWLED",
  "CAUGHT",
  "STUMPED",
  "LBW",
  "HIT_WICKET",
]);

export function isDeliveryLegal(
  extraType: ExtraType,
  rules: TournamentRules
): boolean {
  switch (extraType) {
    case "NONE":
    case "BYE":
    case "LEG_BYE":
      return true;
    case "WIDE":
      return !rules.wideRebowl;
    case "NO_BALL":
      return !rules.noBallRebowl;
    case "PENALTY":
      return false;
  }
}

export function isWicketCreditedToBowler(
  extraType: ExtraType,
  wicketType: WicketType
): boolean {
  if (extraType === "NO_BALL" || extraType === "BYE" || extraType === "LEG_BYE" || extraType === "PENALTY") {
    return false;
  }
  return BOWLER_CREDITED_WICKETS.has(wicketType);
}

// ============================================================================
// Internal Mutable Accumulator for Single-Innings Reduction
// ============================================================================

interface InternalBatter {
  playerId: string;
  playerName: string;
  battingPosition: number;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  isRetiredHurt: boolean;
  isRetiredOut: boolean;
  wicketType: WicketType | null;
  dismissalText: string | null;
  outBowlerId: string | null;
  outFielderId: string | null;
}

interface InternalBowler {
  playerId: string;
  playerName: string;
  ballsBowled: number;
  maidens: number;
  runsConceded: number;
  wickets: number;
  wides: number;
  noBalls: number;
  dots: number;
}

interface InternalInningsAccumulator {
  inningsNo: number;
  isSuperOver: boolean;
  battingTeamId: string;
  bowlingTeamId: string;
  allottedBalls: number;
  maxWickets: number;
  maxBallsPerBowler: number;
  target: number | null;

  runs: number;
  wickets: number;
  legalBalls: number;
  extras: ExtrasBreakdown;

  currentStrikerId: string | null;
  currentNonStrikerId: string | null;
  currentBowlerId: string | null;
  lastOverBowlerId: string | null;
  needsBowlerChange: boolean;
  needsBatterIn: boolean;
  isLastManStanding: boolean;
  isCompleted: boolean;
  endedReason: InningsEndReason | null;

  // Current over maiden & ball tracking
  currentOverNumber: number;
  currentOverLegalBalls: number;
  currentOverBowlerRuns: number;
  currentOverBowlerId: string | null;
  currentOverSingleBowler: boolean;
  currentOverEvents: BallSummary[];
  recentBalls: BallSummary[];

  batters: Map<string, InternalBatter>;
  batterOrder: string[];
  bowlers: Map<string, InternalBowler>;
  bowlerOrder: string[];
  fieldingStats: Record<string, FielderStats>;
  fallOfWickets: FallOfWicket[];

  lastEventSeq: number;
  validationErrors: ReducerValidationError[];
}

function createInningsAccumulator(
  rules: TournamentRules,
  options: InningsOptions
): InternalInningsAccumulator {
  const isSuperOver = Boolean(options.isSuperOver);
  const inningsNo = options.inningsNo ?? 1;
  const defaultAllotted = isSuperOver
    ? rules.ballsPerOver
    : rules.oversPerInnings * rules.ballsPerOver;
  const allottedBalls =
    options.allottedBalls != null && options.allottedBalls > 0
      ? options.allottedBalls
      : defaultAllotted;

  // Super Over allows 2 wickets max; standard cricket allows (players - 1), or (players) in LMS
  const maxWickets = isSuperOver
    ? Math.min(2, Math.max(1, rules.playersPerTeam - 1))
    : rules.lastManStands
      ? rules.playersPerTeam
      : Math.max(1, rules.playersPerTeam - 1);

  const maxOversPerBowler = isSuperOver ? 1 : rules.maxOversPerBowler;
  const maxBallsPerBowler = maxOversPerBowler * rules.ballsPerOver;

  return {
    inningsNo,
    isSuperOver,
    battingTeamId: options.battingTeamId ?? "",
    bowlingTeamId: options.bowlingTeamId ?? "",
    allottedBalls,
    maxWickets,
    maxBallsPerBowler,
    target: options.target ?? null,

    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: {
      total: 0,
      wide: 0,
      noBall: 0,
      bye: 0,
      legBye: 0,
      penalty: 0,
    },

    currentStrikerId: null,
    currentNonStrikerId: null,
    currentBowlerId: null,
    lastOverBowlerId: null,
    needsBowlerChange: false,
    needsBatterIn: false,
    isLastManStanding: false,
    isCompleted: false,
    endedReason: null,

    currentOverNumber: 1,
    currentOverLegalBalls: 0,
    currentOverBowlerRuns: 0,
    currentOverBowlerId: null,
    currentOverSingleBowler: true,
    currentOverEvents: [],
    recentBalls: [],

    batters: new Map(),
    batterOrder: [],
    bowlers: new Map(),
    bowlerOrder: [],
    fieldingStats: {},
    fallOfWickets: [],

    lastEventSeq: 0,
    validationErrors: [],
  };
}

function getOrCreateBatter(
  acc: InternalInningsAccumulator,
  playerId: string,
  nameMap: Map<string, string>
): InternalBatter {
  let batter = acc.batters.get(playerId);
  if (!batter) {
    batter = {
      playerId,
      playerName: getPlayerLabel(playerId, nameMap),
      battingPosition: acc.batterOrder.length + 1,
      runs: 0,
      ballsFaced: 0,
      fours: 0,
      sixes: 0,
      isOut: false,
      isRetiredHurt: false,
      isRetiredOut: false,
      wicketType: null,
      dismissalText: null,
      outBowlerId: null,
      outFielderId: null,
    };
    acc.batters.set(playerId, batter);
    acc.batterOrder.push(playerId);
  }
  return batter;
}

function getOrCreateBowler(
  acc: InternalInningsAccumulator,
  playerId: string,
  nameMap: Map<string, string>
): InternalBowler {
  let bowler = acc.bowlers.get(playerId);
  if (!bowler) {
    bowler = {
      playerId,
      playerName: getPlayerLabel(playerId, nameMap),
      ballsBowled: 0,
      maidens: 0,
      runsConceded: 0,
      wickets: 0,
      wides: 0,
      noBalls: 0,
      dots: 0,
    };
    acc.bowlers.set(playerId, bowler);
    acc.bowlerOrder.push(playerId);
  }
  return bowler;
}

function getOrCreateFielder(
  acc: InternalInningsAccumulator,
  playerId: string
): FielderStats {
  if (!acc.fieldingStats[playerId]) {
    acc.fieldingStats[playerId] = {
      playerId,
      catches: 0,
      runOuts: 0,
      stumpings: 0,
    };
  }
  return acc.fieldingStats[playerId];
}

function countDismissedOrRetiredOut(acc: InternalInningsAccumulator): number {
  let count = 0;
  for (const b of acc.batters.values()) {
    if (b.isOut) count++;
  }
  return count;
}

function countRetiredHurtWaiting(acc: InternalInningsAccumulator): number {
  let count = 0;
  for (const b of acc.batters.values()) {
    if (b.isRetiredHurt && !b.isOut) count++;
  }
  return count;
}

function checkLastManStandsAndInningsEnd(
  acc: InternalInningsAccumulator,
  rules: TournamentRules
): void {
  // 1. Target chased in 2nd innings / Super Over chase
  if (acc.target !== null && acc.runs >= acc.target) {
    acc.isCompleted = true;
    acc.endedReason = "TARGET_CHASED";
    acc.needsBatterIn = false;
    acc.needsBowlerChange = false;
    return;
  }

  // 2. All out check
  if (acc.wickets >= acc.maxWickets) {
    acc.isCompleted = true;
    acc.endedReason = "ALL_OUT";
    acc.needsBatterIn = false;
    acc.needsBowlerChange = false;
    return;
  }

  // 3. Last Man Stands transition check:
  // When LMS is enabled (and not Super Over), if (playersPerTeam - 1) wickets have fallen
  // and no retired-hurt batter is waiting to return, the remaining batter bats solo!
  if (
    !acc.isSuperOver &&
    rules.lastManStands &&
    countDismissedOrRetiredOut(acc) === rules.playersPerTeam - 1 &&
    countRetiredHurtWaiting(acc) === 0
  ) {
    acc.isLastManStanding = true;
    if (acc.currentStrikerId === null && acc.currentNonStrikerId !== null) {
      acc.currentStrikerId = acc.currentNonStrikerId;
    }
    acc.currentNonStrikerId = null;
    acc.needsBatterIn = false;
  }

  // 4. Allotted overs completed check
  if (acc.legalBalls >= acc.allottedBalls) {
    acc.isCompleted = true;
    acc.endedReason = "OVERS_COMPLETED";
    acc.needsBatterIn = false;
    acc.needsBowlerChange = false;
  }
}

function validateEventAgainstAccumulator(
  acc: InternalInningsAccumulator,
  ev: ScoringEvent,
  rules: TournamentRules
): ReducerValidationError | null {
  if (acc.isCompleted) {
    return {
      code: "INNINGS_ALREADY_COMPLETED",
      message: `Cannot apply ${ev.eventKind} after innings ${acc.inningsNo} is already completed.`,
      clientUuid: ev.clientUuid,
      sequenceNo: ev.sequenceNo,
    };
  }

  if (ev.eventKind === "BATTER_IN") {
    const incomingId = ev.incomingPlayerId;
    if (!incomingId) return null;
    const existing = acc.batters.get(incomingId);
    if (existing?.isOut) {
      return {
        code: "BATTER_ALREADY_OUT",
        message: `Batter ${incomingId} is already out and cannot bat again.`,
        clientUuid: ev.clientUuid,
        sequenceNo: ev.sequenceNo,
      };
    }
    if (
      incomingId === acc.currentStrikerId ||
      incomingId === acc.currentNonStrikerId
    ) {
      return {
        code: "BATTER_ALREADY_AT_CREASE",
        message: `Batter ${incomingId} is already at the crease.`,
        clientUuid: ev.clientUuid,
        sequenceNo: ev.sequenceNo,
      };
    }
    if (acc.currentStrikerId !== null && acc.currentNonStrikerId !== null) {
      return {
        code: "NO_VACANT_BATTING_SLOT",
        message: "Both striker and non-striker slots are already occupied.",
        clientUuid: ev.clientUuid,
        sequenceNo: ev.sequenceNo,
      };
    }
    return null;
  }

  if (ev.eventKind === "BOWLER_CHANGE") {
    const newBowlerId = ev.incomingPlayerId;
    if (!newBowlerId) return null;
    const bowlerStats = acc.bowlers.get(newBowlerId);
    if (bowlerStats && bowlerStats.ballsBowled >= acc.maxBallsPerBowler) {
      return {
        code: "BOWLER_MAX_OVERS_EXCEEDED",
        message: `Bowler ${newBowlerId} has already reached the max quota of ${acc.maxBallsPerBowler / rules.ballsPerOver} overs.`,
        clientUuid: ev.clientUuid,
        sequenceNo: ev.sequenceNo,
      };
    }
    if (
      acc.currentOverLegalBalls === 0 &&
      acc.legalBalls > 0 &&
      acc.lastOverBowlerId === newBowlerId &&
      acc.allottedBalls > rules.ballsPerOver
    ) {
      return {
        code: "CONSECUTIVE_OVERS_NOT_ALLOWED",
        message: `Bowler ${newBowlerId} cannot bowl two consecutive overs.`,
        clientUuid: ev.clientUuid,
        sequenceNo: ev.sequenceNo,
      };
    }
    return null;
  }

  if (ev.eventKind === "RETIRED") {
    const outgoingId = ev.outgoingPlayerId;
    const outgoingBatter = outgoingId ? acc.batters.get(outgoingId) : undefined;
    const isOffCreaseRetiredHurtToOut =
      ev.retiredReason === "OUT" &&
      Boolean(outgoingBatter?.isRetiredHurt) &&
      !outgoingBatter?.isOut;

    if (
      !outgoingId ||
      (!isOffCreaseRetiredHurtToOut &&
        outgoingId !== acc.currentStrikerId &&
        outgoingId !== acc.currentNonStrikerId)
    ) {
      return {
        code: "OUTGOING_BATTER_NOT_AT_CREASE",
        message: `Outgoing batter ${outgoingId ?? "unknown"} is not currently at the crease.`,
        clientUuid: ev.clientUuid,
        sequenceNo: ev.sequenceNo,
      };
    }
    if (ev.incomingPlayerId) {
      const incoming = acc.batters.get(ev.incomingPlayerId);
      if (incoming?.isOut) {
        return {
          code: "BATTER_ALREADY_OUT",
          message: `Incoming batter ${ev.incomingPlayerId} is already out.`,
          clientUuid: ev.clientUuid,
          sequenceNo: ev.sequenceNo,
        };
      }
    }
    return null;
  }

  if (ev.eventKind === "BALL") {
    const extraType: ExtraType = ev.extraType ?? "NONE";
    const runsOffBat = ev.runsOffBat ?? 0;
    const extraRuns = ev.extraRuns ?? 0;

    // Striker check (unless PENALTY runs awarded between balls)
    const effectiveStrikerId = ev.strikerId ?? acc.currentStrikerId;
    if (extraType !== "PENALTY" && !effectiveStrikerId) {
      return {
        code: "NO_STRIKER_AT_CREASE",
        message: "No striker is currently at the crease.",
        clientUuid: ev.clientUuid,
        sequenceNo: ev.sequenceNo,
      };
    }

    // A client cannot impersonate a different batter or bowler than the current
    // innings state. Resolve omitted IDs from the accumulator, then validate them.
    const effectiveNonStrikerId = ev.nonStrikerId ?? acc.currentNonStrikerId;
    const isLastManSingleBatter =
      acc.isLastManStanding &&
      effectiveStrikerId === acc.currentStrikerId &&
      effectiveNonStrikerId === acc.currentStrikerId;
    if (
      extraType !== "PENALTY" &&
      (effectiveStrikerId !== acc.currentStrikerId ||
        (!isLastManSingleBatter &&
          effectiveNonStrikerId !== acc.currentNonStrikerId))
    ) {
      return {
        code: "INVALID_DELIVERY_PLAYER",
        message: "Delivery batter IDs do not match the current crease state.",
        clientUuid: ev.clientUuid,
        sequenceNo: ev.sequenceNo,
      };
    }

    const effectiveBowlerId = ev.bowlerId ?? acc.currentBowlerId;
    if (
      extraType !== "PENALTY" &&
      effectiveBowlerId !== acc.currentBowlerId
    ) {
      return {
        code: "NO_BOWLER_SELECTED",
        message: "Delivery bowler ID does not match the current bowler.",
        clientUuid: ev.clientUuid,
        sequenceNo: ev.sequenceNo,
      };
    }

    // Bowler check (unless PENALTY)
    if (extraType !== "PENALTY") {
      if (!effectiveBowlerId) {
        return {
          code: "NO_BOWLER_SELECTED",
          message: "No bowler is selected for this delivery.",
          clientUuid: ev.clientUuid,
          sequenceNo: ev.sequenceNo,
        };
      }
      const bowlerStats = acc.bowlers.get(effectiveBowlerId);
      if (bowlerStats && bowlerStats.ballsBowled >= acc.maxBallsPerBowler) {
        return {
          code: "BOWLER_MAX_OVERS_EXCEEDED",
          message: `Bowler ${effectiveBowlerId} has already completed their maximum allowed overs.`,
          clientUuid: ev.clientUuid,
          sequenceNo: ev.sequenceNo,
        };
      }
      if (
        acc.currentOverLegalBalls === 0 &&
        acc.legalBalls > 0 &&
        acc.lastOverBowlerId === effectiveBowlerId &&
        acc.allottedBalls > rules.ballsPerOver
      ) {
        return {
          code: "CONSECUTIVE_OVERS_NOT_ALLOWED",
          message: `Bowler ${effectiveBowlerId} cannot bowl two consecutive overs.`,
          clientUuid: ev.clientUuid,
          sequenceNo: ev.sequenceNo,
        };
      }
    }

    // Validate runs vs extraType invariants
    if (
      (extraType === "WIDE" ||
        extraType === "BYE" ||
        extraType === "LEG_BYE" ||
        extraType === "PENALTY") &&
      runsOffBat > 0
    ) {
      return {
        code: "INVALID_RUNS_ON_EXTRA",
        message: `runsOffBat (${runsOffBat}) must be 0 on a ${extraType} delivery.`,
        clientUuid: ev.clientUuid,
        sequenceNo: ev.sequenceNo,
      };
    }

    if (extraType === "WIDE" && extraRuns < rules.wideRuns) {
      return {
        code: "INVALID_RUNS_ON_EXTRA",
        message: `WIDE extraRuns (${extraRuns}) cannot be less than rules.wideRuns (${rules.wideRuns}).`,
        clientUuid: ev.clientUuid,
        sequenceNo: ev.sequenceNo,
      };
    }

    if (extraType === "NO_BALL" && extraRuns < rules.noBallRuns) {
      return {
        code: "INVALID_RUNS_ON_EXTRA",
        message: `NO_BALL extraRuns (${extraRuns}) cannot be less than rules.noBallRuns (${rules.noBallRuns}).`,
        clientUuid: ev.clientUuid,
        sequenceNo: ev.sequenceNo,
      };
    }

    // Validate full Wide / No-Ball / Bye / Leg-Bye + Wicket matrix
    if (ev.isWicket) {
      const wicketType = ev.wicketType;
      if (!wicketType) {
        return {
          code: "MISSING_WICKET_TYPE",
          message: "isWicket is true but wicketType is missing.",
          clientUuid: ev.clientUuid,
          sequenceNo: ev.sequenceNo,
        };
      }

      if (extraType === "WIDE" && !WIDE_ALLOWED_WICKETS.has(wicketType)) {
        return {
          code: "INVALID_WICKET_ON_WIDE",
          message: `Wicket type ${wicketType} is not allowed off a WIDE delivery.`,
          clientUuid: ev.clientUuid,
          sequenceNo: ev.sequenceNo,
        };
      }

      if (extraType === "NO_BALL" && !NO_BALL_ALLOWED_WICKETS.has(wicketType)) {
        return {
          code: "INVALID_WICKET_ON_NO_BALL",
          message: `Wicket type ${wicketType} is not allowed off a NO_BALL delivery.`,
          clientUuid: ev.clientUuid,
          sequenceNo: ev.sequenceNo,
        };
      }

      if (
        (extraType === "BYE" || extraType === "LEG_BYE") &&
        !BYE_LEGBYE_ALLOWED_WICKETS.has(wicketType)
      ) {
        return {
          code: "INVALID_WICKET_ON_BYE_OR_LEGBYE",
          message: `Wicket type ${wicketType} is not allowed on a ${extraType} delivery.`,
          clientUuid: ev.clientUuid,
          sequenceNo: ev.sequenceNo,
        };
      }

      if (extraType === "PENALTY") {
        return {
          code: "INVALID_WICKET_ON_PENALTY",
          message: "A wicket cannot occur on a PENALTY event.",
          clientUuid: ev.clientUuid,
          sequenceNo: ev.sequenceNo,
        };
      }

      const effectiveNonStrikerId = ev.nonStrikerId ?? acc.currentNonStrikerId;
      const outPlayerId = ev.outPlayerId ?? effectiveStrikerId;
      if (wicketType === "RUN_OUT" || wicketType === "OTHER") {
        if (
          outPlayerId !== effectiveStrikerId &&
          outPlayerId !== effectiveNonStrikerId
        ) {
          return {
            code: "INVALID_OUT_PLAYER",
            message: `outPlayerId ${outPlayerId ?? "null"} is not currently at the crease.`,
            clientUuid: ev.clientUuid,
            sequenceNo: ev.sequenceNo,
          };
        }
      } else if (outPlayerId !== effectiveStrikerId) {
        return {
          code: "INVALID_OUT_PLAYER",
          message: `Only the striker can be dismissed by ${wicketType}.`,
          clientUuid: ev.clientUuid,
          sequenceNo: ev.sequenceNo,
        };
      }
    }
  }

  return null;
}

/**
 * Validates a candidate ScoringEvent against the current InningsState without mutating state.
 */
export function validateInningsEvent(
  events: readonly ScoringEvent[],
  candidateEvent: ScoringEvent,
  rules: TournamentRules,
  lineup: readonly LineupPlayer[] = [],
  options: InningsOptions = {}
): ReducerValidationError | null {
  if (candidateEvent.eventKind === "UNDO") {
    if (!candidateEvent.targetClientUuid) return null;
    const exists = events.some(
      (e) => e.clientUuid === candidateEvent.targetClientUuid
    );
    if (!exists) {
      return {
        code: "DANGLING_UNDO_TARGET",
        message: `Target event ${candidateEvent.targetClientUuid} not found for UNDO.`,
        clientUuid: candidateEvent.clientUuid,
        sequenceNo: candidateEvent.sequenceNo,
      };
    }
    return null;
  }

  const acc = reduceInningsAccumulator(events, rules, lineup, options);
  return validateEventAgainstAccumulator(acc, candidateEvent, rules);
}

function applyEventToAccumulator(
  acc: InternalInningsAccumulator,
  ev: ScoringEvent,
  rules: TournamentRules,
  nameMap: Map<string, string>
): void {
  acc.lastEventSeq = Math.max(acc.lastEventSeq, ev.sequenceNo);

  if (ev.eventKind === "INNINGS_START") {
    if (ev.battingTeamId) acc.battingTeamId = ev.battingTeamId;
    if (ev.bowlingTeamId) acc.bowlingTeamId = ev.bowlingTeamId;
    if (ev.allottedBalls != null && ev.allottedBalls > 0) {
      acc.allottedBalls = ev.allottedBalls;
    }
    if (ev.strikerId) {
      acc.currentStrikerId = ev.strikerId;
      getOrCreateBatter(acc, ev.strikerId, nameMap);
    }
    if (ev.nonStrikerId) {
      acc.currentNonStrikerId = ev.nonStrikerId;
      getOrCreateBatter(acc, ev.nonStrikerId, nameMap);
    }
    if (ev.bowlerId) {
      acc.currentBowlerId = ev.bowlerId;
      getOrCreateBowler(acc, ev.bowlerId, nameMap);
      acc.needsBowlerChange = false;
    }
    return;
  }

  if (ev.eventKind === "INNINGS_END") {
    acc.isCompleted = true;
    acc.endedReason = "MANUAL";
    acc.needsBatterIn = false;
    acc.needsBowlerChange = false;
    return;
  }

  const validationError = validateEventAgainstAccumulator(acc, ev, rules);
  if (validationError) {
    acc.validationErrors.push(validationError);
    return;
  }

  switch (ev.eventKind) {
    case "BATTER_IN": {
      const incomingId = ev.incomingPlayerId;
      if (!incomingId) return;
      const batter = getOrCreateBatter(acc, incomingId, nameMap);
      batter.isRetiredHurt = false;
      batter.dismissalText = null;

      if (acc.currentStrikerId === null) {
        acc.currentStrikerId = incomingId;
      } else if (acc.currentNonStrikerId === null && !acc.isLastManStanding) {
        acc.currentNonStrikerId = incomingId;
      }
      acc.needsBatterIn = false;
      return;
    }

    case "BOWLER_CHANGE": {
      const newBowlerId = ev.incomingPlayerId;
      if (!newBowlerId) return;
      getOrCreateBowler(acc, newBowlerId, nameMap);
      acc.currentBowlerId = newBowlerId;
      acc.needsBowlerChange = false;
      return;
    }

    case "RETIRED": {
      const outgoingId = ev.outgoingPlayerId!;
      const batter = getOrCreateBatter(acc, outgoingId, nameMap);
      const reason = ev.retiredReason ?? "HURT";

      if (reason === "OUT") {
        batter.isOut = true;
        batter.isRetiredOut = true;
        batter.isRetiredHurt = false;
        batter.dismissalText = "retired out";
        acc.wickets += 1;
        acc.fallOfWickets.push({
          wicketNumber: acc.wickets,
          runs: acc.runs,
          legalBalls: acc.legalBalls,
          oversFormatted: formatOvers(acc.legalBalls, rules.ballsPerOver),
          outPlayerId: outgoingId,
          wicketType: "RETIRED_OUT",
          bowlerId: null,
          fielderId: null,
        });
      } else {
        batter.isRetiredHurt = true;
        batter.dismissalText = "retired hurt";
      }

      const incomingId = ev.incomingPlayerId ?? null;
      if (incomingId) {
        const incoming = getOrCreateBatter(acc, incomingId, nameMap);
        incoming.isRetiredHurt = false;
        incoming.dismissalText = null;
      }

      if (acc.currentStrikerId === outgoingId) {
        acc.currentStrikerId = incomingId;
      } else if (acc.currentNonStrikerId === outgoingId) {
        acc.currentNonStrikerId = incomingId;
      }

      acc.needsBatterIn =
        !acc.isLastManStanding &&
        (acc.currentStrikerId === null || acc.currentNonStrikerId === null);

      checkLastManStandsAndInningsEnd(acc, rules);
      return;
    }

    case "BALL": {
      const extraType: ExtraType = ev.extraType ?? "NONE";
      const runsRan = ev.runsRan ?? 0;
      const isWicket = Boolean(ev.isWicket);
      const wicketType = isWicket ? ev.wicketType ?? null : null;
      let runsOffBat = ev.runsOffBat ?? 0;

      // Ensure completed runs on run-out/wickets are accounted for properly:
      // If delivery is off the bat (extraType === "NONE") with a run out, but runsOffBat wasn't explicitly populated,
      // fallback to the completed runsRan.
      if (
        runsOffBat === 0 &&
        runsRan > 0 &&
        extraType === "NONE" &&
        isWicket &&
        wicketType === "RUN_OUT"
      ) {
        runsOffBat = runsRan;
      }

      const extraRuns = ev.extraRuns ?? 0;
      const legal = isDeliveryLegal(extraType, rules);

      // Separate explicit boundary/overthrow intent from runsOffBat === 4/6
      const isBoundary =
        ev.isBoundary !== undefined
          ? ev.isBoundary
          : !isWicket &&
            (extraType === "NONE" || extraType === "NO_BALL") &&
            (runsOffBat === 4 || runsOffBat === 6);

      if (extraType === "PENALTY") {
        acc.runs += extraRuns;
        acc.extras.penalty += extraRuns;
        acc.extras.total += extraRuns;
        checkLastManStandsAndInningsEnd(acc, rules);
        return;
      }

      // Allow seamless initialization if first ball carries striker/nonStriker/bowler
      if (acc.currentStrikerId === null && ev.strikerId) {
        acc.currentStrikerId = ev.strikerId;
      }
      if (
        acc.currentNonStrikerId === null &&
        ev.nonStrikerId &&
        !acc.isLastManStanding
      ) {
        acc.currentNonStrikerId = ev.nonStrikerId;
      }
      if (acc.currentBowlerId === null && ev.bowlerId) {
        acc.currentBowlerId = ev.bowlerId;
        acc.needsBowlerChange = false;
      }

      const strikerId = acc.currentStrikerId!;
      const nonStrikerId = acc.currentNonStrikerId;
      const bowlerId = acc.currentBowlerId!;

      const striker = getOrCreateBatter(acc, strikerId, nameMap);
      if (nonStrikerId) {
        getOrCreateBatter(acc, nonStrikerId, nameMap);
      }
      const bowler = getOrCreateBowler(acc, bowlerId, nameMap);

      if (acc.currentOverLegalBalls === 0 && acc.currentOverEvents.length === 0) {
        acc.currentOverBowlerId = bowlerId;
        acc.currentOverSingleBowler = true;
      } else if (acc.currentOverBowlerId !== null && acc.currentOverBowlerId !== bowlerId) {
        acc.currentOverSingleBowler = false;
      }

      // Compute runs breakdown
      const totalBallRuns = runsOffBat + extraRuns;
      acc.runs += totalBallRuns;

      // Update extras breakdown & bowler runs conceded
      let bowlerRunsThisBall = runsOffBat;
      if (extraType === "WIDE") {
        acc.extras.wide += extraRuns;
        acc.extras.total += extraRuns;
        bowler.wides += 1;
        bowlerRunsThisBall += extraRuns;
      } else if (extraType === "NO_BALL") {
        const nbPenalty = Math.min(extraRuns, rules.noBallRuns);
        const additionalByes = Math.max(0, extraRuns - nbPenalty);
        acc.extras.noBall += nbPenalty;
        if (additionalByes > 0) {
          acc.extras.bye += additionalByes;
        }
        acc.extras.total += extraRuns;
        bowler.noBalls += 1;
        bowlerRunsThisBall += nbPenalty;
      } else if (extraType === "BYE") {
        acc.extras.bye += extraRuns;
        acc.extras.total += extraRuns;
      } else if (extraType === "LEG_BYE") {
        acc.extras.legBye += extraRuns;
        acc.extras.total += extraRuns;
      }

      bowler.runsConceded += bowlerRunsThisBall;
      acc.currentOverBowlerRuns += bowlerRunsThisBall;

      // Batter stats: Wides do NOT count as balls faced; No-Balls DO count as balls faced
      if (extraType !== "WIDE") {
        striker.ballsFaced += 1;
        striker.runs += runsOffBat;
        if (isBoundary) {
          if (runsOffBat === 4) striker.fours += 1;
          if (runsOffBat === 6) striker.sixes += 1;
        }
      }

      // Bowler legal delivery & dot tracking
      const recordedOverNo = acc.currentOverNumber;
      const recordedBallInOver = legal
        ? acc.currentOverLegalBalls + 1
        : acc.currentOverLegalBalls;

      if (legal) {
        acc.legalBalls += 1;
        acc.currentOverLegalBalls += 1;
        bowler.ballsBowled += 1;
        if (bowlerRunsThisBall === 0) {
          bowler.dots += 1;
        }
      }

      // Strike rotation from physical runs completed (unless Last Man Stands)
      if (!acc.isLastManStanding && acc.currentNonStrikerId !== null) {
        if (runsRan % 2 === 1) {
          const tmp = acc.currentStrikerId;
          acc.currentStrikerId = acc.currentNonStrikerId;
          acc.currentNonStrikerId = tmp;
        }
      }

      // Wicket handling
      let outPlayerId: string | null = null;

      if (isWicket && wicketType) {
        // Optional explicit crossing on run-out before dismissal
        if (
          wicketType === "RUN_OUT" &&
          ev.crossedOnWicket &&
          !acc.isLastManStanding &&
          acc.currentNonStrikerId !== null
        ) {
          const tmp = acc.currentStrikerId;
          acc.currentStrikerId = acc.currentNonStrikerId;
          acc.currentNonStrikerId = tmp;
        }

        outPlayerId = ev.outPlayerId ?? strikerId;
        const outBatter = getOrCreateBatter(acc, outPlayerId, nameMap);
        const creditedToBowler = isWicketCreditedToBowler(
          extraType,
          wicketType
        );

        outBatter.isOut = true;
        outBatter.isRetiredHurt = false;
        outBatter.wicketType = wicketType;
        outBatter.outBowlerId = creditedToBowler ? bowlerId : null;
        outBatter.outFielderId = ev.fielderId ?? null;
        outBatter.dismissalText = formatDismissalText(
          wicketType,
          creditedToBowler ? bowlerId : null,
          ev.fielderId ?? null,
          nameMap
        );

        acc.wickets += 1;
        if (creditedToBowler) {
          bowler.wickets += 1;
        }

        if (ev.fielderId) {
          const fielder = getOrCreateFielder(acc, ev.fielderId);
          if (wicketType === "CAUGHT") fielder.catches += 1;
          if (wicketType === "RUN_OUT") fielder.runOuts += 1;
          if (wicketType === "STUMPED") fielder.stumpings += 1;
        }

        acc.fallOfWickets.push({
          wicketNumber: acc.wickets,
          runs: acc.runs,
          legalBalls: acc.legalBalls,
          oversFormatted: formatOvers(acc.legalBalls, rules.ballsPerOver),
          outPlayerId,
          wicketType,
          bowlerId: creditedToBowler ? bowlerId : null,
          fielderId: ev.fielderId ?? null,
        });

        // Remove dismissed batter from their current end
        if (acc.currentStrikerId === outPlayerId) {
          acc.currentStrikerId = null;
        } else if (acc.currentNonStrikerId === outPlayerId) {
          acc.currentNonStrikerId = null;
        }
      }

      const ballSummary: BallSummary = {
        clientUuid: ev.clientUuid,
        sequenceNo: ev.sequenceNo,
        overNo: recordedOverNo,
        ballInOver: recordedBallInOver,
        strikerId,
        nonStrikerId,
        bowlerId,
        runsOffBat,
        runsRan,
        extraType,
        extraRuns,
        totalRuns: totalBallRuns,
        isLegalDelivery: legal,
        isWicket,
        wicketType,
        outPlayerId,
        isBoundary,
        label: formatBallLabel(
          runsOffBat,
          extraType,
          extraRuns,
          isWicket,
          wicketType
        ),
      };
      acc.currentOverEvents.push(ballSummary);
      acc.recentBalls.push(ballSummary);

      // Evaluate LMS / target chase / all-out / allottedBalls BEFORE over-end bowler clear
      checkLastManStandsAndInningsEnd(acc, rules);

      // Over completion handling (when ballsPerOver legal deliveries reached)
      if (acc.currentOverLegalBalls >= rules.ballsPerOver) {
        if (acc.currentOverBowlerRuns === 0 && acc.currentOverSingleBowler) {
          bowler.maidens += 1;
        }

        // Over-end strike swap (only if innings is not completed and not Last Man Stands)
        if (!acc.isCompleted && !acc.isLastManStanding) {
          const tmp = acc.currentStrikerId;
          acc.currentStrikerId = acc.currentNonStrikerId;
          acc.currentNonStrikerId = tmp;
        }

        acc.lastOverBowlerId = bowlerId;
        acc.currentOverNumber += 1;
        acc.currentOverLegalBalls = 0;
        acc.currentOverBowlerRuns = 0;
        acc.currentOverBowlerId = null;
        acc.currentOverSingleBowler = true;
        acc.currentOverEvents = [];

        if (!acc.isCompleted) {
          acc.currentBowlerId = null;
          acc.needsBowlerChange = true;
        }
      }

      if (!acc.isCompleted && !acc.isLastManStanding) {
        acc.needsBatterIn =
          acc.currentStrikerId === null || acc.currentNonStrikerId === null;
      }
      return;
    }
  }
}

function finalizeInningsState(
  acc: InternalInningsAccumulator,
  rules: TournamentRules,
  totalEventCount: number,
  activeEventCount: number,
  undoneClientUuids: string[]
): InningsState {
  const battingCard: BatterInningsStats[] = acc.batterOrder.map((playerId) => {
    const b = acc.batters.get(playerId)!;
    const isOnStrike = acc.currentStrikerId === playerId;
    const isAtCrease =
      isOnStrike || acc.currentNonStrikerId === playerId;

    return {
      playerId: b.playerId,
      playerName: b.playerName,
      battingPosition: b.battingPosition,
      runs: b.runs,
      ballsFaced: b.ballsFaced,
      fours: b.fours,
      sixes: b.sixes,
      strikeRate:
        b.ballsFaced > 0
          ? Number(((b.runs * 100) / b.ballsFaced).toFixed(2))
          : 0,
      isOut: b.isOut,
      isRetiredHurt: b.isRetiredHurt,
      isRetiredOut: b.isRetiredOut,
      wicketType: b.wicketType,
      dismissalText:
        b.dismissalText ?? (isAtCrease && !b.isOut ? "not out" : null),
      outBowlerId: b.outBowlerId,
      outFielderId: b.outFielderId,
      isAtCrease,
      isOnStrike,
    };
  });

  const bowlingCard: BowlerInningsStats[] = acc.bowlerOrder.map((playerId) => {
    const bw = acc.bowlers.get(playerId)!;
    const canBowlNextOver =
      !acc.isCompleted &&
      bw.ballsBowled < acc.maxBallsPerBowler &&
      !(
        acc.currentOverLegalBalls === 0 &&
        acc.legalBalls > 0 &&
        acc.lastOverBowlerId === playerId &&
        acc.allottedBalls > rules.ballsPerOver
      );

    return {
      playerId: bw.playerId,
      playerName: bw.playerName,
      ballsBowled: bw.ballsBowled,
      oversFormatted: formatOvers(bw.ballsBowled, rules.ballsPerOver),
      maidens: bw.maidens,
      runsConceded: bw.runsConceded,
      wickets: bw.wickets,
      economy:
        bw.ballsBowled > 0
          ? Number(
              ((bw.runsConceded * rules.ballsPerOver) / bw.ballsBowled).toFixed(
                2
              )
            )
          : 0,
      wides: bw.wides,
      noBalls: bw.noBalls,
      dots: bw.dots,
      isCurrentBowler: acc.currentBowlerId === playerId,
      canBowlNextOver,
    };
  });

  const ballsRemaining =
    acc.target !== null
      ? Math.max(0, acc.allottedBalls - acc.legalBalls)
      : null;
  const requiredRuns =
    acc.target !== null ? Math.max(0, acc.target - acc.runs) : null;
  const requiredRunRate =
    requiredRuns !== null && ballsRemaining !== null && ballsRemaining > 0
      ? Number(((requiredRuns * rules.ballsPerOver) / ballsRemaining).toFixed(2))
      : null;

  return {
    inningsNo: acc.inningsNo,
    isSuperOver: acc.isSuperOver,
    battingTeamId: acc.battingTeamId,
    bowlingTeamId: acc.bowlingTeamId,
    runs: acc.runs,
    wickets: acc.wickets,
    legalBalls: acc.legalBalls,
    allottedBalls: acc.allottedBalls,
    maxWickets: acc.maxWickets,
    oversFormatted: formatOvers(acc.legalBalls, rules.ballsPerOver),
    currentOverNo: acc.currentOverNumber,
    currentBallInOver: acc.currentOverLegalBalls,
    runRate:
      acc.legalBalls > 0
        ? Number(((acc.runs * rules.ballsPerOver) / acc.legalBalls).toFixed(2))
        : 0,
    extras: { ...acc.extras },
    currentStrikerId: acc.currentStrikerId,
    currentNonStrikerId: acc.currentNonStrikerId,
    currentBowlerId: acc.currentBowlerId,
    lastOverBowlerId: acc.lastOverBowlerId,
    needsBowlerChange: acc.needsBowlerChange,
    needsBatterIn: acc.needsBatterIn,
    isLastManStanding: acc.isLastManStanding,
    isCompleted: acc.isCompleted,
    endedReason: acc.endedReason,
    target: acc.target,
    requiredRuns,
    ballsRemaining,
    requiredRunRate,
    battingCard,
    bowlingCard,
    fieldingStats: { ...acc.fieldingStats },
    fallOfWickets: [...acc.fallOfWickets],
    currentOverEvents: [...acc.currentOverEvents],
    recentBalls: acc.recentBalls.slice(-12),
    lastEventSeq: acc.lastEventSeq,
    activeEventCount,
    totalEventCount,
    undoneClientUuids,
    validationErrors: [...acc.validationErrors],
  };
}

function reduceInningsAccumulator(
  events: readonly ScoringEvent[],
  rules: TournamentRules,
  lineup: readonly LineupPlayer[] = [],
  options: InningsOptions = {}
): InternalInningsAccumulator {
  const nameMap = buildPlayerNameMap(lineup);
  const { activeEvents, danglingUndoErrors } = resolveActiveEvents(events);

  const filteredEvents =
    options.inningsNo != null
      ? activeEvents.filter(
          (ev) =>
            ev.eventKind !== "MATCH_START" &&
            (ev.inningsNo == null || ev.inningsNo === options.inningsNo)
        )
      : activeEvents.filter((ev) => ev.eventKind !== "MATCH_START");

  const acc = createInningsAccumulator(rules, options);
  acc.validationErrors.push(...danglingUndoErrors);

  for (const ev of filteredEvents) {
    applyEventToAccumulator(acc, ev, rules, nameMap);
  }

  return acc;
}

/**
 * Pure deterministic single-innings reducer (matches docs/03-SCORING-RULES.md contract).
 * `computeInningsState(events, rules, lineup) -> InningsState`
 */
export function computeInningsState(
  events: readonly ScoringEvent[],
  rules: TournamentRules,
  lineup: readonly LineupPlayer[] = [],
  options: InningsOptions = {}
): InningsState {
  const { sortedEvents, activeEvents, undoneClientUuids, danglingUndoErrors } =
    resolveActiveEvents(events);
  const nameMap = buildPlayerNameMap(lineup);

  const filteredEvents =
    options.inningsNo != null
      ? activeEvents.filter(
          (ev) =>
            ev.eventKind !== "MATCH_START" &&
            (ev.inningsNo == null || ev.inningsNo === options.inningsNo)
        )
      : activeEvents.filter((ev) => ev.eventKind !== "MATCH_START");

  const acc = createInningsAccumulator(rules, options);
  acc.validationErrors.push(...danglingUndoErrors);

  for (const ev of filteredEvents) {
    applyEventToAccumulator(acc, ev, rules, nameMap);
  }

  return finalizeInningsState(
    acc,
    rules,
    sortedEvents.length,
    filteredEvents.length,
    undoneClientUuids
  );
}

// ============================================================================
// Pure Multi-Innings Match Reducer (Regular 2 Innings + Tie + Super Over)
// ============================================================================

function computePairResult(
  firstInnings: InningsState,
  secondInnings: InningsState,
  isSuperOver: boolean
): MatchResultSummary | null {
  if (!firstInnings.isCompleted || !secondInnings.isCompleted) {
    return null;
  }

  if (secondInnings.runs > firstInnings.runs) {
    return {
      isCompleted: true,
      winnerTeamId: secondInnings.battingTeamId || null,
      resultType: isSuperOver ? "SUPER_OVER" : "BY_WICKETS",
      marginRuns: null,
      marginWickets: Math.max(
        0,
        secondInnings.maxWickets - secondInnings.wickets
      ),
      marginBallsRemaining: Math.max(
        0,
        secondInnings.allottedBalls - secondInnings.legalBalls
      ),
      tieBreakerType: isSuperOver ? "SUPER_OVER" : null,
    };
  }

  if (secondInnings.runs < firstInnings.runs) {
    return {
      isCompleted: true,
      winnerTeamId: firstInnings.battingTeamId || null,
      resultType: isSuperOver ? "SUPER_OVER" : "BY_RUNS",
      marginRuns: firstInnings.runs - secondInnings.runs,
      marginWickets: null,
      marginBallsRemaining: null,
      tieBreakerType: isSuperOver ? "SUPER_OVER" : null,
    };
  }

  return {
    isCompleted: false,
    winnerTeamId: null,
    resultType: "TIE",
    marginRuns: 0,
    marginWickets: null,
    marginBallsRemaining: null,
    tieBreakerType: null,
  };
}

/**
 * Pure deterministic full-match reducer supporting:
 * - MATCH_START & toss-based team assignment
 * - 1st & 2nd innings with automatic target calculation & mid-over chase win
 * - Tie detection & Super Over (innings 3 & 4, and any subsequent tied Super Overs)
 * - Append-only UNDO across innings/over/wicket/bowler boundaries
 */
export function computeMatchState(
  events: readonly ScoringEvent[],
  rules: TournamentRules,
  lineup: readonly LineupPlayer[] = [],
  context: MatchContext = {}
): MatchState {
  const { sortedEvents, activeEvents, undoneClientUuids, danglingUndoErrors } =
    resolveActiveEvents(events);
  const nameMap = buildPlayerNameMap(lineup);

  let teamAId: string | null = context.teamAId ?? null;
  let teamBId: string | null = context.teamBId ?? null;
  let tossWonByTeamId: string | null = context.tossWonByTeamId ?? null;
  let tossDecision: TossDecision | null = context.tossDecision ?? null;
  let defaultAllottedBalls: number | null =
    context.allottedBallsPerInnings ?? null;
  let hasStarted = false;

  const accumulators = new Map<number, InternalInningsAccumulator>();
  const eventCountsByInnings = new Map<number, number>();
  let currentInningsNo = 1;

  const inferTeamsForInnings = (
    inningsNo: number,
    explicitBatting?: string | null,
    explicitBowling?: string | null
  ): { battingTeamId: string; bowlingTeamId: string } => {
    if (explicitBatting && explicitBowling) {
      return { battingTeamId: explicitBatting, bowlingTeamId: explicitBowling };
    }
    if (teamAId && teamBId && tossWonByTeamId && tossDecision) {
      const firstBatting =
        tossDecision === "BAT"
          ? tossWonByTeamId
          : tossWonByTeamId === teamAId
            ? teamBId
            : teamAId;
      const firstBowling = firstBatting === teamAId ? teamBId : teamAId;
      // Innings 1 & 4 vs Innings 2 & 3 (in Super Over, 2nd innings batting team bats 1st in SO)
      if (inningsNo === 1) {
        return {
          battingTeamId: explicitBatting ?? firstBatting,
          bowlingTeamId: explicitBowling ?? firstBowling,
        };
      }
      if (inningsNo === 2) {
        return {
          battingTeamId: explicitBatting ?? firstBowling,
          bowlingTeamId: explicitBowling ?? firstBatting,
        };
      }
      if (inningsNo === 3) {
        // ICC rule: team that batted second in the main match bats first in Super Over
        return {
          battingTeamId: explicitBatting ?? firstBowling,
          bowlingTeamId: explicitBowling ?? firstBatting,
        };
      }
      if (inningsNo === 4) {
        return {
          battingTeamId: explicitBatting ?? firstBatting,
          bowlingTeamId: explicitBowling ?? firstBowling,
        };
      }
    }
    return {
      battingTeamId: explicitBatting ?? "",
      bowlingTeamId: explicitBowling ?? "",
    };
  };

  const getOrInitInnings = (
    inningsNo: number,
    ev?: ScoringEvent
  ): InternalInningsAccumulator => {
    let acc = accumulators.get(inningsNo);
    if (!acc) {
      const isSuperOver =
        ev?.isSuperOver ?? (inningsNo >= 3 ? true : false);
      const prevInnings =
        inningsNo % 2 === 0 ? accumulators.get(inningsNo - 1) : undefined;
      const target =
        prevInnings && prevInnings.isCompleted ? prevInnings.runs + 1 : null;
      const teams = inferTeamsForInnings(
        inningsNo,
        ev?.battingTeamId,
        ev?.bowlingTeamId
      );
      acc = createInningsAccumulator(rules, {
        inningsNo,
        isSuperOver,
        battingTeamId: teams.battingTeamId,
        bowlingTeamId: teams.bowlingTeamId,
        allottedBalls:
          ev?.allottedBalls ??
          (isSuperOver ? rules.ballsPerOver : defaultAllottedBalls),
        target,
      });
      accumulators.set(inningsNo, acc);
    } else if (inningsNo % 2 === 0 && acc.target === null) {
      const prevInnings = accumulators.get(inningsNo - 1);
      if (prevInnings && prevInnings.isCompleted) {
        acc.target = prevInnings.runs + 1;
      }
    }
    return acc;
  };

  for (const ev of activeEvents) {
    if (ev.eventKind === "MATCH_START") {
      hasStarted = true;
      if (ev.teamAId) teamAId = ev.teamAId;
      if (ev.teamBId) teamBId = ev.teamBId;
      if (ev.tossWonByTeamId) tossWonByTeamId = ev.tossWonByTeamId;
      if (ev.tossDecision) tossDecision = ev.tossDecision;
      if (ev.allottedBalls != null && ev.allottedBalls > 0) {
        defaultAllottedBalls = ev.allottedBalls;
      }
      continue;
    }

    hasStarted = true;
    const targetInningsNo = ev.inningsNo ?? currentInningsNo;
    currentInningsNo = targetInningsNo;

    const acc = getOrInitInnings(targetInningsNo, ev);
    eventCountsByInnings.set(
      targetInningsNo,
      (eventCountsByInnings.get(targetInningsNo) ?? 0) + 1
    );

    applyEventToAccumulator(acc, ev, rules, nameMap);
  }

  // Finalize all innings states in order
  const inningsNumbers = Array.from(accumulators.keys()).sort((a, b) => a - b);
  const inningsMap: Record<number, InningsState> = {};
  const inningsList: InningsState[] = [];
  const allValidationErrors: ReducerValidationError[] = [...danglingUndoErrors];

  const eventInningsMap = new Map<string, number>();
  let scanInningsNo = 1;
  for (const ev of sortedEvents) {
    if (ev.eventKind === "MATCH_START") continue;
    if (ev.eventKind === "UNDO" && ev.targetClientUuid) {
      const targetInn = eventInningsMap.get(ev.targetClientUuid);
      eventInningsMap.set(
        ev.clientUuid,
        ev.inningsNo ?? targetInn ?? scanInningsNo
      );
      continue;
    }
    if (ev.inningsNo != null) {
      scanInningsNo = ev.inningsNo;
    }
    eventInningsMap.set(ev.clientUuid, scanInningsNo);
  }

  for (const num of inningsNumbers) {
    const acc = accumulators.get(num)!;
    const totalForInnings = sortedEvents.filter(
      (e) => e.eventKind !== "MATCH_START" && eventInningsMap.get(e.clientUuid) === num
    ).length;
    const finalized = finalizeInningsState(
      acc,
      rules,
      totalForInnings,
      eventCountsByInnings.get(num) ?? 0,
      undoneClientUuids
    );
    inningsMap[num] = finalized;
    inningsList.push(finalized);
    allValidationErrors.push(...finalized.validationErrors);
  }

  // Compute overall match result & lifecycle status
  let result: MatchResultSummary = {
    isCompleted: false,
    winnerTeamId: null,
    resultType: null,
    marginRuns: null,
    marginWickets: null,
    marginBallsRemaining: null,
    tieBreakerType: null,
  };

  let status: MatchLifecycleStatus = hasStarted ? "IN_PROGRESS" : "NOT_STARTED";

  // Check Super Over pair (3 & 4, or higher even/odd pairs) first, then regular pair (1 & 2)
  const highestPairEnd =
    inningsNumbers.length > 0
      ? Math.max(...inningsNumbers.filter((n) => n % 2 === 0), 0)
      : 0;

  if (highestPairEnd >= 2) {
    const first = inningsMap[highestPairEnd - 1];
    const second = inningsMap[highestPairEnd];
    if (first && second) {
      const pairResult = computePairResult(
        first,
        second,
        highestPairEnd >= 4 || second.isSuperOver
      );
      if (pairResult) {
        result = pairResult;
        if (pairResult.isCompleted) {
          status = "COMPLETED";
        } else if (pairResult.resultType === "TIE") {
          status = "SUPER_OVER_BREAK";
        }
      }
    }
  }

  if (status === "IN_PROGRESS") {
    const cur = inningsMap[currentInningsNo];
    if (cur?.isCompleted) {
      if (currentInningsNo === 1) {
        status = "INNINGS_BREAK";
      } else if (currentInningsNo % 2 === 1) {
        status = "INNINGS_BREAK";
      }
    }
  }

  const currentInnings = inningsMap[currentInningsNo] ?? null;
  let chase: ChaseState | null = null;
  if (
    currentInnings &&
    currentInnings.target !== null &&
    currentInnings.requiredRuns !== null &&
    currentInnings.ballsRemaining !== null
  ) {
    chase = {
      target: currentInnings.target,
      runsNeeded: currentInnings.requiredRuns,
      ballsRemaining: currentInnings.ballsRemaining,
      requiredRunRate: currentInnings.requiredRunRate,
    };
  }

  return {
    status,
    teamAId,
    teamBId,
    tossWonByTeamId,
    tossDecision,
    currentInningsNo,
    innings: inningsMap,
    inningsList,
    currentInnings,
    chase,
    result,
    totalEventCount: sortedEvents.length,
    activeEventCount: activeEvents.length,
    undoneClientUuids,
    validationErrors: allValidationErrors,
  };
}

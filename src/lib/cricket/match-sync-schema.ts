import { z } from "zod";

export const ScoringEventKindSchema = z.enum([
  "MATCH_START",
  "INNINGS_START",
  "BALL",
  "BATTER_IN",
  "BOWLER_CHANGE",
  "RETIRED",
  "INNINGS_END",
  "UNDO",
]);

export const RetiredReasonSchema = z.enum(["HURT", "OUT"]);

export const ExtraTypeSchema = z.enum([
  "NONE",
  "WIDE",
  "NO_BALL",
  "BYE",
  "LEG_BYE",
  "PENALTY",
]);

export const WicketTypeSchema = z.enum([
  "BOWLED",
  "CAUGHT",
  "RUN_OUT",
  "STUMPED",
  "LBW",
  "HIT_WICKET",
  "OTHER",
]);

export const TossDecisionSchema = z.enum(["BAT", "BOWL"]);

export const ScoringEventSchema = z.object({
  clientUuid: z.string().min(1).max(128),
  eventKind: ScoringEventKindSchema,
  sequenceNo: z.number().int().min(1),
  scorerEpoch: z.number().int().min(1).optional(),

  inningsNo: z.number().int().min(1).max(20).nullish(),
  isSuperOver: z.boolean().nullish(),

  teamAId: z.string().min(1).nullish(),
  teamBId: z.string().min(1).nullish(),
  tossWonByTeamId: z.string().min(1).nullish(),
  tossDecision: TossDecisionSchema.nullish(),
  battingTeamId: z.string().min(1).nullish(),
  bowlingTeamId: z.string().min(1).nullish(),
  allottedBalls: z.number().int().min(1).max(600).nullish(),

  targetClientUuid: z.string().min(1).max(128).nullish(),

  incomingPlayerId: z.string().min(1).nullish(),
  outgoingPlayerId: z.string().min(1).nullish(),
  retiredReason: RetiredReasonSchema.nullish(),

  overNo: z.number().int().min(0).nullish(),
  ballInOver: z.number().int().min(0).nullish(),
  strikerId: z.string().min(1).nullish(),
  nonStrikerId: z.string().min(1).nullish(),
  bowlerId: z.string().min(1).nullish(),

  runsOffBat: z.number().int().min(0).max(20).optional(),
  runsRan: z.number().int().min(0).max(20).optional(),
  extraType: ExtraTypeSchema.optional(),
  extraRuns: z.number().int().min(0).max(20).optional(),
  isLegalDelivery: z.boolean().optional(),

  isWicket: z.boolean().optional(),
  wicketType: WicketTypeSchema.nullish(),
  outPlayerId: z.string().min(1).nullish(),
  fielderId: z.string().min(1).nullish(),
  crossedOnWicket: z.boolean().optional(),
  isBoundary: z.boolean().optional(),
});

export const BatchLineupItemSchema = z.object({
  playerId: z.string().min(1),
  teamId: z.string().min(1),
  playerName: z.string().min(1).max(100).optional(),
  battingOrder: z.number().int().min(1).max(30).nullish(),
  isPlayingXI: z.boolean().optional(),
  isSubstitute: z.boolean().optional(),
});

export const BatchSyncRequestSchema = z.object({
  scorerEpoch: z.number().int().min(1),
  events: z.array(ScoringEventSchema).max(500),
  lineup: z.array(BatchLineupItemSchema).max(50).optional(),
});

export type BatchSyncRequestInput = z.infer<typeof BatchSyncRequestSchema>;

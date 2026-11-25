import { z } from "zod";
import { PlayingRole } from "@prisma/client";
import { fromBengaliDigits } from "@/lib/format/bangla";

export const MatchResultTypeEnum = z.enum([
  "BY_RUNS",
  "BY_WICKETS",
  "TIE",
  "SUPER_OVER",
  "WALKOVER",
  "ABANDONED",
]);

export type MatchResultTypeValue = z.infer<typeof MatchResultTypeEnum>;

function normalizeIntInput(val: unknown): unknown {
  if (typeof val === "string") {
    const ascii = fromBengaliDigits(val).trim();
    if (ascii === "") return undefined;
    if (/^-?\d+$/.test(ascii)) {
      return Number(ascii);
    }
  }
  return val;
}

function normalizeOversInput(val: unknown): unknown {
  if (typeof val === "string") {
    return fromBengaliDigits(val).trim();
  }
  return val;
}

const banglaInt = <T extends z.ZodTypeAny>(schema: T): T =>
  z.preprocess(normalizeIntInput, schema) as unknown as T;

const banglaOptionalNullableInt = <T extends z.ZodTypeAny>(schema: T): T =>
  z.preprocess((val) => {
    if (val === "" || val === null || val === undefined) return val === null ? null : undefined;
    return normalizeIntInput(val);
  }, schema) as unknown as T;

const banglaOvers = <T extends z.ZodTypeAny>(schema: T): T =>
  z.preprocess(normalizeOversInput, schema) as unknown as T;

export interface OversValidationResult {
  valid: boolean;
  balls: number;
  error?: string;
}

/**
 * Normalizes Bangla digits (০-৯), validates cricket overs format (e.g., "7.4" or 7.4),
 * and checks that additional balls are strictly < ballsPerOver (e.g. rejects ".6" in 6-ball overs).
 */
export function parseAndValidateOvers(
  overs: number | string | undefined | null,
  ballsPerOver: number = 6
): OversValidationResult {
  if (overs === undefined || overs === null) {
    return { valid: true, balls: 0 };
  }

  const normalized = fromBengaliDigits(String(overs)).trim();
  if (!normalized) {
    return { valid: true, balls: 0 };
  }

  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    return {
      valid: false,
      balls: 0,
      error: "সঠিক ওভার ফরম্যাট দিন (যেমন: ৭.৪)",
    };
  }

  const parts = normalized.split(".");
  const completeOvers = parseInt(parts[0], 10);
  let additionalBalls = 0;

  if (parts.length === 2) {
    const ballStr = parts[1];
    // For standard ballsPerOver <= 9, more than 1 decimal digit (like 7.45) is invalid
    if (ballsPerOver <= 9 && ballStr.length > 1) {
      return {
        valid: false,
        balls: 0,
        error: `ওভারের বল সংখ্যা ০ থেকে ${ballsPerOver - 1}-এর মধ্যে হতে হবে`,
      };
    }
    additionalBalls = parseInt(ballStr, 10);
    if (additionalBalls >= ballsPerOver) {
      return {
        valid: false,
        balls: 0,
        error: `এক ওভারে সর্বোচ্চ ${ballsPerOver} বল হতে পারে (.${additionalBalls} বৈধ নয়)`,
      };
    }
  }

  return {
    valid: true,
    balls: completeOvers * ballsPerOver + additionalBalls,
  };
}

/**
 * Converts cricket overs format (e.g., 7.4 or "৭.৪") to total legal deliveries.
 * "7.4" means 7 completed overs and 4 balls.
 */
export function oversToBalls(overs: number | string | undefined | null, ballsPerOver: number = 6): number {
  if (overs === undefined || overs === null) return 0;
  if (typeof overs === "string") {
    const trimmed = fromBengaliDigits(overs).trim();
    if (!trimmed) return 0;
    const parts = trimmed.split(".");
    const completeOvers = parseInt(parts[0], 10) || 0;
    const additionalBalls = parts.length > 1 ? parseInt(parts[1], 10) || 0 : 0;
    return completeOvers * ballsPerOver + additionalBalls;
  }
  const completeOvers = Math.floor(overs);
  const fraction = Math.round((overs - completeOvers) * 10);
  return completeOvers * ballsPerOver + fraction;
}

/**
 * Converts total balls to standard cricket overs format string (e.g. 46 balls -> "7.4").
 */
export function ballsToOvers(balls: number | undefined | null, ballsPerOver: number = 6): string {
  if (!balls || balls <= 0) return "0.0";
  const completeOvers = Math.floor(balls / ballsPerOver);
  const remainingBalls = balls % ballsPerOver;
  return `${completeOvers}.${remainingBalls}`;
}

export const InningsScoreSchema = z.object({
  battingTeamId: z.string().min(1, "Batting team is required"),
  bowlingTeamId: z.string().min(1, "Bowling team is required"),
  runs: banglaInt(z.number().int().min(0, "Runs must be non-negative").default(0)),
  wickets: banglaInt(z.number().int().min(0, "Wickets must be non-negative").default(0)),
  overs: banglaOvers(z.union([z.number().min(0), z.string()]).default(0)),
  legalBalls: banglaOptionalNullableInt(z.number().int().min(0).optional()),
  allottedOvers: banglaOvers(z.union([z.number().min(0), z.string()]).optional()),
  allottedBalls: banglaOptionalNullableInt(z.number().int().min(0).optional().nullable()),
  extrasJson: z.any().optional().nullable(),
});

export type InningsScoreInput = z.input<typeof InningsScoreSchema>;
export type InningsScoreOutput = z.output<typeof InningsScoreSchema>;

export const PlayerStatInputSchema = z.object({
  playerId: z.string().min(1, "Player ID is required"),
  playerName: z.string().optional(),
  teamId: z.string().min(1, "Team ID is required"),
  // Batting
  runs: banglaInt(z.number().int().min(0).default(0)),
  ballsFaced: banglaInt(z.number().int().min(0).default(0)),
  fours: banglaInt(z.number().int().min(0).default(0)),
  sixes: banglaInt(z.number().int().min(0).default(0)),
  isOut: z.boolean().default(false),
  dismissalText: z.string().nullable().optional(),
  // Bowling
  ballsBowled: banglaInt(z.number().int().min(0).default(0)),
  oversBowled: banglaOvers(z.union([z.number().min(0), z.string()]).optional()),
  runsConceded: banglaInt(z.number().int().min(0).default(0)),
  wickets: banglaInt(z.number().int().min(0).default(0)),
  maidens: banglaInt(z.number().int().min(0).default(0)),
  // Fielding
  catches: banglaInt(z.number().int().min(0).default(0)),
  runOuts: banglaInt(z.number().int().min(0).default(0)),
  stumpings: banglaInt(z.number().int().min(0).default(0)),
});

export type PlayerStatInput = z.input<typeof PlayerStatInputSchema>;
export type PlayerStatOutput = z.output<typeof PlayerStatInputSchema>;

export const InlinePlayerAddSchema = z.object({
  name: z.string().trim().min(2, "Player name must be at least 2 characters"),
  playingRole: z.nativeEnum(PlayingRole).default(PlayingRole.ALL_ROUNDER),
  area: z.string().trim().optional().nullable(),
  isMinor: z.boolean().default(false),
  jerseyNo: banglaOptionalNullableInt(z.number().int().positive().optional().nullable()),
  isCaptain: z.boolean().default(false),
  khelaghorId: z.string().trim().optional().nullable(),
});

export type InlinePlayerAddInput = z.input<typeof InlinePlayerAddSchema>;
export type InlinePlayerAddOutput = z.output<typeof InlinePlayerAddSchema>;

export const SaveQuickResultSchema = z.object({
  firstBattingTeamId: z.string().min(1, "First batting team ID is required"),
  innings1: InningsScoreSchema,
  innings2: InningsScoreSchema,
  winnerTeamId: z.string().nullable().optional(),
  resultType: MatchResultTypeEnum,
  marginRuns: banglaOptionalNullableInt(z.number().int().min(0).optional().nullable()),
  marginWickets: banglaOptionalNullableInt(z.number().int().min(0).optional().nullable()),
  marginBallsRemaining: banglaOptionalNullableInt(z.number().int().min(0).optional().nullable()),
  tieBreakerType: z.string().optional().nullable(),
  momPlayerId: z.string().optional().nullable(),
  playerStats: z.array(PlayerStatInputSchema).default([]),
  expectedOgVersion: banglaOptionalNullableInt(z.number().int().min(1).optional().nullable()),
  confirmOverwriteLive: z.boolean().optional().default(false),
  inlinePlayers: z
    .array(
      InlinePlayerAddSchema.extend({
        teamId: z.string().min(1, "Team ID is required"),
      })
    )
    .optional(),
});

export type SaveQuickResultInput = z.input<typeof SaveQuickResultSchema>;
export type SaveQuickResultOutput = z.output<typeof SaveQuickResultSchema>;

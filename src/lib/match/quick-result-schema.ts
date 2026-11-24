import { z } from "zod";
import { PlayingRole } from "@prisma/client";

export const MatchResultTypeEnum = z.enum([
  "BY_RUNS",
  "BY_WICKETS",
  "TIE",
  "SUPER_OVER",
  "WALKOVER",
  "ABANDONED",
]);

export type MatchResultTypeValue = z.infer<typeof MatchResultTypeEnum>;

/**
 * Converts cricket overs format (e.g., 7.4) to total legal deliveries.
 * "7.4" means 7 completed overs and 4 balls.
 */
export function oversToBalls(overs: number | string | undefined | null, ballsPerOver: number = 6): number {
  if (overs === undefined || overs === null) return 0;
  if (typeof overs === "string") {
    const trimmed = overs.trim();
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
  runs: z.number().int().min(0, "Runs must be non-negative").default(0),
  wickets: z.number().int().min(0, "Wickets must be non-negative").default(0),
  overs: z.union([z.number().min(0), z.string()]).default(0),
  legalBalls: z.number().int().min(0).optional(),
  allottedOvers: z.union([z.number().min(0), z.string()]).optional(),
  allottedBalls: z.number().int().min(0).optional().nullable(),
  extrasJson: z.any().optional().nullable(),
});

export type InningsScoreInput = z.input<typeof InningsScoreSchema>;
export type InningsScoreOutput = z.output<typeof InningsScoreSchema>;

export const PlayerStatInputSchema = z.object({
  playerId: z.string().min(1, "Player ID is required"),
  playerName: z.string().optional(),
  teamId: z.string().min(1, "Team ID is required"),
  // Batting
  runs: z.number().int().min(0).default(0),
  ballsFaced: z.number().int().min(0).default(0),
  fours: z.number().int().min(0).default(0),
  sixes: z.number().int().min(0).default(0),
  isOut: z.boolean().default(false),
  dismissalText: z.string().nullable().optional(),
  // Bowling
  ballsBowled: z.number().int().min(0).default(0),
  oversBowled: z.union([z.number().min(0), z.string()]).optional(),
  runsConceded: z.number().int().min(0).default(0),
  wickets: z.number().int().min(0).default(0),
  maidens: z.number().int().min(0).default(0),
  // Fielding
  catches: z.number().int().min(0).default(0),
  runOuts: z.number().int().min(0).default(0),
  stumpings: z.number().int().min(0).default(0),
});

export type PlayerStatInput = z.input<typeof PlayerStatInputSchema>;
export type PlayerStatOutput = z.output<typeof PlayerStatInputSchema>;

export const InlinePlayerAddSchema = z.object({
  name: z.string().trim().min(2, "Player name must be at least 2 characters"),
  playingRole: z.nativeEnum(PlayingRole).default(PlayingRole.ALL_ROUNDER),
  area: z.string().trim().optional().nullable(),
  isMinor: z.boolean().default(false),
  jerseyNo: z.number().int().positive().optional().nullable(),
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
  marginRuns: z.number().int().min(0).optional().nullable(),
  marginWickets: z.number().int().min(0).optional().nullable(),
  marginBallsRemaining: z.number().int().min(0).optional().nullable(),
  tieBreakerType: z.string().optional().nullable(),
  momPlayerId: z.string().optional().nullable(),
  playerStats: z.array(PlayerStatInputSchema).default([]),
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

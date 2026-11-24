import { z } from "zod";

export const CURRENT_RULES_SCHEMA_VERSION = 1;

export const TiebreakCriterionEnum = z.enum([
  "POINTS",
  "NRR",
  "HEAD_TO_HEAD",
  "WINS",
  "LOTTERY",
]);

export type TiebreakCriterion = z.infer<typeof TiebreakCriterionEnum>;

// Pure ZodObject — safe for .pick() / .partial() / .extend() in multi-step UI forms
// Defaults reflect Phase 0 ground validation interviews: 9 players, 8 overs
export const TournamentRulesBaseSchema = z.object({
  schemaVersion: z.number().int().min(1).default(CURRENT_RULES_SCHEMA_VERSION),
  playersPerTeam: z.number().int().min(3).max(15).default(9),
  oversPerInnings: z.number().int().min(1).max(50).default(8),
  ballsPerOver: z.number().int().min(4).max(8).default(6),
  lastManStands: z.boolean().default(true),
  wideRuns: z.number().int().min(0).max(2).default(1),
  wideRebowl: z.boolean().default(true),
  noBallRuns: z.number().int().min(0).max(2).default(1),
  noBallRebowl: z.boolean().default(true),
  maxOversPerBowler: z.number().int().min(1).max(15).default(2),
  // League/Group rules kept in schema for Post-Day-1 Task P.4
  pointsWin: z.number().int().default(2),
  pointsTie: z.number().int().default(1),
  pointsAbandoned: z.number().int().default(1),
  pointsLoss: z.number().int().default(0),
  tiebreakOrder: z
    .array(TiebreakCriterionEnum)
    .default(["POINTS", "NRR", "HEAD_TO_HEAD", "LOTTERY"]),
});

// Full refined schema — use on final form submit & server persistence
export const TournamentRulesSchema = TournamentRulesBaseSchema.superRefine(
  (rules, ctx) => {
    if (rules.oversPerInnings > rules.maxOversPerBowler * rules.playersPerTeam) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maxOversPerBowler"],
        message: "oversPerInnings cannot exceed maxOversPerBowler * playersPerTeam",
      });
    }
    if (rules.maxOversPerBowler > rules.oversPerInnings) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["maxOversPerBowler"],
        message: "maxOversPerBowler cannot exceed oversPerInnings",
      });
    }
  }
);

export type TournamentRulesBase = z.infer<typeof TournamentRulesBaseSchema>;
export type TournamentRules = z.infer<typeof TournamentRulesSchema>;

export function migrateTournamentRules(raw: unknown): TournamentRules {
  return TournamentRulesSchema.parse(raw);
}

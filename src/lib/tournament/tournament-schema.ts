import { z } from "zod";
import {
  TournamentRulesBaseSchema,
  TournamentRulesSchema,
} from "@/lib/cricket/rules-schema";

export const PITCH_PRESETS = {
  SHORT_PITCH: {
    pitchType: "SHORT_PITCH" as const,
    name: "শর্ট-পিচ (ডিফল্ট)",
    description: "৯ জন খেলোয়াড় • ৮ ওভার • সর্বোচ্চ ২ ওভার বোলিং কোটা",
    rules: {
      schemaVersion: 1,
      playersPerTeam: 9,
      oversPerInnings: 8,
      ballsPerOver: 6,
      maxOversPerBowler: 2,
      lastManStands: true,
      wideRuns: 1,
      wideRebowl: true,
      noBallRuns: 1,
      noBallRebowl: true,
      pointsWin: 2,
      pointsTie: 1,
      pointsAbandoned: 1,
      pointsLoss: 0,
      tiebreakOrder: ["POINTS", "NRR", "HEAD_TO_HEAD", "LOTTERY"] as const,
    },
  },
  FULL_PITCH: {
    pitchType: "FULL_PITCH" as const,
    name: "ফুল-পিচ",
    description: "১১ জন খেলোয়াড় • ১২ ওভার • সর্বোচ্চ ৩ ওভার বোলিং কোটা",
    rules: {
      schemaVersion: 1,
      playersPerTeam: 11,
      oversPerInnings: 12,
      ballsPerOver: 6,
      maxOversPerBowler: 3,
      lastManStands: false,
      wideRuns: 1,
      wideRebowl: true,
      noBallRuns: 1,
      noBallRebowl: true,
      pointsWin: 2,
      pointsTie: 1,
      pointsAbandoned: 1,
      pointsLoss: 0,
      tiebreakOrder: ["POINTS", "NRR", "HEAD_TO_HEAD", "LOTTERY"] as const,
    },
  },
  CUSTOM: {
    pitchType: "CUSTOM" as const,
    name: "কাস্টম প্রিসেট",
    description: "নিজের ইচ্ছেমতো ওভার ও ফিল্ডার সংখ্যা নির্ধারণ করুন",
    rules: {
      schemaVersion: 1,
      playersPerTeam: 9,
      oversPerInnings: 8,
      ballsPerOver: 6,
      maxOversPerBowler: 2,
      lastManStands: true,
      wideRuns: 1,
      wideRebowl: true,
      noBallRuns: 1,
      noBallRebowl: true,
      pointsWin: 2,
      pointsTie: 1,
      pointsAbandoned: 1,
      pointsLoss: 0,
      tiebreakOrder: ["POINTS", "NRR", "HEAD_TO_HEAD", "LOTTERY"] as const,
    },
  },
} as const;

/**
 * Step 1 Schema: Basic Tournament Info & Format (Locked to KNOCKOUT on Day-1)
 */
export const TournamentStep1Schema = z.object({
  name: z.string().trim().min(3, "টুর্নামেন্টের নাম কমপক্ষে ৩ অক্ষরের হতে হবে"),
  venue: z.string().trim().optional(),
  district: z.string().trim().optional(),
  upazila: z.string().trim().optional(),
  startDate: z.string().optional(),
  pitchType: z.enum(["SHORT_PITCH", "FULL_PITCH", "CUSTOM"]).default("SHORT_PITCH"),
  format: z.enum(["KNOCKOUT", "GROUP_KNOCKOUT", "SINGLE_LEAGUE"]).default("KNOCKOUT"),
});

export type TournamentStep1Data = z.infer<typeof TournamentStep1Schema>;

/**
 * Step 2 Schema: Pitch Presets & Rules.
 * CRITICAL ARCHITECTURAL CONTRACT:
 * Uses TournamentRulesBaseSchema.pick(...) to guarantee pure ZodObject step-wise validation
 * WITHOUT encountering ZodEffects errors.
 */
export const TournamentStep2Schema = TournamentRulesBaseSchema.pick({
  playersPerTeam: true,
  oversPerInnings: true,
  ballsPerOver: true,
  maxOversPerBowler: true,
  lastManStands: true,
  wideRuns: true,
  wideRebowl: true,
  noBallRuns: true,
  noBallRebowl: true,
});

export type TournamentStep2Data = z.infer<typeof TournamentStep2Schema>;

/**
 * Step 3 Schema: Tournament Publication Status & Registration Settings
 */
export const TournamentStep3Schema = z.object({
  status: z.enum(["DRAFT", "ONGOING"]).default("ONGOING"),
  publicRegistrationOpen: z.boolean().default(false),
  customSlug: z.string().trim().optional(),
});

export type TournamentStep3Data = z.infer<typeof TournamentStep3Schema>;

/**
 * Server-Side Final Submission Schema.
 * Uses refined `TournamentRulesSchema` with `.superRefine()` bowler-quota validation.
 */
export const CreateTournamentSubmitSchema = z.object({
  name: z.string().trim().min(3, "টুর্নামেন্টের নাম কমপক্ষে ৩ অক্ষরের হতে হবে"),
  venue: z.string().trim().optional().nullable(),
  district: z.string().trim().optional().nullable(),
  upazila: z.string().trim().optional().nullable(),
  startDate: z.string().optional().nullable(),
  pitchType: z.enum(["SHORT_PITCH", "FULL_PITCH", "CUSTOM"]).default("SHORT_PITCH"),
  format: z.enum(["KNOCKOUT", "GROUP_KNOCKOUT", "SINGLE_LEAGUE"]).default("KNOCKOUT"),
  rules: TournamentRulesSchema,
  status: z.enum(["DRAFT", "ONGOING"]).default("ONGOING"),
  publicRegistrationOpen: z.boolean().default(false),
  customSlug: z.string().trim().optional().nullable(),
});

export type CreateTournamentSubmitData = z.infer<typeof CreateTournamentSubmitSchema>;

/**
 * Schema for PATCH /api/tournaments/[id] (OWNER-only tournament settings & publish updates).
 */
export const UpdateTournamentSchema = z.object({
  name: z.string().trim().min(3, "টুর্নামেন্টের নাম কমপক্ষে ৩ অক্ষরের হতে হবে").optional(),
  venue: z.string().trim().nullable().optional(),
  district: z.string().trim().nullable().optional(),
  upazila: z.string().trim().nullable().optional(),
  startDate: z.string().nullable().optional(),
  status: z
    .enum(["DRAFT", "REGISTRATION_OPEN", "ONGOING", "COMPLETED", "ARCHIVED"])
    .optional(),
  publicRegistrationOpen: z.boolean().optional(),
  rules: TournamentRulesSchema.optional(),
});

export type UpdateTournamentData = z.infer<typeof UpdateTournamentSchema>;

import { z } from "zod";

export const BulkAddTeamsSchema = z.object({
  tournamentId: z.string().min(1, "টুর্নামেন্ট আইডি আবশ্যক"),
  teamNamesText: z.string().min(1, "কমপক্ষে একটি দলের নাম লিখুন"),
});

export const PlayingRoleSchema = z.enum([
  "BATTER",
  "BOWLER",
  "ALL_ROUNDER",
  "WICKET_KEEPER",
]);

export const CaptainPlayerItemSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "খেলোয়াড়ের নাম কমপক্ষে ২ অক্ষরের হতে হবে").max(60),
  khelaghorId: z.string().trim().optional().nullable(),
  jerseyNo: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : Number(val)),
    z.number().int().min(0).max(999).optional()
  ),
  playingRole: PlayingRoleSchema.default("ALL_ROUNDER"),
  isCaptain: z.boolean().default(false),
  isMinor: z.boolean().default(false),
  area: z.string().trim().max(60).optional().nullable(),
});

export const CaptainSquadSubmitSchema = z.object({
  players: z
    .array(CaptainPlayerItemSchema)
    .min(1, "কমপক্ষে ১ জন খেলোয়াড়ের নাম দিন")
    .max(20, "সর্বোচ্চ ২০ জন খেলোয়াড় যোগ করা যাবে"),
});

export const PublicTeamRegisterSchema = z.object({
  teamName: z.string().trim().min(2, "দলের নাম কমপক্ষে ২ অক্ষরের হতে হবে").max(60),
  captainName: z.string().trim().min(2, "অধিনায়কের নাম আবশ্যক").max(60),
  captainPhone: z
    .string()
    .trim()
    .regex(/^(\+?880|0)?1[3-9]\d{8}$/, "সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017xxxxxxxx)"),
  players: z
    .array(
      z.object({
        name: z.string().trim().min(2, "খেলোয়াড়ের নাম আবশ্যক").max(60),
        area: z.string().trim().max(60).optional().nullable(),
        playingRole: PlayingRoleSchema.default("ALL_ROUNDER"),
      })
    )
    .min(1, "কমপক্ষে ১ জন খেলোয়াড় যোগ করুন")
    .max(20, "সর্বোচ্চ ২০ জন খেলোয়াড় যোগ করা যাবে"),
});

export const UpdateTeamStatusSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]).optional(),
  squadLocked: z.boolean().optional(),
});

export const IndividualPlayerJoinSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "খেলোয়াড়ের নাম কমপক্ষে ২ অক্ষরের হতে হবে")
    .max(60, "নাম সর্বোচ্চ ৬০ অক্ষর"),
  playingRole: PlayingRoleSchema.default("ALL_ROUNDER"),
  area: z.string().trim().max(60).optional().nullable(),
  jerseyNo: z.preprocess(
    (val) =>
      val === "" || val === null || val === undefined ? undefined : Number(val),
    z.number().int().min(0).max(999).optional().nullable()
  ),
  battingStyle: z.string().trim().max(30).optional().nullable(),
  bowlingStyle: z.string().trim().max(30).optional().nullable(),
  isMinor: z.boolean().default(false),
  khelaghorId: z.string().trim().max(20).optional().nullable(),
});

export type BulkAddTeamsInput = z.infer<typeof BulkAddTeamsSchema>;
export type CaptainPlayerItem = z.infer<typeof CaptainPlayerItemSchema>;
export type CaptainSquadSubmitInput = z.infer<typeof CaptainSquadSubmitSchema>;
export type PublicTeamRegisterInput = z.infer<typeof PublicTeamRegisterSchema>;
export type UpdateTeamStatusInput = z.infer<typeof UpdateTeamStatusSchema>;
export type IndividualPlayerJoinInput = z.infer<typeof IndividualPlayerJoinSchema>;


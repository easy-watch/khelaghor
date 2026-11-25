import { z } from "zod";

export const FixtureModeEnum = z.enum([
  "REGISTRATION_ORDER",
  "DIGITAL_LOTTERY",
  "MANUAL",
]);

export type FixtureMode = z.infer<typeof FixtureModeEnum>;

export const ManualPairSchema = z.object({
  teamAId: z.string().min(1, "দল নির্বাচন করুন"),
  teamBId: z.string().min(1, "প্রতিপক্ষ নির্বাচন করুন"),
  groundName: z.string().optional(),
  scheduledAt: z.union([z.string(), z.date()]).optional(),
});

export type ManualPair = z.infer<typeof ManualPairSchema>;

export const GenerateFixturesSchema = z.object({
  roundNumber: z.number().int().min(1).default(1),
  roundName: z.string().min(1).optional(),
  mode: FixtureModeEnum.default("REGISTRATION_ORDER"),
  byeTeamIds: z.array(z.string().min(1)).default([]),
  luckyLoserTeamIds: z.array(z.string().min(1)).default([]),
  manualPairs: z.array(ManualPairSchema).optional(),
  defaultGroundName: z.string().optional(),
  defaultScheduledAt: z.union([z.string(), z.date()]).optional(),
  targetSize: z.number().int().min(2).optional(),
  drawSeed: z.string().trim().min(1).max(100).optional(),
  recreate: z.boolean().default(false),
}).superRefine((data, ctx) => {
  if (data.mode === "MANUAL") {
    if (!data.manualPairs || data.manualPairs.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["manualPairs"],
        message: "ম্যানুয়াল মোডে কমপক্ষে একটি ম্যাচ জোড়া নির্বাচন আবশ্যক",
      });
    } else {
      for (let i = 0; i < data.manualPairs.length; i++) {
        const pair = data.manualPairs[i];
        if (pair.teamAId === pair.teamBId) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["manualPairs", i, "teamBId"],
            message: "একটি দল নিজের বিপক্ষেই খেলতে পারে না",
          });
        }
      }
    }
  }
});

export type GenerateFixturesInput = z.input<typeof GenerateFixturesSchema>;

export const UpdateMatchScheduleSchema = z.object({
  groundName: z.string().nullable().optional(),
  scheduledAt: z.union([z.string(), z.date()]).nullable().optional(),
});

export type UpdateMatchScheduleInput = z.input<typeof UpdateMatchScheduleSchema>;

export const RecordWalkoverSchema = z.object({
  winnerTeamId: z.string().min(1, "বিজয়ী দল নির্বাচন করুন"),
});

export type RecordWalkoverInput = z.input<typeof RecordWalkoverSchema>;

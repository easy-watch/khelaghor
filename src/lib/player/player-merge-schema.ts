import { z } from "zod";

export const MergePlayersInputSchema = z
  .object({
    primaryPlayerId: z.string().min(1, "Primary player ID is required"),
    duplicatePlayerId: z.string().min(1, "Duplicate player ID is required"),
  })
  .refine((data) => data.primaryPlayerId !== data.duplicatePlayerId, {
    message: "Primary and duplicate players must be different",
    path: ["duplicatePlayerId"],
  });

export type MergePlayersInput = z.infer<typeof MergePlayersInputSchema>;

import { z } from "zod";

export const ClaimPlayerInputSchema = z.object({
  phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  teamJoinCode: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  claimCode: z
    .string()
    .trim()
    .max(50)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export type ClaimPlayerInput = z.infer<typeof ClaimPlayerInputSchema>;

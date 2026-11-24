import { z } from "zod";

export const CardTypeEnum = z.enum([
  "FIXTURE",
  "DAY_FIXTURES",
  "RESULT",
  "CHAMPION",
  "POINTS_TABLE",
  "PLAYER",
]);

export const ShareTargetEnum = z.enum([
  "whatsapp",
  "native",
  "clipboard",
]);

/**
 * Strict Zod schema for public client analytics events.
 * Uses .strict() to reject any extraneous fields and ensure ZERO PII
 * (e.g., no raw IP, no phone numbers, no joinCodes, no player names).
 */
export const PublicAnalyticsEventSchema = z
  .object({
    eventName: z.enum(["card_downloaded", "share_tapped"]),
    tournamentId: z.string().min(1).max(64).optional(),
    matchId: z.string().min(1).max(64).optional(),
    cardType: CardTypeEnum.optional(),
    shareTarget: ShareTargetEnum.optional(),
  })
  .strict();

export type PublicAnalyticsEventInput = z.infer<typeof PublicAnalyticsEventSchema>;

export const CoreServerEventKind = z.enum([
  "tournament_created",
  "match_completed",
  "card_downloaded",
  "share_tapped",
]);

export type CoreServerEventKind = z.infer<typeof CoreServerEventKind>;

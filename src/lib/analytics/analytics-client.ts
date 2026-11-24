import { CardTypeEnum, ShareTargetEnum } from "./analytics-schema";
import { z } from "zod";

export interface TrackPublicEventOptions {
  eventName: "card_downloaded" | "share_tapped";
  tournamentId?: string | null;
  matchId?: string | null;
  cardType?: z.infer<typeof CardTypeEnum> | null;
  shareTarget?: z.infer<typeof ShareTargetEnum> | null;
}

/**
 * Fires a lightweight, non-blocking public analytics request to POST /api/public/analytics.
 *
 * UX GUARANTEE:
 * 1. Uses fetch with `keepalive: true` so it transmits reliably during page unload/share intent.
 * 2. Silently swallows 429 rate limit errors and network disconnects — NEVER shows errors to users
 *    or degrades card downloading / WhatsApp sharing experience.
 * 3. Never transmits PII (no phone, no IP, no names).
 */
export function trackPublicEvent(options: TrackPublicEventOptions): void {
  if (typeof window === "undefined") return;

  try {
    const payload = {
      eventName: options.eventName,
      ...(options.tournamentId ? { tournamentId: options.tournamentId } : {}),
      ...(options.matchId ? { matchId: options.matchId } : {}),
      ...(options.cardType ? { cardType: options.cardType } : {}),
      ...(options.shareTarget ? { shareTarget: options.shareTarget } : {}),
    };

    fetch("/api/public/analytics", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // Fire-and-forget: silently ignore network errors or rate limiting (429)
    });
  } catch {
    // Silently ignore synchronous errors
  }
}

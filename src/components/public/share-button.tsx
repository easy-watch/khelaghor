"use client";

import React, { useState } from "react";
import { Share2, Check, MessageCircle } from "lucide-react";
import { useDict } from "@/components/i18n/locale-provider";
import { trackPublicEvent } from "@/lib/analytics/analytics-client";

interface ShareButtonProps {
  title: string;
  text?: string;
  url?: string;
  className?: string;
  variant?: "primary" | "outline" | "compact";
  tournamentId?: string | null;
  matchId?: string | null;
}

export function ShareButton({
  title,
  text,
  url,
  className = "",
  variant = "primary",
  tournamentId,
  matchId,
}: ShareButtonProps) {
  const dict = useDict();
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const shareUrl = url || (typeof window !== "undefined" ? window.location.href : "");
    const shareText = text || title;

    const hasNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

    // Fire-and-forget public analytics tracking
    trackPublicEvent({
      eventName: "share_tapped",
      tournamentId,
      matchId,
      shareTarget: hasNativeShare ? "native" : "clipboard",
    });

    if (hasNativeShare) {
      try {
        await navigator.share({
          title,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        // User cancelled or share failed, fallback to copy
        if ((err as Error).name === "AbortError") return;
      }
    }

    // Clipboard fallback
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback: prompt copy or direct WhatsApp url
      trackPublicEvent({
        eventName: "share_tapped",
        tournamentId,
        matchId,
        shareTarget: "whatsapp",
      });
      window.open(
        `https://api.whatsapp.com/send?text=${encodeURIComponent(
          `${shareText}\n${shareUrl}`
        )}`,
        "_blank"
      );
    }
  };

  if (variant === "compact") {
    return (
      <button
        type="button"
        onClick={handleShare}
        className={`inline-flex min-h-[44px] items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
          copied
            ? "bg-emerald-600 text-white"
            : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 hover:bg-emerald-100"
        } ${className}`}
        aria-label={dict.publicHub.copyLinkWhatsApp}
      >
        {copied ? (
          <>
            <Check className="size-3.5" />
            <span>{dict.publicHub.copied}</span>
          </>
        ) : (
          <>
            <Share2 className="size-3.5" />
            <span>{dict.publicHub.copyLinkWhatsApp}</span>
          </>
        )}
      </button>
    );
  }

  if (variant === "outline") {
    return (
      <button
        type="button"
        onClick={handleShare}
        className={`inline-flex min-h-[44px] items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-foreground hover:bg-slate-50 dark:hover:bg-slate-800 transition-all ${className}`}
      >
        {copied ? (
          <>
            <Check className="size-4 text-emerald-600" />
            <span>{dict.publicHub.copied}</span>
          </>
        ) : (
          <>
            <MessageCircle className="size-4 text-emerald-600" />
            <span>{dict.publicHub.copyLinkWhatsApp}</span>
          </>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleShare}
      className={`inline-flex min-h-[44px] items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs hover:shadow-sm active:scale-98 transition-all ${className}`}
    >
      {copied ? (
        <>
          <Check className="size-4" />
          <span>{dict.publicHub.copied}</span>
        </>
      ) : (
        <>
          <Share2 className="size-4" />
          <span>{dict.publicHub.copyLinkWhatsApp}</span>
        </>
      )}
    </button>
  );
}

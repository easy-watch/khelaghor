"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { LOCALE_COOKIE_NAME, type Locale } from "@/lib/i18n/config";
import { useLocale, useSetLocale } from "./locale-provider";
import { cn } from "@/lib/utils";

/**
 * Compact segmented pill toggle (বাং | EN) for switching between Bengali and English.
 * Persists to cookie + localStorage and refreshes server components.
 */
export function LanguageToggle({ className }: { className?: string }) {
  const locale = useLocale();
  const setLocale = useSetLocale();
  const router = useRouter();

  const handleSelect = (next: Locale) => {
    if (next === locale) return;

    if (typeof document !== "undefined") {
      document.cookie = `${LOCALE_COOKIE_NAME}=${next}; path=/; max-age=31536000; samesite=lax`;
    }
    setLocale(next);
    router.refresh();
  };

  return (
    <div
      role="group"
      aria-label="Language"
      className={cn(
        "inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 shrink-0",
        className
      )}
    >
      <button
        type="button"
        onClick={() => handleSelect("bn")}
        aria-pressed={locale === "bn"}
        className={cn(
          "min-h-[34px] px-2 sm:px-2.5 rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap",
          locale === "bn"
            ? "bg-emerald-600 text-white shadow-2xs"
            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
        )}
      >
        বাং
      </button>
      <button
        type="button"
        onClick={() => handleSelect("en")}
        aria-pressed={locale === "en"}
        className={cn(
          "min-h-[34px] px-2 sm:px-2.5 rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap",
          locale === "en"
            ? "bg-emerald-600 text-white shadow-2xs"
            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
        )}
      >
        EN
      </button>
    </div>
  );
}

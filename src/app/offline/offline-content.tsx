"use client";

import React from "react";
import Link from "next/link";
import { WifiOff, ShieldCheck } from "lucide-react";
import { useDict } from "@/components/i18n/locale-provider";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RetryConnectionButton } from "./retry-button";

export function OfflineFallbackContent() {
  const dict = useDict();
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="max-w-md w-full overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xl text-center">
        <div className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 px-6 py-7 text-white space-y-2.5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full bg-emerald-500/20 blur-3xl"
          />
          <div className="relative z-10 mx-auto w-14 h-14 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-amber-300 backdrop-blur-xs">
            <WifiOff className="w-7 h-7" />
          </div>
          <h1 className="relative z-10 text-xl font-extrabold text-white">
            {dict.offline.offlineFallbackTitle}
          </h1>
          <p className="relative z-10 text-sm text-emerald-100/90 leading-relaxed">
            {dict.offline.offlineFallbackDesc}
          </p>
        </div>

        <div className="p-6 space-y-5">

        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-3 flex items-start gap-2.5 text-left">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <p className="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed">
            {dict.offline.offlineFallbackHint}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <RetryConnectionButton />
          <Link
            href="/"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "min-h-[48px] w-full sm:w-auto font-medium"
            )}
          >
            {dict.offline.backToHome}
          </Link>
        </div>
        </div>
      </div>
    </main>
  );
}

import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { WifiOff, ShieldCheck } from "lucide-react";
import { bn } from "@/lib/i18n/bn";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { RetryConnectionButton } from "./retry-button";

export const metadata: Metadata = {
  title: `${bn.offline.offlineFallbackTitle} | ${bn.app.name}`,
  robots: { index: false, follow: false },
};

export default function OfflineFallbackPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 py-12">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
          <WifiOff className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {bn.offline.offlineFallbackTitle}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {bn.offline.offlineFallbackDesc}
          </p>
        </div>

        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-3 flex items-start gap-2.5 text-left">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <p className="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed">
            {bn.offline.offlineFallbackHint}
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
            {bn.offline.backToHome}
          </Link>
        </div>
      </div>
    </main>
  );
}

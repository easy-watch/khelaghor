"use client";

import React from "react";
import Link from "next/link";
import { Activity, Shuffle, Share2 } from "lucide-react";
import { useDict } from "@/components/i18n/locale-provider";

export function LandingSrHeading() {
  const dict = useDict();
  return <h1 className="sr-only">{dict.tournamentsDirectory.sectionTitle}</h1>;
}

export function LandingEmptyState() {
  const dict = useDict();
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-500">
      {dict.tournamentsDirectory.emptyLanding}
    </div>
  );
}

export function LandingHighlights() {
  const dict = useDict();

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-12">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-2.5 shadow-2xs">
          <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Activity className="size-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {dict.landing.features.scoringTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {dict.landing.features.scoringDesc}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-2.5 shadow-2xs">
          <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Shuffle className="size-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {dict.landing.features.lotteryTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {dict.landing.features.lotteryDesc}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-2.5 shadow-2xs">
          <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Share2 className="size-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {dict.landing.features.cardsTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {dict.landing.features.cardsDesc}
          </p>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  const dict = useDict();

  return (
    <footer className="border-t border-slate-200 bg-white py-8 px-4 sm:px-6 text-center text-xs text-muted-foreground space-y-5">
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left text-xs text-muted-foreground leading-relaxed space-y-1">
          <p className="font-semibold text-foreground/80">
            {dict.landing.aboutTitle}
          </p>
          <p>{dict.landing.aboutDescription}</p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1">
          <Link
            href="/privacy"
            className="hover:text-foreground hover:underline transition-colors"
          >
            {dict.common.privacy}
          </Link>
          <span className="text-muted-foreground/60">•</span>
          <Link
            href="/terms"
            className="hover:text-foreground hover:underline transition-colors"
          >
            {dict.common.terms}
          </Link>
        </div>

        <div>{dict.app.copyright}</div>
      </div>
    </footer>
  );
}

"use client";

import React from "react";
import { Trophy } from "lucide-react";
import { useDict } from "@/components/i18n/locale-provider";

export function TournamentsDirectoryHeading() {
  const dict = useDict();
  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 px-5 py-6 sm:px-8 sm:py-8 text-white shadow-lg">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-14 -top-14 size-52 rounded-full bg-emerald-500/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 left-8 size-44 rounded-full bg-amber-400/15 blur-3xl"
      />

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-medium text-emerald-100 backdrop-blur-xs">
            <Trophy className="size-3.5 text-amber-300" />
            <span>{dict.app.name}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
            {dict.tournamentsDirectory.pageTitle}
          </h1>
          <p className="text-sm text-emerald-100/90 max-w-2xl leading-relaxed">
            {dict.tournamentsDirectory.sectionSubtitle}
          </p>
        </div>
      </div>
    </section>
  );
}

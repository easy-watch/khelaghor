import React, { Suspense } from "react";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { Activity, Shuffle, Share2, ArrowRight, Plus } from "lucide-react";
import { bn } from "@/lib/i18n/bn";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getPublicOngoingTournaments } from "@/lib/public/public-hub-service";
import { TournamentDirectoryCard } from "@/components/public/tournament-directory-card";
import { PublicTopHeader } from "@/components/public/public-top-header";

async function getCachedLandingTournaments() {
  "use cache";
  cacheLife({ revalidate: 30 });
  return getPublicOngoingTournaments({ limit: 6 });
}

async function OngoingTournamentsGrid() {
  const tournaments = await getCachedLandingTournaments();

  if (tournaments.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-500">
        {bn.tournamentsDirectory.emptyLanding}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {tournaments.map((tournament) => (
        <TournamentDirectoryCard key={tournament.id} tournament={tournament} />
      ))}
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-foreground antialiased selection:bg-emerald-100 selection:text-emerald-900 overflow-x-hidden">
      <PublicTopHeader />

      {/* Main Content */}
      <main className="flex-1">
        {/* Tournament-First Ongoing Showcase */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {bn.tournamentsDirectory.sectionTitle}
            </h1>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <Link
                href="/tournaments"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 min-h-[44px] px-2 transition-colors"
              >
                <span>{bn.tournamentsDirectory.viewAllLink}</span>
                <ArrowRight className="size-4" />
              </Link>

              <Link
                href="/organizer"
                className={cn(
                  buttonVariants({ size: "sm" }),
                  "bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm px-4 py-2 min-h-[44px] rounded-xl shadow-xs transition hover:shadow-sm active:scale-[0.99] inline-flex items-center gap-1.5"
                )}
              >
                <Plus className="size-4" />
                <span>{bn.landing.ctaStartTournament}</span>
              </Link>
            </div>
          </div>

          <Suspense
            fallback={
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="h-32 rounded-2xl bg-slate-200/70 animate-pulse" />
                <div className="h-32 rounded-2xl bg-slate-200/70 animate-pulse" />
                <div className="h-32 rounded-2xl bg-slate-200/70 animate-pulse" />
              </div>
            }
          >
            <OngoingTournamentsGrid />
          </Suspense>
        </section>

        {/* 3 Clean Low-Border Capability Highlights */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-12">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Highlight 1: Live Scoring */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-2.5 shadow-2xs">
              <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Activity className="size-5" />
              </div>
              <h2 className="text-base font-bold text-slate-900">
                {bn.landing.features.scoringTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {bn.landing.features.scoringDesc}
              </p>
            </div>

            {/* Highlight 2: Digital Lottery & Fixtures */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-2.5 shadow-2xs">
              <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Shuffle className="size-5" />
              </div>
              <h2 className="text-base font-bold text-slate-900">
                {bn.landing.features.lotteryTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {bn.landing.features.lotteryDesc}
              </p>
            </div>

            {/* Highlight 3: Shareable Match Cards */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-2.5 shadow-2xs">
              <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Share2 className="size-5" />
              </div>
              <h2 className="text-base font-bold text-slate-900">
                {bn.landing.features.cardsTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {bn.landing.features.cardsDesc}
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Low-Key Footer with Google OAuth Verification Sentence */}
      <footer className="border-t border-slate-200 bg-white py-8 px-4 sm:px-6 text-center text-xs text-muted-foreground space-y-5">
        <div className="mx-auto max-w-6xl space-y-4">
          {/* Compact, visibly rendered English description for Google OAuth verification */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left text-xs text-muted-foreground leading-relaxed space-y-1">
            <p className="font-semibold text-foreground/80">{bn.landing.aboutTitle}</p>
            <p>{bn.landing.aboutDescription}</p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1">
            <Link
              href="/privacy"
              className="hover:text-foreground hover:underline transition-colors"
            >
              {bn.common.privacy}
            </Link>
            <span className="text-muted-foreground/60">•</span>
            <Link
              href="/terms"
              className="hover:text-foreground hover:underline transition-colors"
            >
              {bn.common.terms}
            </Link>
          </div>

          <div>{bn.app.copyright}</div>
        </div>
      </footer>
    </div>
  );
}

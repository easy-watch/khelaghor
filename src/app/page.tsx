import React, { Suspense } from "react";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { Trophy, Activity, Shuffle, Share2, ArrowRight } from "lucide-react";
import { bn } from "@/lib/i18n/bn";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getPublicOngoingTournaments } from "@/lib/public/public-hub-service";
import { TournamentDirectoryCard } from "@/components/public/tournament-directory-card";

async function getCachedLandingTournaments() {
  "use cache";
  cacheLife({ revalidate: 30 });
  return getPublicOngoingTournaments({ limit: 6 });
}

async function OngoingTournamentsSection() {
  const tournaments = await getCachedLandingTournaments();

  return (
    <section className="max-w-4xl mx-auto px-4 pb-14">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          {bn.tournamentsDirectory.sectionTitle}
        </h2>

        {tournaments.length > 0 && (
          <Link
            href="/tournaments"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 min-h-[44px] px-2 transition-colors"
          >
            <span>{bn.tournamentsDirectory.viewAllLink}</span>
            <ArrowRight className="size-4" />
          </Link>
        )}
      </div>

      {tournaments.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tournaments.map((tournament) => (
            <TournamentDirectoryCard key={tournament.id} tournament={tournament} />
          ))}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-500">
          {bn.tournamentsDirectory.emptyLanding}
        </div>
      )}
    </section>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground antialiased selection:bg-emerald-100 selection:text-emerald-900 overflow-x-hidden">
      {/* Minimal Top Bar */}
      <header className="w-full border-b border-border/50 bg-background/95 backdrop-blur-xs sticky top-0 z-40">
        <div className="mx-auto max-w-4xl px-4 h-14 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="flex size-8 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold shadow-xs">
              <Trophy className="size-4.5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-foreground group-hover:text-emerald-700 transition-colors">
              {bn.app.name}
            </span>
          </Link>

          <nav className="flex items-center gap-1 sm:gap-2">
            <Link
              href="/tournaments"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "text-muted-foreground hover:text-foreground text-sm font-medium px-2.5 sm:px-3 min-h-[44px]"
              )}
            >
              {bn.tournamentsDirectory.navLink}
            </Link>

            <Link
              href="/organizer/login"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "text-muted-foreground hover:text-foreground text-sm font-medium px-2.5 sm:px-3 min-h-[44px]"
              )}
            >
              {bn.landing.loginLink}
            </Link>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {/* Focused Hero */}
        <section className="text-center pt-12 pb-10 sm:pt-16 sm:pb-14 px-4 space-y-4 max-w-2xl mx-auto">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-foreground leading-[1.25]">
            {bn.landing.heroTitle}
          </h1>

          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
            {bn.landing.heroSubtitle}
          </p>

          <div className="pt-3 flex justify-center">
            <Link
              href="/organizer"
              className={cn(
                buttonVariants({ size: "lg" }),
                "bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-base px-8 py-3 min-h-[48px] rounded-xl shadow-xs transition hover:shadow-sm active:scale-[0.99]"
              )}
            >
              {bn.landing.ctaStartTournament}
            </Link>
          </div>
        </section>

        {/* Ongoing Tournaments Showcase */}
        <Suspense
          fallback={
            <section className="max-w-4xl mx-auto px-4 pb-14">
              <div className="h-7 w-48 rounded-lg bg-slate-100 animate-pulse mb-5" />
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="h-32 rounded-2xl bg-slate-100 animate-pulse" />
                <div className="h-32 rounded-2xl bg-slate-100 animate-pulse" />
                <div className="h-32 rounded-2xl bg-slate-100 animate-pulse" />
              </div>
            </section>
          }
        >
          <OngoingTournamentsSection />
        </Suspense>

        {/* 3 Clean Low-Border Capability Highlights */}
        <section className="max-w-4xl mx-auto px-4 pb-14">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Highlight 1: Live Scoring */}
            <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-2.5 shadow-2xs">
              <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Activity className="size-5" />
              </div>
              <h2 className="text-base font-bold text-foreground">
                {bn.landing.features.scoringTitle}
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                {bn.landing.features.scoringDesc}
              </p>
            </div>

            {/* Highlight 2: Digital Lottery & Fixtures */}
            <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-2.5 shadow-2xs">
              <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Shuffle className="size-5" />
              </div>
              <h2 className="text-base font-bold text-foreground">
                {bn.landing.features.lotteryTitle}
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                {bn.landing.features.lotteryDesc}
              </p>
            </div>

            {/* Highlight 3: Shareable Match Cards */}
            <div className="rounded-2xl border border-border/70 bg-card p-5 space-y-2.5 shadow-2xs">
              <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Share2 className="size-5" />
              </div>
              <h2 className="text-base font-bold text-foreground">
                {bn.landing.features.cardsTitle}
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                {bn.landing.features.cardsDesc}
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Low-Key Footer with Google OAuth Verification Sentence */}
      <footer className="border-t border-border/50 py-8 px-4 text-center text-xs text-muted-foreground space-y-5">
        <div className="mx-auto max-w-4xl space-y-4">
          {/* Compact, visibly rendered English description for Google OAuth verification */}
          <div className="rounded-xl border border-border/60 bg-muted/20 p-4 text-left text-xs text-muted-foreground leading-relaxed space-y-1">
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

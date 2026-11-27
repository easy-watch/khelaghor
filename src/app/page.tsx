import React, { Suspense } from "react";
import { cacheLife } from "next/cache";
import { getPublicOngoingTournaments } from "@/lib/public/public-hub-service";
import { TournamentDirectoryCard } from "@/components/public/tournament-directory-card";
import { PublicTopHeader } from "@/components/public/public-top-header";
import {
  LandingEmptyState,
  LandingFooter,
  LandingHighlights,
  LandingSrHeading,
} from "@/components/public/landing-sections";

async function getCachedLandingTournaments() {
  "use cache";
  cacheLife({ revalidate: 30 });
  return getPublicOngoingTournaments({ limit: 6 });
}

async function OngoingTournamentsGrid() {
  const tournaments = await getCachedLandingTournaments();

  if (tournaments.length === 0) {
    return <LandingEmptyState />;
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
          <LandingSrHeading />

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
        <LandingHighlights />
      </main>

      {/* Clean Low-Key Footer with Google OAuth Verification Sentence */}
      <LandingFooter />
    </div>
  );
}

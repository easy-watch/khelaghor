import React, { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife } from "next/cache";
import { Search, Trophy, ArrowLeft } from "lucide-react";
import { bn } from "@/lib/i18n/bn";
import { getPublicOngoingTournaments } from "@/lib/public/public-hub-service";
import { TournamentDirectoryCard } from "@/components/public/tournament-directory-card";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: bn.tournamentsDirectory.pageTitle,
  description: bn.tournamentsDirectory.pageDescription,
  alternates: {
    canonical: "/tournaments",
  },
};

async function getCachedDirectoryTournaments(
  status: "ONGOING" | "COMPLETED",
  query: string
) {
  "use cache";
  cacheLife({ revalidate: 30 });
  return getPublicOngoingTournaments({
    status,
    query: query || undefined,
    limit: 60,
  });
}

function buildDirectoryHref(status: "ONGOING" | "COMPLETED", query: string): string {
  const params = new URLSearchParams();
  if (status === "COMPLETED") {
    params.set("status", "COMPLETED");
  }
  if (query) {
    params.set("q", query);
  }
  const qs = params.toString();
  return qs ? `/tournaments?${qs}` : "/tournaments";
}

async function TournamentsDirectoryContent({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const resolved = await searchParams;
  const query = typeof resolved.q === "string" ? resolved.q.trim() : "";
  const activeStatus: "ONGOING" | "COMPLETED" =
    resolved.status === "COMPLETED" ? "COMPLETED" : "ONGOING";

  const tournaments = await getCachedDirectoryTournaments(activeStatus, query);

  return (
    <div className="space-y-6">
      {/* Search & Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <form
          method="GET"
          action="/tournaments"
          className="flex flex-col sm:flex-row gap-2.5"
        >
          {activeStatus === "COMPLETED" && (
            <input type="hidden" name="status" value="COMPLETED" />
          )}

          <div className="relative flex-1 min-w-0">
            <Search
              aria-hidden="true"
              className="size-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              name="q"
              defaultValue={query}
              placeholder={bn.tournamentsDirectory.searchPlaceholder}
              aria-label={bn.tournamentsDirectory.searchPlaceholder}
              className="w-full min-h-[44px] pl-10 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>

          <button
            type="submit"
            className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors shrink-0 cursor-pointer"
          >
            {bn.tournamentsDirectory.searchBtn}
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={buildDirectoryHref("ONGOING", query)}
              className={cn(
                "inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-full text-sm font-semibold transition-colors border",
                activeStatus === "ONGOING"
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-white text-slate-700 border-slate-200 hover:border-emerald-300"
              )}
            >
              {bn.tournamentsDirectory.statusOngoing}
            </Link>

            <Link
              href={buildDirectoryHref("COMPLETED", query)}
              className={cn(
                "inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-full text-sm font-semibold transition-colors border",
                activeStatus === "COMPLETED"
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-white text-slate-700 border-slate-200 hover:border-emerald-300"
              )}
            >
              {bn.tournamentsDirectory.statusCompleted}
            </Link>
          </div>

          {query && (
            <Link
              href={buildDirectoryHref(activeStatus, "")}
              className="inline-flex items-center min-h-[44px] px-2 text-sm font-medium text-emerald-700 hover:text-emerald-800 hover:underline"
            >
              {bn.tournamentsDirectory.clearSearchBtn}
            </Link>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {tournaments.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tournaments.map((tournament) => (
            <TournamentDirectoryCard key={tournament.id} tournament={tournament} />
          ))}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700">
            {activeStatus === "COMPLETED"
              ? bn.tournamentsDirectory.emptyCompleted
              : bn.tournamentsDirectory.emptyOngoing}
          </p>
          {query && (
            <p className="text-xs text-slate-500">
              {bn.tournamentsDirectory.emptySearchHint}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function TournamentsDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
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

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground min-h-[44px] px-2 transition-colors"
          >
            <ArrowLeft className="size-4" />
            <span>{bn.tournamentsDirectory.backToHome}</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
            {bn.tournamentsDirectory.pageTitle}
          </h1>
          <p className="text-sm text-slate-600">
            {bn.tournamentsDirectory.sectionSubtitle}
          </p>
        </div>

        <Suspense
          fallback={
            <div className="space-y-6">
              <div className="h-32 rounded-2xl bg-slate-100 animate-pulse" />
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="h-32 rounded-2xl bg-slate-100 animate-pulse" />
                <div className="h-32 rounded-2xl bg-slate-100 animate-pulse" />
                <div className="h-32 rounded-2xl bg-slate-100 animate-pulse" />
              </div>
            </div>
          }
        >
          <TournamentsDirectoryContent searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

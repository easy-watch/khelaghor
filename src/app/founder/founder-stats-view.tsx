"use client";

import React from "react";
import Link from "next/link";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { formatDigits, formatLocalizedDateTime } from "@/lib/i18n/config";
import {
  FounderStatsData,
  OrganizerActivityItem,
  RecentActivityItem,
} from "@/lib/analytics/analytics-service";
import { OrganizerPermissionsPanel } from "./organizer-permissions-panel";
import {
  Trophy,
  Users,
  Repeat,
  Download,
  Share2,
  Calendar,
  ShieldCheck,
  ArrowLeft,
  Sparkles,
  BarChart3,
  ExternalLink,
} from "lucide-react";

export interface FounderStatsViewProps {
  stats: FounderStatsData;
}

export function FounderStatsView({ stats }: FounderStatsViewProps) {
  const dict = useDict();
  const locale = useLocale();
  const { summary, organizers, recentActivity } = stats;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 sm:space-y-8 pb-12">
      {/* Top Breadcrumb & Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href="/organizer"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
          >
            <ArrowLeft className="size-4" />
            <span>{dict.founder.backToOrganizer}</span>
          </Link>
          <span className="text-muted-foreground">•</span>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center text-xs sm:text-sm text-muted-foreground hover:text-foreground"
          >
            {dict.founder.backToHome}
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <LanguageToggle />
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-300">
            <ShieldCheck className="size-3.5 text-amber-600 dark:text-amber-400" />
            <span>{dict.founder.badgeFounderOnly}</span>
          </div>
        </div>
      </div>

      {/* Header Banner */}
      <header className="space-y-2">
        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
          <BarChart3 className="size-6 sm:size-7" />
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
            {dict.founder.pageTitle}
          </h1>
        </div>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
          {dict.founder.pageSubtitle}
        </p>
      </header>

      <OrganizerPermissionsPanel />

      {/* High-Level Metric Cards Grid (Mobile 360px zero overflow safe) */}
      <section
        aria-label="Overview Metrics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
      >
        {/* Card 1: Total Tournaments */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-bold">{dict.founder.totalTournaments}</span>
            <div className="size-8 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
              <Trophy className="size-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-foreground">
            {formatDigits(summary.totalTournaments, locale)}
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] font-semibold">
            <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
              {formatDigits(summary.ongoingTournaments, locale)} {dict.founder.statusOngoing}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300">
              {formatDigits(summary.completedTournaments, locale)} {dict.founder.statusCompleted}
            </span>
          </div>
        </div>

        {/* Card 2: Completed Matches */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-bold">{dict.founder.completedMatches}</span>
            <div className="size-8 rounded-xl bg-blue-500/15 text-blue-700 dark:text-blue-400 flex items-center justify-center">
              <Calendar className="size-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-foreground">
            {formatDigits(summary.completedMatches, locale)}
          </div>
          <p className="text-[11px] text-muted-foreground font-medium pt-1">
            {dict.founder.totalCompletedLabel}
          </p>
        </div>

        {/* Card 3: Repeat Organizers (North Star Pilot Metric) */}
        <div className="bg-white dark:bg-slate-900 border border-amber-500/30 dark:border-amber-500/20 rounded-2xl p-4 sm:p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
              {dict.founder.repeatOrganizers}
            </span>
            <div className="size-8 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center">
              <Repeat className="size-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-amber-900 dark:text-amber-200">
            {formatDigits(summary.repeatOrganizers, locale)}
          </div>
          <div className="flex items-center justify-between text-[11px] font-semibold text-amber-800 dark:text-amber-300 pt-1">
            <span>{formatDigits(summary.distinctOrganizers, locale)} {dict.founder.distinctOrganizers}</span>
            <span>{formatDigits(summary.repeatOrganizerRate, locale)}{dict.founder.retentionSuffix}</span>
          </div>
        </div>

        {/* Card 4: Viral Card Downloads & Shares */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-bold">{dict.founder.cardDownloads} • {dict.founder.shareTaps}</span>
            <div className="size-8 rounded-xl bg-teal-500/15 text-teal-700 dark:text-teal-400 flex items-center justify-center">
              <Download className="size-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-foreground">
              {formatDigits(summary.cardDownloads, locale)}
            </span>
            <span className="text-xs font-semibold text-muted-foreground">{dict.founder.downloadsUnit}</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-teal-700 dark:text-teal-400 font-bold pt-1">
            <Share2 className="size-3" />
            <span>{formatDigits(summary.shareTaps, locale)} {dict.founder.sharesAndCopiesSuffix}</span>
          </div>
        </div>
      </section>

      {/* Grid: Organizers Tournaments Breakdown + Recent Activity Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (5 cols): Tournaments per Organizer */}
        <section
          aria-labelledby="organizer-breakdown-heading"
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-emerald-600" />
              <h2
                id="organizer-breakdown-heading"
                className="font-extrabold text-sm sm:text-base text-foreground"
              >
                {dict.founder.tournamentsPerOrganizer}
              </h2>
            </div>
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {formatDigits(organizers.length, locale)} {dict.founder.organizersCountSuffix}
            </span>
          </div>

          {organizers.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              {dict.founder.noOrganizersYet}
            </p>
          ) : (
            <div className="divide-y divide-border/60 max-h-[380px] overflow-y-auto pr-1">
              {organizers.map((org: OrganizerActivityItem) => (
                <div
                  key={org.organizerId}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-foreground truncate">
                      {org.organizerName}
                    </p>
                    <span
                      className={`inline-block text-[10px] font-extrabold px-1.5 py-0.2 rounded ${
                        org.isRepeat
                          ? "bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {org.isRepeat ? dict.founder.repeatBadge : dict.founder.singleBadge}
                    </span>
                  </div>

                  <div className="shrink-0 text-right">
                    <span className="text-xs sm:text-sm font-black text-emerald-700 dark:text-emerald-400">
                      {formatDigits(org.tournamentCount, locale)}
                    </span>
                    <span className="text-[10px] text-muted-foreground block">
                      {dict.founder.tournamentsUnit}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right Column (7 cols): Recent Activity Feed */}
        <section
          aria-labelledby="recent-activity-heading"
          className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-amber-500" />
              <h2
                id="recent-activity-heading"
                className="font-extrabold text-sm sm:text-base text-foreground"
              >
                {dict.founder.recentActivity}
              </h2>
            </div>
            <span className="text-[11px] text-muted-foreground">
              {dict.founder.latestActivitiesPrefix} {formatDigits(recentActivity.length, locale)} {dict.founder.latestActivitiesSuffix}
            </span>
          </div>

          {recentActivity.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              {dict.founder.noEventsYet}
            </p>
          ) : (
            <div className="divide-y divide-border/60 max-h-[380px] overflow-y-auto pr-1">
              {recentActivity.map((event: RecentActivityItem) => {
                let badgeClass = "bg-muted text-muted-foreground";
                let eventLabel = event.eventName;

                if (event.eventName === "tournament_created") {
                  badgeClass = "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300";
                  eventLabel = dict.founder.eventTournamentCreated;
                } else if (event.eventName === "match_completed") {
                  badgeClass = "bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300";
                  eventLabel = dict.founder.eventMatchCompleted;
                } else if (event.eventName === "card_downloaded") {
                  badgeClass = "bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300";
                  eventLabel = `${dict.founder.eventCardDownloaded} ${event.cardType ? `(${event.cardType})` : ""}`;
                } else if (event.eventName === "share_tapped") {
                  badgeClass = "bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300";
                  eventLabel = `${dict.founder.eventShareTapped} ${event.shareTarget ? `(${event.shareTarget})` : ""}`;
                }

                return (
                  <div
                    key={event.id}
                    className="py-2.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${badgeClass}`}
                        >
                          {eventLabel}
                        </span>
                        {event.actorName && (
                          <span className="text-[11px] font-semibold text-foreground">
                            • {event.actorName}
                          </span>
                        )}
                      </div>

                      {event.tournamentName && (
                        <div className="flex items-center gap-1 text-[11px] text-muted-foreground truncate">
                          <span>{event.tournamentName}</span>
                          {event.tournamentSlug && (
                            <Link
                              href={`/t/${event.tournamentSlug}`}
                              target="_blank"
                              className="text-emerald-600 hover:text-emerald-700"
                              title={dict.founder.visitHubTitle}
                            >
                              <ExternalLink className="size-3" />
                            </Link>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 text-[10px] text-muted-foreground whitespace-nowrap pt-0.5">
                      {formatLocalizedDateTime(event.createdAt, locale)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function FounderForbiddenView() {
  const dict = useDict();
  return (
    <div className="w-full max-w-lg mx-auto py-12 px-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xs text-center space-y-4">
        <div className="size-16 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 mx-auto flex items-center justify-center">
          <ShieldCheck className="size-8" />
        </div>
        <h1 className="text-xl sm:text-2xl font-black text-foreground">
          {dict.founder.forbiddenTitle}
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
          {dict.founder.forbiddenDesc}
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/organizer"
            className="inline-flex min-h-[44px] items-center justify-center px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors active:scale-[0.99]"
          >
            {dict.founder.backToOrganizer}
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 shadow-2xs transition-colors"
          >
            {dict.founder.backToHome}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function FounderStatsSkeleton() {
  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 sm:space-y-8 animate-pulse pb-12">
      <div className="h-6 w-48 bg-muted rounded" />
      <div className="space-y-2">
        <div className="h-8 w-64 bg-muted rounded" />
        <div className="h-4 w-96 bg-muted rounded" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 bg-muted rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 h-72 bg-muted rounded-2xl" />
        <div className="lg:col-span-7 h-72 bg-muted rounded-2xl" />
      </div>
    </div>
  );
}

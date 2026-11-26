"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits, formatBanglaDate } from "@/lib/format/bangla";
import {
  Trophy,
  Plus,
  Users,
  Swords,
  Calendar,
  MapPin,
  ChevronRight,
  ExternalLink,
  Activity,
} from "lucide-react";

export interface OrganizerTournamentItem {
  id: string;
  slug: string;
  name: string;
  format: "KNOCKOUT" | "GROUP_KNOCKOUT" | "SINGLE_LEAGUE";
  status: "DRAFT" | "REGISTRATION_OPEN" | "ONGOING" | "COMPLETED" | "ARCHIVED";
  pitchType: "SHORT_PITCH" | "FULL_PITCH" | "CUSTOM";
  district: string | null;
  upazila: string | null;
  startDate: string | null;
  approvedTeamCount: number;
  matchCount: number;
  liveMatchCount: number;
}

type StatusFilter = "ALL" | "ONGOING" | "DRAFT" | "COMPLETED" | "ARCHIVED";

const FORMAT_LABELS: Record<OrganizerTournamentItem["format"], string> = {
  KNOCKOUT: bn.organizerDashboard.formatKnockout,
  GROUP_KNOCKOUT: bn.organizerDashboard.formatGroupKnockout,
  SINGLE_LEAGUE: bn.organizerDashboard.formatSingleLeague,
};

const PITCH_LABELS: Record<OrganizerTournamentItem["pitchType"], string> = {
  SHORT_PITCH: bn.tournament.shortPitchDefault,
  FULL_PITCH: bn.tournament.fullPitchDefault,
  CUSTOM: bn.organizerDashboard.pitchCustom,
};

const STATUS_BADGE_STYLES: Record<
  OrganizerTournamentItem["status"],
  { label: string; className: string; showDot?: boolean; dotClassName?: string }
> = {
  ONGOING: {
    label: bn.organizerDashboard.statusOngoing,
    className:
      "bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
    showDot: true,
    dotClassName: "bg-emerald-500",
  },
  REGISTRATION_OPEN: {
    label: bn.organizerDashboard.statusRegistrationOpen,
    className:
      "bg-sky-50 text-sky-700 border border-sky-200/80 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800",
    showDot: true,
    dotClassName: "bg-sky-500",
  },
  DRAFT: {
    label: bn.organizerDashboard.statusDraft,
    className:
      "bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
  COMPLETED: {
    label: bn.organizerDashboard.statusCompleted,
    className:
      "bg-slate-100 text-slate-700 border border-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
  ARCHIVED: {
    label: bn.organizerDashboard.statusArchived,
    className:
      "bg-slate-100/70 text-slate-500 border border-slate-200/60 dark:bg-slate-800/60 dark:text-slate-400 dark:border-slate-700",
  },
};

function formatLocation(upazila: string | null, district: string | null): string | null {
  const u = upazila?.trim() || "";
  const d = district?.trim() || "";
  if (u && d) {
    return u === d ? d : `${u}, ${d}`;
  }
  return u || d || null;
}

function isOngoingBucket(status: OrganizerTournamentItem["status"]): boolean {
  return status === "ONGOING" || status === "REGISTRATION_OPEN";
}

interface OrganizerDashboardClientProps {
  tournaments: OrganizerTournamentItem[];
}

export function OrganizerDashboardClient({ tournaments }: OrganizerDashboardClientProps) {
  const [activeFilter, setActiveFilter] = useState<StatusFilter>("ALL");

  const stats = useMemo(() => {
    let ongoingCount = 0;
    let draftCount = 0;
    let completedCount = 0;
    let archivedCount = 0;
    let totalApprovedTeams = 0;
    let totalLiveMatches = 0;

    for (const t of tournaments) {
      if (isOngoingBucket(t.status)) ongoingCount += 1;
      else if (t.status === "DRAFT") draftCount += 1;
      else if (t.status === "COMPLETED") completedCount += 1;
      else if (t.status === "ARCHIVED") archivedCount += 1;

      totalApprovedTeams += t.approvedTeamCount;
      totalLiveMatches += t.liveMatchCount;
    }

    return {
      total: tournaments.length,
      ongoingCount,
      draftCount,
      completedCount,
      archivedCount,
      totalApprovedTeams,
      totalLiveMatches,
    };
  }, [tournaments]);

  const filterTabs = useMemo(() => {
    const tabs: { key: StatusFilter; label: string; count: number }[] = [
      { key: "ALL", label: bn.organizerDashboard.filterAll, count: stats.total },
      { key: "ONGOING", label: bn.organizerDashboard.filterOngoing, count: stats.ongoingCount },
      { key: "DRAFT", label: bn.organizerDashboard.filterDraft, count: stats.draftCount },
      { key: "COMPLETED", label: bn.organizerDashboard.filterCompleted, count: stats.completedCount },
    ];
    if (stats.archivedCount > 0) {
      tabs.push({
        key: "ARCHIVED",
        label: bn.organizerDashboard.filterArchived,
        count: stats.archivedCount,
      });
    }
    return tabs;
  }, [stats]);

  const filteredTournaments = useMemo(() => {
    if (activeFilter === "ALL") return tournaments;
    if (activeFilter === "ONGOING") {
      return tournaments.filter((t) => isOngoingBucket(t.status));
    }
    return tournaments.filter((t) => t.status === activeFilter);
  }, [tournaments, activeFilter]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Top Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {bn.tournament.myTournaments}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {bn.organizerDashboard.subtitle}
          </p>
        </div>

        <Link
          href="/organizer/tournaments/new"
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold px-4 shadow-xs transition-colors shrink-0"
        >
          <Plus className="size-4 shrink-0" />
          <span>{bn.tournament.createTournament}</span>
        </Link>
      </div>

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        {/* KPI 1: Total Tournaments */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 shrink-0">
            <Trophy className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              {bn.organizerDashboard.kpiTotalTournaments}
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-slate-100 leading-tight mt-0.5">
              {toBengaliDigits(stats.total)}
            </p>
          </div>
        </div>

        {/* KPI 2: Ongoing + Live Indicator */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 shrink-0">
            <Activity className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              {bn.organizerDashboard.kpiOngoing}
            </p>
            <div className="flex items-center gap-2 mt-0.5">
              <p className="text-xl font-bold text-slate-900 dark:text-slate-100 leading-tight">
                {toBengaliDigits(stats.ongoingCount)}
              </p>
              {stats.totalLiveMatches > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800 px-2 py-0.5 text-[11px] font-bold leading-none">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
                  </span>
                  {toBengaliDigits(stats.totalLiveMatches)} {bn.organizerDashboard.kpiLiveLabel}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* KPI 3: Total Approved Teams (spans 2 cols on 360px mobile) */}
        <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 shrink-0">
            <Users className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              {bn.organizerDashboard.kpiTotalTeams}
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-slate-100 leading-tight mt-0.5">
              {toBengaliDigits(stats.totalApprovedTeams)}
            </p>
          </div>
        </div>
      </div>

      {/* Segmented Status Filter Pills */}
      {tournaments.length > 0 && (
        <div
          role="tablist"
          aria-label={bn.tournament.myTournaments}
          className="flex flex-wrap items-center gap-2"
        >
          {filterTabs.map((tab) => {
            const isActive = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveFilter(tab.key)}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs"
                    : "bg-white text-slate-600 border border-slate-200/90 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800 dark:hover:bg-slate-800"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                    isActive
                      ? "bg-white/20 text-white dark:bg-slate-900/15 dark:text-slate-900"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {toBengaliDigits(tab.count)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Tournament Grid or Empty States */}
      {tournaments.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-emerald-300 dark:border-emerald-800 rounded-2xl p-8 text-center shadow-xs space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Trophy className="size-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {bn.organizerDashboard.emptyTitle}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {bn.organizerDashboard.emptyDesc}
            </p>
          </div>
          <Link
            href="/organizer/tournaments/new"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold px-5 shadow-xs transition-colors"
          >
            <Plus className="size-4" />
            <span>{bn.tournament.createTournament}</span>
          </Link>
        </div>
      ) : filteredTournaments.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-8 text-center shadow-xs space-y-3">
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {bn.organizerDashboard.emptyFilterTitle}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {bn.organizerDashboard.emptyFilterDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveFilter("ALL")}
            className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            {bn.organizerDashboard.showAllBtn}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {filteredTournaments.map((t) => {
            const statusCfg = STATUS_BADGE_STYLES[t.status];
            const formatLabel = FORMAT_LABELS[t.format];
            const pitchLabel = PITCH_LABELS[t.pitchType];
            const locationLabel = formatLocation(t.upazila, t.district);

            return (
              <article
                key={t.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-xs hover:shadow-md hover:border-emerald-200 dark:hover:border-emerald-800 transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Card Header: Tinted Status, Format, Pitch & Optional Live Pill */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusCfg.className}`}
                    >
                      {statusCfg.showDot && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${statusCfg.dotClassName}`}
                        />
                      )}
                      {statusCfg.label}
                    </span>

                    <span className="inline-flex items-center rounded-full bg-slate-100 text-slate-700 border border-slate-200/70 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 px-2.5 py-0.5 text-xs font-medium">
                      {formatLabel}
                    </span>

                    <span className="inline-flex items-center rounded-full bg-slate-50 text-slate-600 border border-slate-200/70 dark:bg-slate-800/60 dark:text-slate-400 dark:border-slate-700 px-2.5 py-0.5 text-xs font-medium">
                      {pitchLabel}
                    </span>

                    {t.liveMatchCount > 0 && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800 px-2.5 py-0.5 text-xs font-bold">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
                        </span>
                        {toBengaliDigits(t.liveMatchCount)} {bn.organizerDashboard.liveBadge}
                      </span>
                    )}
                  </div>

                  {/* Card Body: Title, Location/Date, Soft Metric Strip */}
                  <div className="space-y-2">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {t.name}
                    </h2>

                    {(locationLabel || t.startDate) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {locationLabel && (
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <MapPin className="size-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{locationLabel}</span>
                          </span>
                        )}
                        {t.startDate && (
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <Calendar className="size-3.5 text-slate-400 shrink-0" />
                            <span>{formatBanglaDate(t.startDate)}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-50/90 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center gap-5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      {toBengaliDigits(t.approvedTeamCount)} {bn.organizerDashboard.teamsUnit}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Swords className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      {toBengaliDigits(t.matchCount)} {bn.organizerDashboard.matchesUnit}
                    </span>
                  </div>
                </div>

                {/* Card Footer */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5">
                  <Link
                    href={`/t/${t.slug}`}
                    target="_blank"
                    className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span>{bn.organizerHeader.publicHub}</span>
                    <ExternalLink className="size-3.5 text-slate-400 shrink-0" />
                  </Link>

                  <Link
                    href={`/organizer/tournaments/${t.id}`}
                    className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/80 hover:bg-emerald-600 hover:text-white dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800 dark:hover:bg-emerald-600 dark:hover:text-white px-3 text-xs font-bold transition-colors"
                  >
                    <span>{bn.tournament.manageTournament}</span>
                    <ChevronRight className="size-3.5 shrink-0" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

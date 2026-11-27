"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Radio,
  ExternalLink,
  Copy,
  Check,
  KeyRound,
  Calendar,
  MapPin,
  Smartphone,
  ArrowRight,
  Zap,
} from "lucide-react";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import {
  formatDigits,
  formatLocalizedTime,
  type Locale,
} from "@/lib/i18n/config";
import { buttonVariants, Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { InfoHint } from "@/components/ui/info-hint";
import { cn } from "@/lib/utils";
import { ScorerPinManager } from "@/components/scorer/scorer-pin-manager";
import type { FixtureMatch } from "./fixtures-dashboard";
import type { PublicLiveMatchData } from "@/lib/public/public-hub-service";

const POLL_INTERVAL_MS = 3500;
const FINISHED_STATUSES = new Set(["COMPLETED", "WALKOVER", "ABANDONED"]);

export interface LiveMatchCenterPanelProps {
  tournamentId: string;
  tournamentName: string;
  isOwner?: boolean;
  isActive: boolean;
  matches: FixtureMatch[];
  onSwitchToFixtures: () => void;
}

function formatOversFromBalls(legalBalls: number, locale: Locale): string {
  const completedOvers = Math.floor(legalBalls / 6);
  const remBalls = legalBalls % 6;
  return formatDigits(`${completedOvers}.${remBalls}`, locale);
}

function getInitialInningsDisplay(
  match: FixtureMatch,
  teamId: string,
  locale: Locale
): { score: string; overs: string } | null {
  const inn = match.innings?.find((i) => i.battingTeamId === teamId);
  if (!inn) return null;
  return {
    score: `${formatDigits(inn.runs, locale)}/${formatDigits(inn.wickets, locale)}`,
    overs: formatOversFromBalls(inn.legalBalls, locale),
  };
}

function getLiveInningsDisplay(
  liveData: PublicLiveMatchData | undefined,
  match: FixtureMatch,
  teamId: string,
  locale: Locale
): { score: string; overs: string } | null {
  if (liveData) {
    const candidates = [liveData.scorecard.innings2, liveData.scorecard.innings1];
    for (const inn of candidates) {
      if (inn?.summary && inn.summary.battingTeamId === teamId) {
        return {
          score: `${formatDigits(inn.summary.runs, locale)}/${formatDigits(
            inn.summary.wickets,
            locale
          )}`,
          overs: formatDigits(inn.summary.overs, locale),
        };
      }
    }
  }
  return getInitialInningsDisplay(match, teamId, locale);
}

export function LiveMatchCenterPanel({
  tournamentId,
  tournamentName,
  isOwner = false,
  isActive,
  matches,
  onSwitchToFixtures,
}: LiveMatchCenterPanelProps) {
  const dict = useDict();
  const locale = useLocale();
  const [liveStates, setLiveStates] = useState<Record<string, PublicLiveMatchData>>({});
  const [copiedMatchId, setCopiedMatchId] = useState<string | null>(null);
  const [showPinManager, setShowPinManager] = useState(false);

  const playableMatches = useMemo(
    () => matches.filter((m) => !m.isBye && m.teamA && m.teamB),
    [matches]
  );

  // Matches that are currently LIVE (excluding ones that finished during polling)
  const liveMatches = useMemo(
    () =>
      playableMatches.filter((m) => {
        const polledStatus = liveStates[m.id]?.status;
        if (polledStatus) {
          return polledStatus === "LIVE";
        }
        return m.status === "LIVE";
      }),
    [playableMatches, liveStates]
  );

  const activeLiveIds = useMemo(
    () =>
      liveMatches
        .filter((m) => {
          const polledStatus = liveStates[m.id]?.status;
          return !polledStatus || !FINISHED_STATUSES.has(polledStatus);
        })
        .map((m) => m.id),
    [liveMatches, liveStates]
  );

  const readyMatches = useMemo(
    () =>
      playableMatches
        .filter((m) => m.status === "SCHEDULED")
        .slice(0, 6),
    [playableMatches]
  );

  const fetchLiveStates = useCallback(async (ids: string[]) => {
    if (ids.length === 0) return;
    await Promise.all(
      ids.map(async (id) => {
        try {
          const res = await fetch(`/api/public/matches/${id}/live`, {
            cache: "no-store",
          });
          if (!res.ok) return;
          const data = (await res.json()) as PublicLiveMatchData;
          setLiveStates((prev) => ({ ...prev, [id]: data }));
        } catch {
          // Ignore transient network errors on background poll
        }
      })
    );
  }, []);

  useEffect(() => {
    if (!isActive || activeLiveIds.length === 0) return;

    let intervalId: ReturnType<typeof setInterval> | null = null;

    const startPolling = () => {
      if (intervalId !== null) return;
      void fetchLiveStates(activeLiveIds);
      intervalId = setInterval(() => {
        if (document.visibilityState === "visible") {
          void fetchLiveStates(activeLiveIds);
        }
      }, POLL_INTERVAL_MS);
    };

    const stopPolling = () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        startPolling();
      } else {
        stopPolling();
      }
    };

    if (document.visibilityState === "visible") {
      startPolling();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      stopPolling();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isActive, activeLiveIds, fetchLiveStates]);

  const handleCopyPublicLink = async (matchId: string) => {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/m/${matchId}`
        : `/m/${matchId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedMatchId(matchId);
      setTimeout(() => {
        setCopiedMatchId((prev) => (prev === matchId ? null : prev));
      }, 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="space-y-6">
      {/* Section A: Active LIVE Matches */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="size-4 text-emerald-600 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
              {dict.liveCenter.activeLiveTitle}
            </h2>
            {liveMatches.length > 0 && (
              <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 text-xs font-bold">
                {formatDigits(liveMatches.length, locale)}
              </Badge>
            )}
          </div>
        </div>

        {liveMatches.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-6 text-center space-y-2">
            <div className="mx-auto w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
              <Radio className="size-5 text-slate-400" />
            </div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {dict.liveCenter.noLiveTitle}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {dict.liveCenter.noLiveDesc}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {liveMatches.map((match) => {
              const liveData = liveStates[match.id];
              const teamA = match.teamA!;
              const teamB = match.teamB!;
              const teamAScore = getLiveInningsDisplay(liveData, match, teamA.id, locale);
              const teamBScore = getLiveInningsDisplay(liveData, match, teamB.id, locale);
              const recentBalls = liveData?.recentBalls?.slice(-6) ?? [];
              const groupLabel = teamA.groupName || teamB.groupName;

              return (
                <div
                  key={match.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-4 sm:p-5 space-y-4 min-w-0"
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <Badge
                        variant="outline"
                        className="text-xs font-bold border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                      >
                        {dict.fixtures.matchNumber} {formatDigits(match.matchNo, locale)}
                      </Badge>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                        {match.roundName}
                        {groupLabel ? ` • ${groupLabel}` : ""}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                      </span>
                      {dict.liveCenter.liveBadge}
                    </span>
                  </div>

                  {/* Teams & Live Scores */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                        {teamA.name}
                      </span>
                      {teamAScore ? (
                        <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                          {teamAScore.score}{" "}
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            ({teamAScore.overs} {dict.liveCenter.oversShort})
                          </span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400 shrink-0">—</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                        {teamB.name}
                      </span>
                      {teamBScore ? (
                        <span className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                          {teamBScore.score}{" "}
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            ({teamBScore.overs} {dict.liveCenter.oversShort})
                          </span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400 shrink-0">—</span>
                      )}
                    </div>
                  </div>

                  {/* Recent Balls */}
                  {recentBalls.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                        {dict.liveCenter.recentBallsLabel}:
                      </span>
                      {recentBalls.map((ball) => (
                        <span
                          key={ball.sequenceNo}
                          className={cn(
                            "inline-flex items-center justify-center min-w-[26px] h-[26px] px-1.5 rounded-lg text-xs font-bold tabular-nums",
                            ball.isWicket
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : ball.isBoundary
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          )}
                        >
                          {formatDigits(ball.label, locale)}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Card Actions (ONE solid emerald button per card) */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Link
                      href={`/scorer/${match.id}`}
                      className={cn(
                        buttonVariants({ size: "sm" }),
                        "min-h-[44px] flex-1 sm:flex-initial bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold px-4 gap-1.5"
                      )}
                    >
                      <Radio className="size-3.5" />
                      <span>{dict.liveCenter.openScorerBtn}</span>
                    </Link>

                    <Link
                      href={`/m/${match.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "min-h-[44px] rounded-xl text-xs font-semibold border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 gap-1.5"
                      )}
                    >
                      <span>{dict.liveCenter.liveScorecardBtn}</span>
                      <ExternalLink className="size-3.5" />
                    </Link>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyPublicLink(match.id)}
                      className="min-h-[44px] rounded-xl text-xs font-semibold border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 gap-1.5"
                    >
                      {copiedMatchId === match.id ? (
                        <>
                          <Check className="size-3.5 text-emerald-600" />
                          <span className="text-emerald-700 dark:text-emerald-400">
                            {dict.liveCenter.linkCopiedBtn}
                          </span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" />
                          <span>{dict.liveCenter.copyLinkBtn}</span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section B: Scorer PIN & Offline Access */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <Smartphone className="size-4 text-emerald-600 shrink-0" />
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {dict.liveCenter.pwaSectionTitle}
              </h3>
              <InfoHint
                label={dict.liveCenter.pwaHintLabel}
                content={dict.liveCenter.pwaHintText}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {dict.liveCenter.pwaSectionDesc}
            </p>
          </div>

          {isOwner && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowPinManager(true)}
              className="min-h-[44px] shrink-0 rounded-xl text-xs font-bold border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 gap-1.5"
            >
              <KeyRound className="size-3.5 text-emerald-600" />
              <span>{dict.liveCenter.managePinBtn}</span>
            </Button>
          )}
        </div>
      </section>

      {/* Section C: Ready SCHEDULED Matches */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Calendar className="size-4 text-slate-600 dark:text-slate-400 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
              {dict.liveCenter.readyMatchesTitle}
            </h2>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onSwitchToFixtures}
            className="min-h-[44px] text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-xl px-3 gap-1"
          >
            <span>{dict.liveCenter.viewFullScheduleBtn}</span>
            <ArrowRight className="size-3.5" />
          </Button>
        </div>

        {readyMatches.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-5 text-center">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {dict.liveCenter.noReadyMatches}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {readyMatches.map((match) => {
              const teamA = match.teamA!;
              const teamB = match.teamB!;
              const groupLabel = teamA.groupName || teamB.groupName;

              return (
                <div
                  key={match.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-4 space-y-3 min-w-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      {dict.fixtures.matchNumber} {formatDigits(match.matchNo, locale)} •{" "}
                      {match.roundName}
                      {groupLabel ? ` • ${groupLabel}` : ""}
                    </span>
                    <div className="flex items-center gap-2">
                      {match.groundName && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3" />
                          {match.groundName}
                        </span>
                      )}
                      {match.scheduledAt && (
                        <span>{formatLocalizedTime(match.scheduledAt, locale)}</span>
                      )}
                    </div>
                  </div>

                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100 break-words">
                    {teamA.name}{" "}
                    <span className="text-slate-400 font-normal mx-1">
                      {dict.match.vs}
                    </span>{" "}
                    {teamB.name}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/scorer/${match.id}`}
                      className={cn(
                        buttonVariants({ size: "sm" }),
                        "min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold px-3.5 gap-1.5"
                      )}
                    >
                      <Radio className="size-3.5" />
                      <span>{dict.liveCenter.openScorerBtn}</span>
                    </Link>

                    <Link
                      href={`/organizer/tournaments/${tournamentId}/matches/${match.id}/result`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "min-h-[44px] rounded-xl text-xs font-semibold border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 gap-1.5"
                      )}
                    >
                      <Zap className="size-3.5 text-slate-500" />
                      <span>{dict.liveCenter.quickResultBtn}</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Reused Scorer PIN-Link Manager Modal */}
      {isOwner && showPinManager && (
        <ScorerPinManager
          tournamentId={tournamentId}
          tournamentName={tournamentName}
          matches={playableMatches.map((m) => ({
            id: m.id,
            matchNo: m.matchNo,
            roundName: m.roundName,
            teamAName: m.teamA?.shortName || m.teamA?.name || "",
            teamBName: m.teamB?.shortName || m.teamB?.name || "",
          }))}
          onClose={() => setShowPinManager(false)}
        />
      )}
    </div>
  );
}

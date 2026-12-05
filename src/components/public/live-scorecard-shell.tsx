"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  MapPin,
  Clock,
  Award,
  Printer,
  Radio,
  Target,
  CircleDot,
} from "lucide-react";
import { formatDigits } from "@/lib/i18n/config";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import {
  PublicMatchScorecardData,
  PublicLiveBallDto,
  PublicLiveMatchData,
} from "@/lib/public/public-hub-service";
import { ShareButton } from "@/components/public/share-button";
import { MatchCardButton } from "@/components/cards/match-card-button";
import { ChampionCardButton } from "@/components/cards/champion-card-button";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { InfoHint } from "@/components/ui/info-hint";

interface LiveScorecardShellProps {
  initialData: PublicMatchScorecardData;
  initialLiveOver?: PublicLiveMatchData["liveOver"];
  initialRecentBalls?: PublicLiveBallDto[];
  initialChase?: PublicLiveMatchData["chase"];
  initialCurrentBatters?: PublicLiveMatchData["currentBatters"];
  initialCurrentBowler?: PublicLiveMatchData["currentBowler"];
  initialLastSeq?: number;
  matchId: string;
  isFinalMatch: boolean;
}

export function LiveScorecardShell({
  initialData,
  initialLiveOver,
  initialRecentBalls,
  initialChase,
  initialCurrentBatters,
  initialCurrentBowler,
  initialLastSeq,
  matchId,
  isFinalMatch,
}: LiveScorecardShellProps) {
  const locale = useLocale();
  const dict = useDict();
  const [scorecard, setScorecard] =
    useState<PublicMatchScorecardData>(initialData);
  const [isStaff, setIsStaff] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/public/matches/${matchId}/staff-access`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { isStaff: false }))
      .then((data: { isStaff?: boolean }) => {
        if (!cancelled) setIsStaff(data.isStaff === true);
      })
      .catch(() => {
        if (!cancelled) setIsStaff(false);
      });
    return () => {
      cancelled = true;
    };
  }, [matchId]);
  const [liveOver, setLiveOver] =
    useState<PublicLiveMatchData["liveOver"]>(initialLiveOver ?? null);
  const [recentBalls, setRecentBalls] = useState<PublicLiveBallDto[]>(
    initialRecentBalls ?? []
  );
  const [chase, setChase] = useState<PublicLiveMatchData["chase"]>(
    initialChase ?? null
  );
  const [currentBatters, setCurrentBatters] =
    useState<PublicLiveMatchData["currentBatters"]>(initialCurrentBatters ?? null);
  const [currentBowler, setCurrentBowler] =
    useState<PublicLiveMatchData["currentBowler"]>(initialCurrentBowler ?? null);

  const { tournament, match, innings1, innings2 } = scorecard;
  const isMatchLive = match.status === "LIVE";
  const isMatchFinished =
    match.status === "COMPLETED" ||
    match.status === "WALKOVER" ||
    match.status === "ABANDONED";

  // Polling tracker refs (do not trigger re-renders, accessed only inside async poll callback)
  const lastSeqRef = useRef<number>(initialLastSeq ?? 0);
  const etagRef = useRef<string | null>(null);

  useEffect(() => {
    // If the match is already completed, no need to poll
    if (isMatchFinished) {
      return;
    }

    const BASE_POLL_MS = 3500;
    const MAX_BACKOFF_MS = 30000;

    let timerId: ReturnType<typeof setTimeout> | null = null;
    let isPolling = false;
    let isUnmounted = false;
    let isStopped = false;
    let consecutiveErrors = 0;

    const clearTimer = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    };

    const scheduleNext = () => {
      clearTimer();
      if (isUnmounted || isStopped) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      const delay =
        consecutiveErrors > 0
          ? Math.min(BASE_POLL_MS * Math.pow(2, consecutiveErrors), MAX_BACKOFF_MS)
          : BASE_POLL_MS;
      timerId = setTimeout(() => {
        void poll();
      }, delay);
    };

    const poll = async () => {
      // Zero requests fire when tab is hidden (Page Visibility requirement)
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      if (isPolling || isUnmounted || isStopped) return;
      isPolling = true;
      clearTimer();

      try {
        const url = `/api/public/matches/${matchId}/live?since=${lastSeqRef.current}`;
        const headers: Record<string, string> = {};
        if (etagRef.current) {
          headers["If-None-Match"] = etagRef.current;
        }

        const res = await fetch(url, { headers });

        if (isUnmounted) return;

        // 304 Not Modified: server state has not changed, zero payload transferred
        if (res.status === 304) {
          consecutiveErrors = 0;
          return;
        }

        if (res.ok) {
          consecutiveErrors = 0;
          const incomingEtag = res.headers.get("ETag");
          if (incomingEtag) {
            etagRef.current = incomingEtag;
          }

          const data: PublicLiveMatchData = await res.json();
          if (isUnmounted) return;

          if (data.lastEventSeq > lastSeqRef.current) {
            lastSeqRef.current = data.lastEventSeq;
          }

          setScorecard(data.scorecard);
          if (data.liveOver) setLiveOver(data.liveOver);
          if (data.recentBalls) setRecentBalls(data.recentBalls);
          if (data.chase) setChase(data.chase);
          if (data.currentBatters !== undefined)
            setCurrentBatters(data.currentBatters);
          if (data.currentBowler !== undefined)
            setCurrentBowler(data.currentBowler);

          // If the match just finished, halt further polling
          if (
            data.status === "COMPLETED" ||
            data.status === "WALKOVER" ||
            data.status === "ABANDONED"
          ) {
            isStopped = true;
            clearTimer();
          }
        } else {
          consecutiveErrors += 1;
        }
      } catch {
        // Transient network error; exponential backoff on next tick
        consecutiveErrors += 1;
      } finally {
        isPolling = false;
        scheduleNext();
      }
    };

    const handleVisibilityChange = () => {
      if (typeof document === "undefined") return;

      if (document.visibilityState !== "visible") {
        // Paused immediately when backgrounded
        clearTimer();
      } else {
        // Tab foregrounded: trigger immediate refresh and restart 3.5s polling
        void poll();
      }
    };

    const handleOnline = () => {
      consecutiveErrors = 0;
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void poll();
      }
    };

    // Start 3.5-second polling only if document is visible
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      scheduleNext();
    }

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("online", handleOnline);
    }

    return () => {
      isUnmounted = true;
      isStopped = true;
      clearTimer();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("online", handleOnline);
      }
    };
  }, [matchId, isMatchFinished]);

  const teamAName = match.teamA?.name ?? dict.cards.team1Fallback;
  const teamBName = match.teamB?.name ?? dict.cards.team2Fallback;

  const teamAScore =
    innings1?.battingTeam?.id === match.teamA?.id
      ? innings1?.summary?.formattedScore
      : innings2?.battingTeam?.id === match.teamA?.id
      ? innings2?.summary?.formattedScore
      : null;

  const teamBScore =
    innings1?.battingTeam?.id === match.teamB?.id
      ? innings1?.summary?.formattedScore
      : innings2?.battingTeam?.id === match.teamB?.id
      ? innings2?.summary?.formattedScore
      : null;

  let momStatsSummary: string | null = null;
  if (match.momPlayer) {
    const momBatter = [
      ...(innings1?.batters || []),
      ...(innings2?.batters || []),
    ].find((b) => b.playerId === match.momPlayer?.id);
    const momBowler = [
      ...(innings1?.bowlers || []),
      ...(innings2?.bowlers || []),
    ].find((b) => b.playerId === match.momPlayer?.id);
    const parts: string[] = [];
    if (momBatter && momBatter.runs > 0) {
      parts.push(
        dict.scorecard.momBatterSummary(
          formatDigits(momBatter.ballsFaced, locale),
          formatDigits(momBatter.runs, locale),
          !momBatter.isOut
        )
      );
    }
    if (momBowler && momBowler.ballsBowled > 0) {
      parts.push(
        dict.scorecard.momBowlerSummary(
          formatDigits(momBowler.overs, locale),
          formatDigits(momBowler.wickets, locale),
          formatDigits(momBowler.runsConceded, locale)
        )
      );
    }
    momStatsSummary =
      parts.length > 0 ? parts.join(dict.scorecard.andJoiner) : dict.cards.momDefaultSummary;
  }

  // Display balls: either live over balls, or recent balls fallback
  const displayBalls =
    liveOver && liveOver.balls.length > 0
      ? liveOver.balls
      : recentBalls.length > 0
      ? recentBalls
      : [];

  const matchShareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/m/${match.id}${match.ogVersion ? `?v=${match.ogVersion}` : ""}`
      : `/m/${match.id}${match.ogVersion ? `?v=${match.ogVersion}` : ""}`;

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      {/* 1. Back Bar & Share */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/t/${tournament.slug}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
        >
          <ChevronLeft className="size-4" />
          <span>{tournament.name}</span>
        </Link>

        <div className="flex items-center gap-2">
          {isStaff && (
            <Link
              href={`/organizer/tournaments/${tournament.id}/print-sheet?matchId=${match.id}`}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "h-8 text-xs font-semibold gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-100"
              )}
            >
              <Printer className="size-3.5" />
              <span className="hidden sm:inline">{dict.scorecard.scoresheetBtn}</span>
            </Link>
          )}
          <MatchCardButton
            tournament={tournament}
            match={match}
            teamAScore={teamAScore}
            teamBScore={teamBScore}
            momStatsSummary={momStatsSummary}
            variant="compact"
          />
          <ShareButton
            title={`${teamAName} ${dict.cards.vs} ${teamBName} (${match.roundName})`}
            text={
              match.resultText ??
              dict.scorecard.shareMatchText(teamAName, teamBName)
            }
            url={matchShareUrl}
            variant="compact"
            tournamentId={tournament.id}
            matchId={match.id}
          />
        </div>
      </div>

      {/* Champion Banner if final match is completed with a winner */}
      {isFinalMatch && match.winnerTeam && (
        <ChampionCardButton
          tournament={tournament}
          championTeamName={match.winnerTeam.name}
          runnerUpTeamName={
            match.winnerTeam.id === match.teamA?.id
              ? match.teamB?.name
              : match.teamA?.name
          }
          finalMatchResult={match.resultText}
        />
      )}

      {/* 2. Match Header Hero */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        {/* Match Round & Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-foreground">
              {dict.publicHub.matchNoPrefix} {formatDigits(match.matchNo, locale)}
            </span>
            <span>•</span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              {match.roundName}
            </span>

            {/* Live Indicator Pill */}
            {isMatchLive && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 text-[11px] font-black border border-rose-300 animate-pulse ml-1">
                <span className="size-1.5 rounded-full bg-rose-600 animate-ping inline-block" />
                <Radio className="size-3" />
                <span>{dict.scorecard.liveBadge}</span>
              </span>
            )}
            {isMatchLive && (
              <InfoHint
                label={dict.scorecard.liveUpdateInfoLabel}
                content={dict.scorecard.liveUpdateInfoContent}
              />
            )}
          </div>

          <div className="flex items-center gap-3">
            {match.groundName && (
              <span className="flex items-center gap-1">
                <MapPin className="size-3 text-muted-foreground" />
                <span>{match.groundName}</span>
              </span>
            )}
            {match.formattedDateTime && (
              <span className="flex items-center gap-1">
                <Clock className="size-3 text-muted-foreground" />
                <span>{match.formattedDateTime}</span>
              </span>
            )}
          </div>
        </div>

        {/* Team Matchup Banner */}
        <div className="grid grid-cols-2 gap-4 items-center py-2">
          {/* Team A */}
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className="size-3 rounded-full shrink-0"
                style={{
                  backgroundColor: match.teamA?.themeColor || "#16a34a",
                }}
              />
              <h2
                className={`text-base sm:text-lg truncate ${
                  match.winnerTeam?.id === match.teamA?.id
                    ? "font-extrabold text-foreground"
                    : "font-semibold text-muted-foreground"
                }`}
              >
                {teamAName}
              </h2>
            </div>
            {teamAScore && (
              <div className="text-xl sm:text-2xl font-black text-foreground">
                {teamAScore}
              </div>
            )}
          </div>

          {/* Team B */}
          <div className="space-y-1 text-right">
            <div className="flex items-center justify-end gap-2">
              <h2
                className={`text-base sm:text-lg truncate ${
                  match.winnerTeam?.id === match.teamB?.id
                    ? "font-extrabold text-foreground"
                    : "font-semibold text-muted-foreground"
                }`}
              >
                {teamBName}
              </h2>
              <span
                className="size-3 rounded-full shrink-0"
                style={{
                  backgroundColor: match.teamB?.themeColor || "#2563eb",
                }}
              />
            </div>
            {teamBScore && (
              <div className="text-xl sm:text-2xl font-black text-foreground">
                {teamBScore}
              </div>
            )}
          </div>
        </div>

        {/* Result Highlight */}
        {match.resultText && (
          <div className="pt-3 border-t border-border/80 text-center">
            <div className="inline-block px-4 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-extrabold text-sm border border-emerald-500/20">
              {match.resultText}
            </div>
          </div>
        )}
      </div>

      {/* 3. Live Spotlight: Over ball-by-ball pills, crease, and chase banner (when match is LIVE or has active balls) */}
      {(isMatchLive || displayBalls.length > 0 || chase) && (
        <div className="bg-gradient-to-br from-slate-900 to-slate-950 text-white border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-emerald-400 animate-ping inline-block" />
              <span className="text-xs font-black tracking-wider text-emerald-400 uppercase">
                {isMatchLive ? dict.publicHub.liveIndicator : dict.publicHub.recentBalls}
              </span>
            </div>
            {liveOver && (
              <span className="text-xs font-semibold text-slate-400">
                {dict.publicHub.thisOver}: {formatDigits(liveOver.overNo + 1, locale)}
              </span>
            )}
          </div>

          {/* Ball-by-ball pills */}
          {displayBalls.length > 0 ? (
            <div className="flex items-center gap-2 overflow-x-auto py-1">
              {displayBalls.map((b) => (
                <span
                  key={`${b.sequenceNo}-${b.overNo}-${b.ballInOver}`}
                  className={cn(
                    "inline-flex items-center justify-center min-w-[34px] h-8 px-2.5 rounded-full text-xs font-black border shrink-0 transition-transform",
                    b.isWicket
                      ? "bg-rose-600 text-white border-rose-500 shadow-rose-900/50 shadow-xs"
                      : b.isBoundary
                      ? "bg-emerald-600 text-white border-emerald-500 shadow-emerald-900/50 shadow-xs"
                      : b.isExtra
                      ? "bg-amber-400 text-slate-950 border-amber-300"
                      : "bg-slate-800 text-slate-100 border-slate-700"
                  )}
                >
                  {formatDigits(b.label, locale)}
                </span>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-400 italic">
              {dict.publicHub.noBallsYet}
            </div>
          )}

          {/* Active Crease info (Striker & Bowler) */}
          {(currentBatters || currentBowler) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80 text-xs">
              {currentBatters && (
                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400">
                    {dict.publicHub.currentBatters}
                  </span>
                  <div className="space-y-0.5">
                    {currentBatters.striker && (
                      <div className="flex items-center justify-between text-slate-200">
                        <span className="font-bold flex items-center gap-1">
                          <CircleDot className="size-3 text-emerald-400" />
                          <span>{currentBatters.striker.name} *</span>
                        </span>
                        <span className="font-mono text-slate-300">
                          {formatDigits(currentBatters.striker.runs, locale)} (
                          {formatDigits(currentBatters.striker.balls, locale)})
                        </span>
                      </div>
                    )}
                    {currentBatters.nonStriker && (
                      <div className="flex items-center justify-between text-slate-400">
                        <span>{currentBatters.nonStriker.name}</span>
                        <span className="font-mono">
                          {formatDigits(currentBatters.nonStriker.runs, locale)} (
                          {formatDigits(currentBatters.nonStriker.balls, locale)})
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {currentBowler && (
                <div className="space-y-1 sm:border-l sm:border-slate-800 sm:pl-3">
                  <span className="text-[10px] uppercase font-bold text-slate-400">
                    {dict.publicHub.currentBowler}
                  </span>
                  <div className="flex items-center justify-between text-slate-200">
                    <span className="font-bold">{currentBowler.name}</span>
                    <span className="font-mono text-slate-300">
                      {formatDigits(currentBowler.overs, locale)} {dict.match.oversUnit} •{" "}
                      {formatDigits(currentBowler.wickets, locale)}/
                      {formatDigits(currentBowler.runsConceded, locale)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2nd Innings Target / Chase Status */}
          {chase && (
            <div className="bg-slate-800/60 border border-slate-700/60 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <Target className="size-4 text-emerald-400" />
                <span>
                  {dict.publicHub.target}:{" "}
                  <strong className="text-white text-sm">
                    {formatDigits(chase.target, locale)}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-300">
                <span>
                  {dict.publicHub.needRuns}{" "}
                  <strong className="text-emerald-400 font-extrabold">
                    {formatDigits(chase.ballsRemaining, locale)}
                  </strong>{" "}
                  {dict.publicHub.inBalls}{" "}
                  <strong className="text-white font-extrabold">
                    {formatDigits(chase.requiredRuns, locale)}
                  </strong>{" "}
                  {dict.publicHub.runs}
                </span>
                {chase.requiredRunRate !== null && (
                  <span className="ml-1 text-slate-400 text-[11px]">
                    ({dict.publicHub.rrr}:{" "}
                    {formatDigits(chase.requiredRunRate.toFixed(2), locale)})
                  </span>
                )}
                <InfoHint
                  label={`${dict.publicHub.target} & ${dict.publicHub.rrr}`}
                  content={`${dict.publicHub.target}: ${formatDigits(chase.target, locale)} ${dict.match.runsUnit}. ${dict.publicHub.rrr}: ${formatDigits(chase.requiredRunRate?.toFixed(2) ?? "—", locale)}`}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. Man of the Match Spotlight (if awarded) */}
      {match.momPlayer && (
        <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/30 rounded-2xl p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-full bg-amber-500 text-white font-bold flex items-center justify-center text-xl shadow-xs">
              <Award className="size-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300">
                  {dict.publicHub.momAward}
                </span>
                {match.momPlayer.khelaghorId && (
                  <span className="text-xs text-muted-foreground font-mono">
                    {match.momPlayer.khelaghorId}
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold text-foreground mt-0.5">
                {match.momPlayer.name}
              </h3>
            </div>
          </div>
        </div>
      )}

      {/* 5. Innings 1 Breakdown */}
      {innings1 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs space-y-4 p-5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <span className="text-xs font-semibold text-muted-foreground">
                {dict.publicHub.innings1}
              </span>
              <h3 className="font-extrabold text-base text-foreground">
                {innings1.battingTeam?.name}
              </h3>
            </div>
            <div className="text-right">
              <span className="text-lg font-black text-foreground">
                {innings1.summary?.formattedScore}
              </span>
            </div>
          </div>

          {/* Batting Card */}
          {innings1.batters.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                {dict.publicHub.battingCard}
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3">{dict.leaderboard.player}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.runs}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.ballsFaced}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.fours}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.sixes}</th>
                      <th className="py-2 px-3 text-right">{dict.leaderboard.strikeRate}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {innings1.batters.map((b) => (
                      <tr key={b.playerId} className="hover:bg-muted/30">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-foreground">
                            {b.playerName} {!b.isOut && "*"}
                          </div>
                          {b.dismissalText && (
                            <div className="text-[10px] text-muted-foreground">
                              {b.dismissalText}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-foreground text-sm">
                          {b.formattedRuns}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedBallsFaced}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedFours}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedSixes}
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground font-mono">
                          {b.formattedStrikeRate}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Bowling Card */}
          {innings1.bowlers.length > 0 && (
            <div className="space-y-2 pt-2">
              <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                {dict.publicHub.bowlingCard}
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3">{dict.leaderboard.player}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.overs}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.maidens}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.runsConceded}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.wickets}</th>
                      <th className="py-2 px-3 text-right">{dict.leaderboard.economy}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {innings1.bowlers.map((b) => (
                      <tr key={b.playerId} className="hover:bg-muted/30">
                        <td className="py-2.5 px-3 font-bold text-foreground">
                          {b.playerName}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedOvers}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedMaidens}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedRunsConceded}
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-foreground text-sm">
                          {b.formattedWickets}
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground font-mono">
                          {b.formattedEconomy}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 6. Innings 2 Breakdown */}
      {innings2 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs space-y-4 p-5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <span className="text-xs font-semibold text-muted-foreground">
                {dict.publicHub.innings2}
              </span>
              <h3 className="font-extrabold text-base text-foreground">
                {innings2.battingTeam?.name}
              </h3>
            </div>
            <div className="text-right">
              <span className="text-lg font-black text-foreground">
                {innings2.summary?.formattedScore}
              </span>
            </div>
          </div>

          {/* Batting Card */}
          {innings2.batters.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                {dict.publicHub.battingCard}
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3">{dict.leaderboard.player}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.runs}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.ballsFaced}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.fours}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.sixes}</th>
                      <th className="py-2 px-3 text-right">{dict.leaderboard.strikeRate}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {innings2.batters.map((b) => (
                      <tr key={b.playerId} className="hover:bg-muted/30">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-foreground">
                            {b.playerName} {!b.isOut && "*"}
                          </div>
                          {b.dismissalText && (
                            <div className="text-[10px] text-muted-foreground">
                              {b.dismissalText}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-foreground text-sm">
                          {b.formattedRuns}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedBallsFaced}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedFours}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedSixes}
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground font-mono">
                          {b.formattedStrikeRate}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Bowling Card */}
          {innings2.bowlers.length > 0 && (
            <div className="space-y-2 pt-2">
              <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                {dict.publicHub.bowlingCard}
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3">{dict.leaderboard.player}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.overs}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.maidens}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.runsConceded}</th>
                      <th className="py-2 px-2 text-right">{dict.leaderboard.wickets}</th>
                      <th className="py-2 px-3 text-right">{dict.leaderboard.economy}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {innings2.bowlers.map((b) => (
                      <tr key={b.playerId} className="hover:bg-muted/30">
                        <td className="py-2.5 px-3 font-bold text-foreground">
                          {b.playerName}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedOvers}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedMaidens}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedRunsConceded}
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-foreground text-sm">
                          {b.formattedWickets}
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground font-mono">
                          {b.formattedEconomy}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7. Footer Return and Share Prompt */}
      <div className="pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4">
        <Link
          href={`/t/${tournament.slug}`}
          className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
        >
          <ChevronLeft className="size-4" />
          <span>{dict.publicHub.backToTournament}</span>
        </Link>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <MatchCardButton
            tournament={tournament}
            match={match}
            teamAScore={teamAScore}
            teamBScore={teamBScore}
            momStatsSummary={momStatsSummary}
            variant="outline"
            className="flex-1 sm:flex-none"
          />
          <ShareButton
            title={`${teamAName} ${dict.cards.vs} ${teamBName} (${match.roundName})`}
            text={
              match.resultText ??
              dict.scorecard.shareMatchText(teamAName, teamBName)
            }
            url={matchShareUrl}
            variant="outline"
            tournamentId={tournament.id}
            matchId={match.id}
            className="flex-1 sm:flex-none"
          />
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { useDict } from "@/components/i18n/locale-provider";
import {
  TournamentLeaderboards,
  RunScorerEntry,
  WicketTakerEntry,
  SixesEntry,
  MomEntry,
} from "@/lib/leaderboard/leaderboard-service";
import { Trophy, Flame, Zap, Award, Shield } from "lucide-react";
import { InfoHint } from "@/components/ui/info-hint";

interface LeaderboardViewProps {
  leaderboards: TournamentLeaderboards;
  tournamentName?: string;
}

type LeaderboardTab = "RUNS" | "WICKETS" | "SIXES" | "MOM";

export function LeaderboardView({
  leaderboards,
}: LeaderboardViewProps) {
  const dict = useDict();
  const [activeTab, setActiveTab] = useState<LeaderboardTab>("RUNS");

  const { topRuns, topWickets, mostSixes, mostMom } = leaderboards;

  const totalEntries =
    topRuns.length + topWickets.length + mostSixes.length + mostMom.length;

  if (totalEntries === 0) {
    return (
      <div className="bg-card border border-border rounded-xl p-8 text-center space-y-3">
        <div className="size-12 rounded-full bg-muted flex items-center justify-center mx-auto text-muted-foreground">
          <Trophy className="size-6" />
        </div>
        <h3 className="font-bold text-base text-foreground">
          {dict.leaderboard.title}
        </h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          {dict.leaderboard.emptyState}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Category Pills Navigation */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("RUNS")}
          className={`flex items-center justify-between p-3 rounded-2xl border text-left transition-all min-h-[48px] ${
            activeTab === "RUNS"
              ? "bg-amber-500/10 border-amber-500 text-amber-700 dark:text-amber-400 font-bold shadow-xs"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 text-muted-foreground"
          }`}
        >
          <div className="flex items-center gap-2">
            <Zap className="size-4 text-amber-500" />
            <span className="text-sm">{dict.leaderboard.topRuns}</span>
          </div>
          <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 font-semibold">
            {topRuns[0]?.formattedRuns ?? "০"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("WICKETS")}
          className={`flex items-center justify-between p-3 rounded-2xl border text-left transition-all min-h-[48px] ${
            activeTab === "WICKETS"
              ? "bg-purple-500/10 border-purple-500 text-purple-700 dark:text-purple-400 font-bold shadow-xs"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 text-muted-foreground"
          }`}
        >
          <div className="flex items-center gap-2">
            <Shield className="size-4 text-purple-500" />
            <span className="text-sm">{dict.leaderboard.topWickets}</span>
          </div>
          <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-800 dark:text-purple-300 font-semibold">
            {topWickets[0]?.formattedWickets ?? "০"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("SIXES")}
          className={`flex items-center justify-between p-3 rounded-2xl border text-left transition-all min-h-[48px] ${
            activeTab === "SIXES"
              ? "bg-rose-500/10 border-rose-500 text-rose-700 dark:text-rose-400 font-bold shadow-xs"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 text-muted-foreground"
          }`}
        >
          <div className="flex items-center gap-2">
            <Flame className="size-4 text-rose-500" />
            <span className="text-sm">{dict.leaderboard.mostSixes}</span>
          </div>
          <span className="text-xs px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-800 dark:text-rose-300 font-semibold">
            {mostSixes[0]?.formattedSixes ?? "০"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("MOM")}
          className={`flex items-center justify-between p-3 rounded-2xl border text-left transition-all min-h-[48px] ${
            activeTab === "MOM"
              ? "bg-emerald-500/10 border-emerald-500 text-emerald-700 dark:text-emerald-400 font-bold shadow-xs"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 text-muted-foreground"
          }`}
        >
          <div className="flex items-center gap-2">
            <Award className="size-4 text-emerald-500" />
            <span className="text-sm">{dict.leaderboard.mostMom}</span>
          </div>
          <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-semibold">
            {mostMom[0]?.formattedMomCount ?? "০"}
          </span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === "RUNS" && <RunsTable topRuns={topRuns} />}
      {activeTab === "WICKETS" && <WicketsTable topWickets={topWickets} />}
      {activeTab === "SIXES" && <SixesTable mostSixes={mostSixes} />}
      {activeTab === "MOM" && <MomTable mostMom={mostMom} />}
    </div>
  );
}

// 1. Top Runs Component
function RunsTable({ topRuns }: { topRuns: RunScorerEntry[] }) {
  const dict = useDict();
  if (topRuns.length === 0) {
    return <EmptyCategoryMessage label={dict.leaderboard.topRuns} />;
  }

  return (
    <div className="space-y-4">
      {/* Top 1 Leader Spotlight */}
      {topRuns[0] && (
        <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/30 rounded-2xl p-4 sm:p-5 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-amber-500 text-white font-bold flex items-center justify-center text-lg shadow-sm">
              🥇
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300">
                  {dict.leaderboard.orangeCapBadge}
                </span>
                {topRuns[0].khelaghorId && (
                  <span className="text-xs text-muted-foreground">
                    {topRuns[0].khelaghorId}
                  </span>
                )}
                {topRuns[0].hasPartialStats && (
                  <span
                    className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-muted/80 text-muted-foreground border border-border shrink-0"
                    title={dict.leaderboard.partialTooltip}
                  >
                    * {dict.leaderboard.partialBadge}
                  </span>
                )}
              </div>
              <h4 className="font-bold text-base text-foreground mt-0.5">
                {topRuns[0].playerName}
              </h4>
              <p className="text-xs text-muted-foreground">
                {topRuns[0].teamName}
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-extrabold text-amber-600 dark:text-amber-400">
              {topRuns[0].formattedRuns}
            </div>
            <div className="text-xs text-muted-foreground font-medium">
              {dict.leaderboard.runs} ({topRuns[0].formattedInnings} {dict.leaderboard.innings})
            </div>
          </div>
        </div>
      )}

      {/* Full Leaderboard List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 shadow-xs">
        {topRuns.map((player) => (
          <div
            key={player.playerId}
            className="p-3.5 sm:p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-7 text-center font-bold text-sm ${
                  player.rank === 1
                    ? "text-amber-600 dark:text-amber-400 text-base"
                    : player.rank === 2
                    ? "text-slate-500 text-base"
                    : player.rank === 3
                    ? "text-amber-700 text-base"
                    : "text-muted-foreground"
                }`}
              >
                {player.formattedRank}
              </span>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground truncate">
                    {player.playerName}
                  </span>
                  {player.khelaghorId && (
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {player.khelaghorId}
                    </span>
                  )}
                  {player.hasPartialStats && (
                    <span
                      className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-muted/80 text-muted-foreground border border-border shrink-0"
                      title={dict.leaderboard.partialTooltip}
                    >
                      * {dict.leaderboard.partialBadge}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                  <span className="truncate">{player.teamName}</span>
                  <span>•</span>
                  <span>
                    {dict.leaderboard.highScore}: {player.formattedHighScore}
                  </span>
                  <span>•</span>
                  <span>
                    {dict.leaderboard.strikeRate}: {player.formattedStrikeRate}
                  </span>
                </div>
              </div>
            </div>

            <div className="text-right shrink-0 pl-3">
              <div className="font-extrabold text-lg text-foreground">
                {player.formattedRuns}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {player.formattedSixes} {dict.leaderboard.sixesShort} • {player.formattedFours} {dict.leaderboard.fours}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Partial Stats Footnote */}
      {topRuns.some((p) => p.hasPartialStats) && (
        <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-muted-foreground">
          <span className="font-bold text-amber-500">*</span>
          <span className="font-semibold text-foreground">{dict.leaderboard.partialBadge}</span>
          <InfoHint
            label={dict.leaderboard.partialBadge}
            content={dict.leaderboard.partialFootnote}
          />
        </div>
      )}
    </div>
  );
}

// 2. Top Wickets Component
function WicketsTable({ topWickets }: { topWickets: WicketTakerEntry[] }) {
  const dict = useDict();
  if (topWickets.length === 0) {
    return <EmptyCategoryMessage label={dict.leaderboard.topWickets} />;
  }

  return (
    <div className="space-y-4">
      {/* Top 1 Leader Spotlight */}
      {topWickets[0] && (
        <div className="bg-gradient-to-r from-purple-500/10 via-purple-500/5 to-transparent border border-purple-500/30 rounded-2xl p-4 sm:p-5 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-purple-600 text-white font-bold flex items-center justify-center text-lg shadow-sm">
              🥇
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-800 dark:text-purple-300">
                  {dict.leaderboard.purpleCapBadge}
                </span>
                {topWickets[0].khelaghorId && (
                  <span className="text-xs text-muted-foreground">
                    {topWickets[0].khelaghorId}
                  </span>
                )}
                {topWickets[0].hasPartialStats && (
                  <span
                    className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-muted/80 text-muted-foreground border border-border shrink-0"
                    title={dict.leaderboard.partialTooltip}
                  >
                    * {dict.leaderboard.partialBadge}
                  </span>
                )}
              </div>
              <h4 className="font-bold text-base text-foreground mt-0.5">
                {topWickets[0].playerName}
              </h4>
              <p className="text-xs text-muted-foreground">
                {topWickets[0].teamName}
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-extrabold text-purple-600 dark:text-purple-400">
              {topWickets[0].formattedWickets}
            </div>
            <div className="text-xs text-muted-foreground font-medium">
              {dict.leaderboard.wickets} ({topWickets[0].formattedOvers} {dict.leaderboard.overs})
            </div>
          </div>
        </div>
      )}

      {/* Full Leaderboard List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 shadow-xs">
        {topWickets.map((player) => (
          <div
            key={player.playerId}
            className="p-3.5 sm:p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-7 text-center font-bold text-sm ${
                  player.rank === 1
                    ? "text-purple-600 dark:text-purple-400 text-base"
                    : player.rank === 2
                    ? "text-slate-500 text-base"
                    : player.rank === 3
                    ? "text-amber-700 text-base"
                    : "text-muted-foreground"
                }`}
              >
                {player.formattedRank}
              </span>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground truncate">
                    {player.playerName}
                  </span>
                  {player.khelaghorId && (
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {player.khelaghorId}
                    </span>
                  )}
                  {player.hasPartialStats && (
                    <span
                      className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-muted/80 text-muted-foreground border border-border shrink-0"
                      title={dict.leaderboard.partialTooltip}
                    >
                      * {dict.leaderboard.partialBadge}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                  <span className="truncate">{player.teamName}</span>
                  <span>•</span>
                  <span>
                    {dict.leaderboard.overs}: {player.formattedOvers}
                  </span>
                  <span>•</span>
                  <span>
                    {dict.leaderboard.economy}: {player.formattedEconomy}
                  </span>
                  <span>•</span>
                  <span>
                    {dict.leaderboard.bestBowling}: {player.formattedBestBowling}
                  </span>
                </div>
              </div>
            </div>

            <div className="text-right shrink-0 pl-3">
              <div className="font-extrabold text-lg text-foreground">
                {player.formattedWickets}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {player.formattedRunsConceded} {dict.leaderboard.runsShort}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Partial Stats Footnote */}
      {topWickets.some((p) => p.hasPartialStats) && (
        <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-muted-foreground">
          <span className="font-bold text-amber-500">*</span>
          <span className="font-semibold text-foreground">{dict.leaderboard.partialBadge}</span>
          <InfoHint
            label={dict.leaderboard.partialBadge}
            content={dict.leaderboard.partialFootnote}
          />
        </div>
      )}
    </div>
  );
}

// 3. Most Sixes Component
function SixesTable({ mostSixes }: { mostSixes: SixesEntry[] }) {
  const dict = useDict();
  if (mostSixes.length === 0) {
    return <EmptyCategoryMessage label={dict.leaderboard.mostSixes} />;
  }

  return (
    <div className="space-y-4">
      {/* Top 1 Leader Spotlight */}
      {mostSixes[0] && (
        <div className="bg-gradient-to-r from-rose-500/10 via-rose-500/5 to-transparent border border-rose-500/30 rounded-2xl p-4 sm:p-5 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-rose-600 text-white font-bold flex items-center justify-center text-lg shadow-sm">
              🥇
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-800 dark:text-rose-300">
                  {dict.leaderboard.sixesBadge}
                </span>
                {mostSixes[0].khelaghorId && (
                  <span className="text-xs text-muted-foreground">
                    {mostSixes[0].khelaghorId}
                  </span>
                )}
                {mostSixes[0].hasPartialStats && (
                  <span
                    className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-muted/80 text-muted-foreground border border-border shrink-0"
                    title={dict.leaderboard.partialTooltip}
                  >
                    * {dict.leaderboard.partialBadge}
                  </span>
                )}
              </div>
              <h4 className="font-bold text-base text-foreground mt-0.5">
                {mostSixes[0].playerName}
              </h4>
              <p className="text-xs text-muted-foreground">
                {mostSixes[0].teamName}
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-extrabold text-rose-600 dark:text-rose-400">
              {mostSixes[0].formattedSixes}
            </div>
            <div className="text-xs text-muted-foreground font-medium">
              {dict.leaderboard.sixes} ({mostSixes[0].formattedRuns} {dict.leaderboard.runs})
            </div>
          </div>
        </div>
      )}

      {/* Full Leaderboard List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 shadow-xs">
        {mostSixes.map((player) => (
          <div
            key={player.playerId}
            className="p-3.5 sm:p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-7 text-center font-bold text-sm ${
                  player.rank === 1
                    ? "text-rose-600 dark:text-rose-400 text-base"
                    : player.rank === 2
                    ? "text-slate-500 text-base"
                    : player.rank === 3
                    ? "text-amber-700 text-base"
                    : "text-muted-foreground"
                }`}
              >
                {player.formattedRank}
              </span>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground truncate">
                    {player.playerName}
                  </span>
                  {player.khelaghorId && (
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {player.khelaghorId}
                    </span>
                  )}
                  {player.hasPartialStats && (
                    <span
                      className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-muted/80 text-muted-foreground border border-border shrink-0"
                      title={dict.leaderboard.partialTooltip}
                    >
                      * {dict.leaderboard.partialBadge}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                  <span className="truncate">{player.teamName}</span>
                  <span>•</span>
                  <span>
                    {dict.leaderboard.innings}: {player.formattedInnings}
                  </span>
                  <span>•</span>
                  <span>
                    {dict.leaderboard.runs}: {player.formattedRuns}
                  </span>
                </div>
              </div>
            </div>

            <div className="text-right shrink-0 pl-3">
              <div className="font-extrabold text-lg text-rose-600 dark:text-rose-400">
                {player.formattedSixes}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {dict.leaderboard.sixes}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Partial Stats Footnote */}
      {mostSixes.some((p) => p.hasPartialStats) && (
        <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-muted-foreground">
          <span className="font-bold text-amber-500">*</span>
          <span className="font-semibold text-foreground">{dict.leaderboard.partialBadge}</span>
          <InfoHint
            label={dict.leaderboard.partialBadge}
            content={dict.leaderboard.partialFootnote}
          />
        </div>
      )}
    </div>
  );
}

// 4. Most Man of the Match Component
function MomTable({ mostMom }: { mostMom: MomEntry[] }) {
  const dict = useDict();
  if (mostMom.length === 0) {
    return <EmptyCategoryMessage label={dict.leaderboard.mostMom} />;
  }

  return (
    <div className="space-y-4">
      {/* Top 1 Leader Spotlight */}
      {mostMom[0] && (
        <div className="bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent border border-emerald-500/30 rounded-2xl p-4 sm:p-5 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-lg shadow-sm">
              🥇
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-800 dark:text-emerald-300">
                  {dict.leaderboard.momBadge}
                </span>
                {mostMom[0].khelaghorId && (
                  <span className="text-xs text-muted-foreground">
                    {mostMom[0].khelaghorId}
                  </span>
                )}
                {mostMom[0].hasPartialStats && (
                  <span
                    className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-muted/80 text-muted-foreground border border-border shrink-0"
                    title={dict.leaderboard.partialTooltip}
                  >
                    * {dict.leaderboard.partialBadge}
                  </span>
                )}
              </div>
              <h4 className="font-bold text-base text-foreground mt-0.5">
                {mostMom[0].playerName}
              </h4>
              <p className="text-xs text-muted-foreground">
                {mostMom[0].teamName}
              </p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {mostMom[0].formattedMomCount}
            </div>
            <div className="text-xs text-muted-foreground font-medium">
              {dict.leaderboard.momCount} ({mostMom[0].formattedMatchesPlayed} {dict.leaderboard.matchesPlayed})
            </div>
          </div>
        </div>
      )}

      {/* Full Leaderboard List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 shadow-xs">
        {mostMom.map((player) => (
          <div
            key={player.playerId}
            className="p-3.5 sm:p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-7 text-center font-bold text-sm ${
                  player.rank === 1
                    ? "text-emerald-600 dark:text-emerald-400 text-base"
                    : player.rank === 2
                    ? "text-slate-500 text-base"
                    : player.rank === 3
                    ? "text-amber-700 text-base"
                    : "text-muted-foreground"
                }`}
              >
                {player.formattedRank}
              </span>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground truncate">
                    {player.playerName}
                  </span>
                  {player.khelaghorId && (
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {player.khelaghorId}
                    </span>
                  )}
                  {player.hasPartialStats && (
                    <span
                      className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-muted/80 text-muted-foreground border border-border shrink-0"
                      title={dict.leaderboard.partialTooltip}
                    >
                      * {dict.leaderboard.partialBadge}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                  <span className="truncate">{player.teamName}</span>
                  <span>•</span>
                  <span>
                    {dict.leaderboard.matchesPlayed}: {player.formattedMatchesPlayed}
                  </span>
                  {player.totalImpactPoints > 0 && (
                    <>
                      <span>•</span>
                      <span>
                        {dict.leaderboard.impactPoints}: {player.formattedTotalImpactPoints}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="text-right shrink-0 pl-3">
              <div className="font-extrabold text-lg text-emerald-600 dark:text-emerald-400">
                {player.formattedMomCount}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {dict.leaderboard.momShort}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Partial Stats Footnote */}
      {mostMom.some((p) => p.hasPartialStats) && (
        <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-muted-foreground">
          <span className="font-bold text-amber-500">*</span>
          <span className="font-semibold text-foreground">{dict.leaderboard.partialBadge}</span>
          <InfoHint
            label={dict.leaderboard.partialBadge}
            content={dict.leaderboard.partialFootnote}
          />
        </div>
      )}
    </div>
  );
}

function EmptyCategoryMessage({ label }: { label: string }) {
  const dict = useDict();
  return (
    <div className="bg-card border border-border rounded-xl p-8 text-center space-y-2">
      <p className="text-sm font-semibold text-foreground">{label}</p>
      <p className="text-xs text-muted-foreground">
        {dict.leaderboard.emptyCategory}
      </p>
    </div>
  );
}

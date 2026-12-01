"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { formatDigits } from "@/lib/i18n/config";
import {
  GitMerge,
  Search,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ArrowLeft,
  ShieldAlert,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  PlayerSearchItem,
  MergeResultSummary,
} from "@/lib/player/player-merge-service";

interface PlayerMergeViewProps {
  tournamentId: string;
  tournamentName: string;
  initialPrimaryPlayer?: PlayerSearchItem | null;
  initialDuplicatePlayer?: PlayerSearchItem | null;
}

export function PlayerMergeView({
  tournamentId,
  tournamentName,
  initialPrimaryPlayer = null,
  initialDuplicatePlayer = null,
}: PlayerMergeViewProps) {
  const dict = useDict();
  const locale = useLocale();
  const [primaryPlayer, setPrimaryPlayer] = useState<PlayerSearchItem | null>(
    initialPrimaryPlayer
  );
  const [duplicatePlayer, setDuplicatePlayer] = useState<PlayerSearchItem | null>(
    initialDuplicatePlayer
  );

  const [searchTarget, setSearchTarget] = useState<"PRIMARY" | "DUPLICATE">("PRIMARY");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<PlayerSearchItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [isMerging, setIsMerging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mergeResult, setMergeResult] = useState<MergeResultSummary | null>(null);

  // Live search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed || trimmed.length < 2) {
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(
          `/api/tournaments/${tournamentId}/players/merge?q=${encodeURIComponent(
            trimmed
          )}`
        );
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.players || []);
        }
      } catch (err) {
        console.error("Search error:", err);
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, tournamentId]);

  const displayedSearchResults =
    searchQuery.trim().length >= 2 ? searchResults : [];

  const handleSelectPlayer = (player: PlayerSearchItem) => {
    if (searchTarget === "PRIMARY") {
      if (duplicatePlayer?.id === player.id) {
        setErrorMessage(dict.playerMerge.samePlayerError);
        return;
      }
      setPrimaryPlayer(player);
      setErrorMessage(null);
    } else {
      if (primaryPlayer?.id === player.id) {
        setErrorMessage(dict.playerMerge.samePlayerError);
        return;
      }
      setDuplicatePlayer(player);
      setErrorMessage(null);
    }
    setSearchQuery("");
    setSearchResults([]);
  };

  const handleExecuteMerge = async () => {
    if (!primaryPlayer || !duplicatePlayer) return;
    if (primaryPlayer.id === duplicatePlayer.id) {
      setErrorMessage(dict.playerMerge.samePlayerError);
      return;
    }

    setIsMerging(true);
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/tournaments/${tournamentId}/players/merge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          primaryPlayerId: primaryPlayer.id,
          duplicatePlayerId: duplicatePlayer.id,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || dict.common.error);
      } else {
        setMergeResult(data);
      }
    } catch {
      setErrorMessage(dict.common.error);
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/50 dark:bg-slate-950 px-3 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Top Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <Link
            href={`/organizer/tournaments/${tournamentId}`}
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "min-h-[44px] rounded-xl gap-1.5 text-xs sm:text-sm text-muted-foreground hover:text-foreground px-3"
            )}
          >
            <ArrowLeft className="size-4" />
            <span>{tournamentName}</span>
          </Link>
          <Badge variant="outline" className="border-emerald-300 text-emerald-800 bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:bg-emerald-950/40">
            {dict.playerMerge.pageTitle}
          </Badge>
        </div>

        {/* Page Title & Explanation */}
        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <GitMerge className="size-6 text-emerald-600" />
            <span>{dict.playerMerge.pageTitle}</span>
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            {dict.playerMerge.modalDescription}
          </p>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs sm:text-sm text-destructive font-medium">
            <ShieldAlert className="size-4.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Success View */}
        {mergeResult ? (
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-5 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <CheckCircle2 className="size-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-foreground">
                {dict.playerMerge.successTitle}
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground">
                {dict.playerMerge.successSummary}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 text-left text-xs sm:text-sm space-y-2.5">
              <div className="font-semibold text-emerald-950 dark:text-emerald-200">
                {dict.playerMerge.statsSummary}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs sm:text-sm text-emerald-900 dark:text-emerald-300">
                <div>
                  • {dict.playerMerge.squadsUpdated}:{" "}
                  <strong>
                    {formatDigits(mergeResult.statsPreserved.reassignedSquads, locale)}
                  </strong>
                </div>
                <div>
                  • {dict.playerMerge.lineupsUpdated}:{" "}
                  <strong>
                    {formatDigits(mergeResult.statsPreserved.reassignedLineups, locale)}
                  </strong>
                </div>
                <div>
                  • {dict.playerMerge.statsUpdated}:{" "}
                  <strong>
                    {formatDigits(mergeResult.statsPreserved.reassignedStats, locale)}
                  </strong>
                </div>
                <div>
                  • {dict.playerMerge.momUpdated}:{" "}
                  <strong>
                    {formatDigits(mergeResult.statsPreserved.updatedMomMatches, locale)}
                  </strong>
                </div>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href={`/organizer/tournaments/${tournamentId}`}
                className={cn(
                  buttonVariants(),
                  "w-full sm:w-auto min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 shadow-xs"
                )}
              >
                {dict.common.back}
              </Link>
              <Button
                variant="outline"
                onClick={() => {
                  setMergeResult(null);
                  setPrimaryPlayer(null);
                  setDuplicatePlayer(null);
                }}
                className="w-full sm:w-auto min-h-[44px] rounded-xl border-slate-200 dark:border-slate-800 px-4"
              >
                আরেকটি মার্জ করুন
              </Button>
            </div>
          </div>
        ) : (
          /* Selection & Execution View */
          <div className="space-y-6">
            {/* 2-Column Slot Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Primary Player Card */}
              <div
                className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                  searchTarget === "PRIMARY" && !primaryPlayer
                    ? "border-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/20"
                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                    {dict.playerMerge.primaryPlayerLabel}
                  </span>
                  <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                    {dict.playerMerge.statusActive}
                  </Badge>
                </div>

                {primaryPlayer ? (
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between">
                      <span className="font-bold text-base text-foreground">
                        {primaryPlayer.name}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {primaryPlayer.khelaghorId}
                      </span>
                    </div>
                    {primaryPlayer.area && (
                      <p className="text-xs text-muted-foreground">
                        {primaryPlayer.area}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground pt-1 border-t border-slate-100 dark:border-slate-800">
                      <span>
                        {dict.playerMerge.matchesCount}{" "}
                        <strong>{formatDigits(primaryPlayer.matchesCount, locale)}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        {dict.playerMerge.runsCount}{" "}
                        <strong>{formatDigits(primaryPlayer.totalRuns, locale)}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        {dict.playerMerge.wicketsCount}{" "}
                        <strong>{formatDigits(primaryPlayer.totalWickets, locale)}</strong>
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setPrimaryPlayer(null);
                        setSearchTarget("PRIMARY");
                      }}
                      className="text-xs text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 p-0 h-auto font-medium"
                    >
                      {dict.playerMerge.changeSelection}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3 text-center py-4">
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {dict.playerMerge.primaryPlayerDesc}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSearchTarget("PRIMARY")}
                      className={`min-h-[40px] rounded-xl text-xs w-full font-semibold ${
                        searchTarget === "PRIMARY"
                          ? "border-emerald-600 text-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      {dict.playerMerge.selectPrimaryBtn}
                    </Button>
                  </div>
                )}
              </div>

              {/* Duplicate Player Card */}
              <div
                className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                  searchTarget === "DUPLICATE" && !duplicatePlayer
                    ? "border-amber-500 bg-amber-50/30 dark:bg-amber-950/20"
                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                    {dict.playerMerge.duplicatePlayerLabel}
                  </span>
                  <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                    {dict.playerMerge.statusMerged}
                  </Badge>
                </div>

                {duplicatePlayer ? (
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between">
                      <span className="font-bold text-base text-foreground">
                        {duplicatePlayer.name}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {duplicatePlayer.khelaghorId}
                      </span>
                    </div>
                    {duplicatePlayer.area && (
                      <p className="text-xs text-muted-foreground">
                        {duplicatePlayer.area}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground pt-1 border-t border-slate-100 dark:border-slate-800">
                      <span>
                        {dict.playerMerge.matchesCount}{" "}
                        <strong>{formatDigits(duplicatePlayer.matchesCount, locale)}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        {dict.playerMerge.runsCount}{" "}
                        <strong>{formatDigits(duplicatePlayer.totalRuns, locale)}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        {dict.playerMerge.wicketsCount}{" "}
                        <strong>{formatDigits(duplicatePlayer.totalWickets, locale)}</strong>
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setDuplicatePlayer(null);
                        setSearchTarget("DUPLICATE");
                      }}
                      className="text-xs text-amber-700 hover:text-amber-800 dark:text-amber-400 p-0 h-auto font-medium"
                    >
                      {dict.playerMerge.changeSelection}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3 text-center py-4">
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {dict.playerMerge.duplicatePlayerDesc}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSearchTarget("DUPLICATE")}
                      className={`min-h-[40px] rounded-xl text-xs w-full font-semibold ${
                        searchTarget === "DUPLICATE"
                          ? "border-amber-600 text-amber-800 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300"
                          : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      {dict.playerMerge.selectDuplicateBtn}
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Live Search Drawer */}
            {(!primaryPlayer || !duplicatePlayer) && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
                <div className="flex items-center gap-2">
                  <Search className="size-4 text-muted-foreground" />
                  <Input
                    placeholder={
                      searchTarget === "PRIMARY"
                        ? dict.playerMerge.searchPrimaryPlaceholder
                        : dict.playerMerge.searchDuplicatePlaceholder
                    }
                    value={searchQuery}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setSearchQuery(e.target.value)
                    }
                    className="min-h-[44px] rounded-xl text-xs sm:text-sm"
                  />
                  {isSearching && <RefreshCw className="size-4 animate-spin text-muted-foreground" />}
                </div>

                {displayedSearchResults.length > 0 && (
                  <div className="max-h-60 overflow-y-auto space-y-2 divide-y divide-slate-100 dark:divide-slate-800">
                    {displayedSearchResults.map((player) => {
                      const isAlreadySelected =
                        (searchTarget === "PRIMARY" && duplicatePlayer?.id === player.id) ||
                        (searchTarget === "DUPLICATE" && primaryPlayer?.id === player.id);

                      return (
                        <div
                          key={player.id}
                          className="pt-2 first:pt-0 flex items-center justify-between text-xs sm:text-sm gap-2"
                        >
                          <div className="space-y-0.5">
                            <div className="font-semibold text-foreground flex items-center gap-1.5">
                              <span>{player.name}</span>
                              <span className="font-mono text-xs text-muted-foreground">
                                ({player.khelaghorId})
                              </span>
                            </div>
                            <div className="text-xs text-muted-foreground flex flex-wrap gap-x-2">
                              {player.area && <span>{player.area}</span>}
                              {player.teams.length > 0 && (
                                <span>
                                  {dict.playerMerge.teamLabel}{" "}
                                  {player.teams.map((t) => t.teamName).join(", ")}
                                </span>
                              )}
                            </div>
                          </div>

                          <Button
                            size="sm"
                            disabled={isAlreadySelected}
                            variant={searchTarget === "PRIMARY" ? "default" : "outline"}
                            onClick={() => handleSelectPlayer(player)}
                            className={cn(
                              "min-h-[36px] rounded-lg text-xs px-3 font-semibold",
                              searchTarget === "PRIMARY"
                                ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs"
                                : "border-slate-200 dark:border-slate-700"
                            )}
                          >
                            {isAlreadySelected
                              ? "নির্বাচিত"
                              : searchTarget === "PRIMARY"
                              ? "মূল হিসেবে নিন"
                              : "ডুপ্লিকেট হিসেবে নিন"}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
                {searchQuery.trim().length >= 2 && !isSearching && displayedSearchResults.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-2">
                    {dict.playerMerge.noPlayersFound}
                  </p>
                )}
              </div>
            )}

            {/* Warning Box (Safety Rule: NEVER hide inside InfoHint - keep on-screen) */}
            <div className="rounded-2xl border border-amber-300 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/30 p-4 text-xs sm:text-sm text-amber-950 dark:text-amber-200 space-y-1.5 shadow-xs">
              <div className="flex items-center gap-2 font-bold text-amber-950 dark:text-amber-200">
                <AlertTriangle className="size-4.5 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>{dict.playerMerge.warningTitle}</span>
              </div>
              <p className="leading-relaxed text-amber-900 dark:text-amber-300 text-xs sm:text-sm">
                {dict.playerMerge.warningText}
              </p>
            </div>

            {/* Merge Confirm Action */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <Link
                href={`/organizer/tournaments/${tournamentId}`}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "min-h-[44px] rounded-xl border-slate-200 dark:border-slate-800 font-medium px-4"
                )}
              >
                {dict.playerMerge.cancelBtn}
              </Link>
              <Button
                size="sm"
                onClick={handleExecuteMerge}
                disabled={!primaryPlayer || !duplicatePlayer || isMerging}
                className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold gap-2 px-6 shadow-xs"
              >
                {isMerging ? (
                  <>
                    <RefreshCw className="size-3.5 animate-spin" />
                    <span>{dict.playerMerge.mergingBtn}</span>
                  </>
                ) : (
                  <>
                    <GitMerge className="size-4" />
                    <span>{dict.playerMerge.confirmBtn}</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

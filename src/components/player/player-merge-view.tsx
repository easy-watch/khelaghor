"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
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
        setErrorMessage(bn.playerMerge.samePlayerError);
        return;
      }
      setPrimaryPlayer(player);
      setErrorMessage(null);
    } else {
      if (primaryPlayer?.id === player.id) {
        setErrorMessage(bn.playerMerge.samePlayerError);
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
      setErrorMessage(bn.playerMerge.samePlayerError);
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
        setErrorMessage(data.error || bn.common.error);
      } else {
        setMergeResult(data);
      }
    } catch {
      setErrorMessage(bn.common.error);
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-background to-muted/20 px-3 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Top Navigation */}
        <div className="flex items-center justify-between border-b border-border/80 pb-4">
          <Link
            href={`/organizer/tournaments/${tournamentId}`}
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "gap-1.5 text-xs sm:text-sm text-muted-foreground hover:text-foreground"
            )}
          >
            <ArrowLeft className="size-4" />
            <span>{tournamentName}</span>
          </Link>
          <Badge variant="outline" className="border-emerald-300 text-emerald-800 bg-emerald-50">
            {bn.playerMerge.pageTitle}
          </Badge>
        </div>

        {/* Page Title & Explanation */}
        <div className="space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <GitMerge className="size-6 text-emerald-600" />
            <span>{bn.playerMerge.pageTitle}</span>
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
            {bn.playerMerge.modalDescription}
          </p>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs sm:text-sm text-destructive font-medium">
            <ShieldAlert className="size-4.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Success View */}
        {mergeResult ? (
          <div className="rounded-xl border border-emerald-200 bg-card p-6 shadow-sm space-y-5 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="size-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-foreground">
                {bn.playerMerge.successTitle}
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground">
                {bn.playerMerge.successSummary}
              </p>
            </div>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 text-left text-xs sm:text-sm space-y-2.5">
              <div className="font-semibold text-emerald-950">
                {bn.playerMerge.statsSummary}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs sm:text-sm text-emerald-900">
                <div>
                  • {bn.playerMerge.squadsUpdated}:{" "}
                  <strong>
                    {toBengaliDigits(mergeResult.statsPreserved.reassignedSquads)}
                  </strong>
                </div>
                <div>
                  • {bn.playerMerge.lineupsUpdated}:{" "}
                  <strong>
                    {toBengaliDigits(mergeResult.statsPreserved.reassignedLineups)}
                  </strong>
                </div>
                <div>
                  • {bn.playerMerge.statsUpdated}:{" "}
                  <strong>
                    {toBengaliDigits(mergeResult.statsPreserved.reassignedStats)}
                  </strong>
                </div>
                <div>
                  • {bn.playerMerge.momUpdated}:{" "}
                  <strong>
                    {toBengaliDigits(mergeResult.statsPreserved.updatedMomMatches)}
                  </strong>
                </div>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href={`/organizer/tournaments/${tournamentId}`}
                className={cn(
                  buttonVariants(),
                  "w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
                )}
              >
                {bn.common.back}
              </Link>
              <Button
                variant="outline"
                onClick={() => {
                  setMergeResult(null);
                  setPrimaryPlayer(null);
                  setDuplicatePlayer(null);
                }}
                className="w-full sm:w-auto"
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
                className={`rounded-xl border p-4 space-y-3 transition-colors ${
                  searchTarget === "PRIMARY" && !primaryPlayer
                    ? "border-emerald-500 bg-emerald-50/30"
                    : "border-border bg-card shadow-xs"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
                    {bn.playerMerge.primaryPlayerLabel}
                  </span>
                  <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-800 border-emerald-300">
                    {bn.playerMerge.statusActive}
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
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground pt-1 border-t border-border/60">
                      <span>
                        {bn.playerMerge.matchesCount}{" "}
                        <strong>{toBengaliDigits(primaryPlayer.matchesCount)}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        {bn.playerMerge.runsCount}{" "}
                        <strong>{toBengaliDigits(primaryPlayer.totalRuns)}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        {bn.playerMerge.wicketsCount}{" "}
                        <strong>{toBengaliDigits(primaryPlayer.totalWickets)}</strong>
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setPrimaryPlayer(null);
                        setSearchTarget("PRIMARY");
                      }}
                      className="text-xs text-emerald-700 hover:text-emerald-800 p-0 h-auto font-medium"
                    >
                      {bn.playerMerge.changeSelection}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3 text-center py-4">
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {bn.playerMerge.primaryPlayerDesc}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSearchTarget("PRIMARY")}
                      className={`text-xs w-full ${
                        searchTarget === "PRIMARY"
                          ? "border-emerald-600 text-emerald-800 bg-emerald-50"
                          : ""
                      }`}
                    >
                      {bn.playerMerge.selectPrimaryBtn}
                    </Button>
                  </div>
                )}
              </div>

              {/* Duplicate Player Card */}
              <div
                className={`rounded-xl border p-4 space-y-3 transition-colors ${
                  searchTarget === "DUPLICATE" && !duplicatePlayer
                    ? "border-amber-500 bg-amber-50/30"
                    : "border-border bg-card shadow-xs"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-700 uppercase tracking-wider">
                    {bn.playerMerge.duplicatePlayerLabel}
                  </span>
                  <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-800 border-amber-300">
                    {bn.playerMerge.statusMerged}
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
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground pt-1 border-t border-border/60">
                      <span>
                        {bn.playerMerge.matchesCount}{" "}
                        <strong>{toBengaliDigits(duplicatePlayer.matchesCount)}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        {bn.playerMerge.runsCount}{" "}
                        <strong>{toBengaliDigits(duplicatePlayer.totalRuns)}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        {bn.playerMerge.wicketsCount}{" "}
                        <strong>{toBengaliDigits(duplicatePlayer.totalWickets)}</strong>
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setDuplicatePlayer(null);
                        setSearchTarget("DUPLICATE");
                      }}
                      className="text-xs text-amber-700 hover:text-amber-800 p-0 h-auto font-medium"
                    >
                      {bn.playerMerge.changeSelection}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3 text-center py-4">
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {bn.playerMerge.duplicatePlayerDesc}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSearchTarget("DUPLICATE")}
                      className={`text-xs w-full ${
                        searchTarget === "DUPLICATE"
                          ? "border-amber-600 text-amber-800 bg-amber-50"
                          : ""
                      }`}
                    >
                      {bn.playerMerge.selectDuplicateBtn}
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Live Search Drawer */}
            {(!primaryPlayer || !duplicatePlayer) && (
              <div className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-xs">
                <div className="flex items-center gap-2">
                  <Search className="size-4 text-muted-foreground" />
                  <Input
                    placeholder={
                      searchTarget === "PRIMARY"
                        ? bn.playerMerge.searchPrimaryPlaceholder
                        : bn.playerMerge.searchDuplicatePlaceholder
                    }
                    value={searchQuery}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setSearchQuery(e.target.value)
                    }
                    className="h-9 text-xs sm:text-sm"
                  />
                  {isSearching && <RefreshCw className="size-4 animate-spin text-muted-foreground" />}
                </div>

                {displayedSearchResults.length > 0 && (
                  <div className="max-h-60 overflow-y-auto space-y-2 divide-y divide-border/60">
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
                                  {bn.playerMerge.teamLabel}{" "}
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
                            className="h-7 text-xs px-3"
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
                    {bn.playerMerge.noPlayersFound}
                  </p>
                )}
              </div>
            )}

            {/* Warning Box */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs sm:text-sm text-amber-950 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-amber-950">
                <AlertTriangle className="size-4.5 text-amber-700 shrink-0" />
                <span>{bn.playerMerge.warningTitle}</span>
              </div>
              <p className="leading-relaxed text-amber-900 text-xs sm:text-sm">
                {bn.playerMerge.warningText}
              </p>
            </div>

            {/* Merge Confirm Action */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <Link
                href={`/organizer/tournaments/${tournamentId}`}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                {bn.playerMerge.cancelBtn}
              </Link>
              <Button
                size="sm"
                onClick={handleExecuteMerge}
                disabled={!primaryPlayer || !duplicatePlayer || isMerging}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1.5"
              >
                {isMerging ? (
                  <>
                    <RefreshCw className="size-3.5 animate-spin" />
                    <span>{bn.playerMerge.mergingBtn}</span>
                  </>
                ) : (
                  <>
                    <GitMerge className="size-4" />
                    <span>{bn.playerMerge.confirmBtn}</span>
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

"use client";

import React, { useState, useEffect } from "react";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { formatDigits } from "@/lib/i18n/config";
import {
  GitMerge,
  Search,
  AlertTriangle,
  CheckCircle2,
  X,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  PlayerSearchItem,
  MergeResultSummary,
} from "@/lib/player/player-merge-service";

interface PlayerMergeModalProps {
  tournamentId: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  preSelectedPrimaryPlayerId?: string | null;
  preSelectedDuplicatePlayerId?: string | null;
}

export function PlayerMergeModal({
  tournamentId,
  isOpen,
  onClose,
  onSuccess,
  preSelectedPrimaryPlayerId,
  preSelectedDuplicatePlayerId,
}: PlayerMergeModalProps) {
  const dict = useDict();
  const locale = useLocale();
  const [primaryPlayer, setPrimaryPlayer] = useState<PlayerSearchItem | null>(null);
  const [duplicatePlayer, setDuplicatePlayer] = useState<PlayerSearchItem | null>(null);

  const [searchTarget, setSearchTarget] = useState<"PRIMARY" | "DUPLICATE">("PRIMARY");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<PlayerSearchItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [isMerging, setIsMerging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mergeResult, setMergeResult] = useState<MergeResultSummary | null>(null);

  const handleClose = () => {
    setPrimaryPlayer(null);
    setDuplicatePlayer(null);
    setSearchQuery("");
    setSearchResults([]);
    setMergeResult(null);
    setErrorMessage(null);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;

    let ignore = false;

    if (preSelectedPrimaryPlayerId) {
      fetch(
        `/api/tournaments/${tournamentId}/players/merge?playerId=${encodeURIComponent(
          preSelectedPrimaryPlayerId
        )}`
      )
        .then((res) => res.json())
        .then((data) => {
          if (!ignore && data.player) {
            setPrimaryPlayer(data.player);
          }
        })
        .catch((err) => console.error("Failed to load primary player:", err));
    }

    if (preSelectedDuplicatePlayerId) {
      fetch(
        `/api/tournaments/${tournamentId}/players/merge?playerId=${encodeURIComponent(
          preSelectedDuplicatePlayerId
        )}`
      )
        .then((res) => res.json())
        .then((data) => {
          if (!ignore && data.player) {
            setDuplicatePlayer(data.player);
          }
        })
        .catch((err) => console.error("Failed to load duplicate player:", err));
    }

    return () => {
      ignore = true;
    };
  }, [
    isOpen,
    preSelectedPrimaryPlayerId,
    preSelectedDuplicatePlayerId,
    tournamentId,
  ]);

  // Live search handler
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
        if (onSuccess) {
          onSuccess();
        }
      }
    } catch {
      setErrorMessage(dict.common.error);
    } finally {
      setIsMerging(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-xl space-y-5 my-auto max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-xl bg-emerald-600 text-white font-bold shadow-xs">
                <GitMerge className="size-4.5" />
              </div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-foreground">
                {dict.playerMerge.modalTitle}
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {dict.playerMerge.modalDescription}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-muted-foreground hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-foreground transition-colors cursor-pointer"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Irreversible action warning stays visible, not hidden in a tooltip. */}
        {!mergeResult && (
          <div className="rounded-xl border border-amber-300 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/30 p-3 text-xs text-amber-950 dark:text-amber-200 space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="size-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>{dict.playerMerge.warningTitle}</span>
            </div>
            <p className="leading-relaxed text-amber-900 dark:text-amber-300">
              {dict.playerMerge.warningText}
            </p>
          </div>
        )}

        {/* Error Alert */}
        {errorMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs sm:text-sm text-destructive font-medium">
            <ShieldAlert className="size-4.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Success View */}
        {mergeResult ? (
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <CheckCircle2 className="size-7" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg font-bold text-foreground">
                {dict.playerMerge.successTitle}
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground">
                {dict.playerMerge.successSummary}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20 p-3.5 text-left text-xs sm:text-sm space-y-2">
              <div className="font-semibold text-emerald-950 dark:text-emerald-200">
                {dict.playerMerge.statsSummary}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-emerald-900 dark:text-emerald-300">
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

            <div className="pt-2">
              <Button
                onClick={handleClose}
                className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
              >
                {dict.common.close}
              </Button>
            </div>
          </div>
        ) : (
          /* Selection & Comparison View */
          <div className="space-y-4">
            {/* Primary & Duplicate Selection Slots */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Primary Player Slot */}
              <div
                className={`rounded-xl border p-3 space-y-2 transition-colors ${
                  searchTarget === "PRIMARY" && !primaryPlayer
                    ? "border-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/20"
                    : "border-slate-200 dark:border-slate-800 bg-card"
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
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between">
                      <span className="font-bold text-sm text-foreground">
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
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground pt-1 border-t border-slate-100 dark:border-slate-800">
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
                  <div className="space-y-2 text-center py-3">
                    <p className="text-xs text-muted-foreground">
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

              {/* Duplicate Player Slot */}
              <div
                className={`rounded-xl border p-3 space-y-2 transition-colors ${
                  searchTarget === "DUPLICATE" && !duplicatePlayer
                    ? "border-amber-500 bg-amber-50/30 dark:bg-amber-950/20"
                    : "border-slate-200 dark:border-slate-800 bg-card"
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
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between">
                      <span className="font-bold text-sm text-foreground">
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
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground pt-1 border-t border-slate-100 dark:border-slate-800">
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
                  <div className="space-y-2 text-center py-3">
                    <p className="text-xs text-muted-foreground">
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

            {/* Live Search Drawer / Picker */}
            {(!primaryPlayer || !duplicatePlayer) && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-3 space-y-2.5">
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
                    className="min-h-[40px] text-xs sm:text-sm bg-background rounded-xl"
                  />
                  {isSearching && <RefreshCw className="size-3.5 animate-spin text-muted-foreground" />}
                </div>

                {/* Search Results Dropdown/List */}
                {displayedSearchResults.length > 0 && (
                  <div className="max-h-48 overflow-y-auto space-y-1.5 divide-y divide-slate-100 dark:divide-slate-800">
                    {displayedSearchResults.map((player) => {
                      const isAlreadySelected =
                        (searchTarget === "PRIMARY" && duplicatePlayer?.id === player.id) ||
                        (searchTarget === "DUPLICATE" && primaryPlayer?.id === player.id);

                      return (
                        <div
                          key={player.id}
                          className="pt-1.5 first:pt-0 flex items-center justify-between text-xs gap-2"
                        >
                          <div className="space-y-0.5">
                            <div className="font-semibold text-foreground flex items-center gap-1.5">
                              <span>{player.name}</span>
                              <span className="font-mono text-[10px] text-muted-foreground">
                                ({player.khelaghorId})
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground flex flex-wrap gap-x-2">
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
                              "min-h-[32px] text-xs px-2.5 rounded-lg font-semibold",
                              searchTarget === "PRIMARY"
                                ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs"
                                : "border-slate-200 dark:border-slate-700"
                            )}
                          >
                            {isAlreadySelected
                              ? "নির্বাচিত"
                              : searchTarget === "PRIMARY"
                              ? "মূল"
                              : "ডুপ্লিকেট"}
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

            {/* Warning Box (Safety Rule: Prominently on-screen, never inside InfoHint) */}
            <div className="rounded-xl border border-amber-300 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/30 p-3.5 text-xs text-amber-950 dark:text-amber-200 space-y-1 shadow-xs">
              <div className="flex items-center gap-1.5 font-bold text-amber-950 dark:text-amber-200">
                <AlertTriangle className="size-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>{dict.playerMerge.warningTitle}</span>
              </div>
              <p className="leading-relaxed text-amber-900 dark:text-amber-300 text-xs">
                {dict.playerMerge.warningText}
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClose}
                disabled={isMerging}
                className="min-h-[44px] rounded-xl px-4 text-xs font-medium border-slate-200 dark:border-slate-700"
              >
                {dict.playerMerge.cancelBtn}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleExecuteMerge}
                disabled={!primaryPlayer || !duplicatePlayer || isMerging}
                className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs gap-1.5 px-5 shadow-xs"
              >
                {isMerging ? (
                  <>
                    <RefreshCw className="size-3.5 animate-spin" />
                    <span>{dict.playerMerge.mergingBtn}</span>
                  </>
                ) : (
                  <>
                    <GitMerge className="size-3.5" />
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

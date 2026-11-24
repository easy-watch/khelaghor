"use client";

import React, { useState, useEffect } from "react";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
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
        if (onSuccess) {
          onSuccess();
        }
      }
    } catch {
      setErrorMessage(bn.common.error);
    } finally {
      setIsMerging(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-xl rounded-xl border border-border bg-background p-4 sm:p-6 shadow-xl space-y-5 my-auto max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-border/80 pb-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold shadow-xs">
                <GitMerge className="size-4.5" />
              </div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-foreground">
                {bn.playerMerge.modalTitle}
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {bn.playerMerge.modalDescription}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <X className="size-5" />
          </button>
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
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="size-7" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg font-bold text-foreground">
                {bn.playerMerge.successTitle}
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground">
                {bn.playerMerge.successSummary}
              </p>
            </div>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5 text-left text-xs sm:text-sm space-y-2">
              <div className="font-semibold text-emerald-950">
                {bn.playerMerge.statsSummary}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-emerald-900">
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

            <div className="pt-2">
              <Button
                onClick={handleClose}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
              >
                {bn.common.close}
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
                className={`rounded-lg border p-3 space-y-2 transition-colors ${
                  searchTarget === "PRIMARY" && !primaryPlayer
                    ? "border-emerald-500 bg-emerald-50/30"
                    : "border-border bg-card"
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
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground pt-1">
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
                  <div className="space-y-2 text-center py-3">
                    <p className="text-xs text-muted-foreground">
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

              {/* Duplicate Player Slot */}
              <div
                className={`rounded-lg border p-3 space-y-2 transition-colors ${
                  searchTarget === "DUPLICATE" && !duplicatePlayer
                    ? "border-amber-500 bg-amber-50/30"
                    : "border-border bg-card"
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
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground pt-1">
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
                  <div className="space-y-2 text-center py-3">
                    <p className="text-xs text-muted-foreground">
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

            {/* Live Search Drawer / Picker */}
            {(!primaryPlayer || !duplicatePlayer) && (
              <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-2.5">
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
                    className="h-8 text-xs sm:text-sm bg-background"
                  />
                  {isSearching && <RefreshCw className="size-3.5 animate-spin text-muted-foreground" />}
                </div>

                {/* Search Results Dropdown/List */}
                {displayedSearchResults.length > 0 && (
                  <div className="max-h-48 overflow-y-auto space-y-1.5 divide-y divide-border/60">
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
                            className="h-7 text-xs px-2.5"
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
                    {bn.playerMerge.noPlayersFound}
                  </p>
                )}
              </div>
            )}

            {/* Warning Box */}
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs sm:text-sm text-amber-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-amber-950">
                <AlertTriangle className="size-4 text-amber-700 shrink-0" />
                <span>{bn.playerMerge.warningTitle}</span>
              </div>
              <p className="leading-relaxed text-amber-800 text-xs">
                {bn.playerMerge.warningText}
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/80">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClose}
                disabled={isMerging}
                className="text-xs sm:text-sm"
              >
                {bn.playerMerge.cancelBtn}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleExecuteMerge}
                disabled={!primaryPlayer || !duplicatePlayer || isMerging}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs sm:text-sm gap-1.5"
              >
                {isMerging ? (
                  <>
                    <RefreshCw className="size-3.5 animate-spin" />
                    <span>{bn.playerMerge.mergingBtn}</span>
                  </>
                ) : (
                  <>
                    <GitMerge className="size-3.5" />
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

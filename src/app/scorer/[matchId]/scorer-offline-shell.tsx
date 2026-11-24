"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Wifi,
  WifiOff,
  HardDrive,
  RefreshCw,
  Copy,
  Download,
  Check,
  AlertTriangle,
  ArrowLeft,
  CloudUpload,
} from "lucide-react";
import { useOfflineScorer } from "@/lib/offline/use-offline-scorer";
import type { TournamentRules } from "@/lib/cricket/rules-schema";
import type {
  LineupPlayer,
  MatchContext,
  ScoringEvent,
} from "@/lib/cricket/scoring-reducer";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface ScorerOfflineShellProps {
  matchId: string;
  tournamentId: string;
  tournamentName: string;
  matchNo: number;
  roundName: string;
  teamAName: string;
  teamBName: string;
  scorerEpoch: number;
  rules: TournamentRules;
  lineup: LineupPlayer[];
  context: MatchContext;
  initialServerEvents: ScoringEvent[];
}

export function ScorerOfflineShell({
  matchId,
  tournamentId,
  tournamentName,
  matchNo,
  roundName,
  teamAName,
  teamBName,
  scorerEpoch,
  rules,
  lineup,
  context,
  initialServerEvents,
}: ScorerOfflineShellProps) {
  const {
    isReady,
    isSyncing,
    isOnline,
    storagePersisted,
    queueStatus,
    matchState,
    syncNow,
    copyBackup,
    downloadBackup,
  } = useOfflineScorer({
    matchId,
    tournamentId,
    scorerEpoch,
    rules,
    lineup,
    context,
    teamAName,
    teamBName,
    initialServerEvents,
  });

  const [copiedBackup, setCopiedBackup] = useState(false);

  const handleCopyBackup = async () => {
    const res = await copyBackup();
    if (res.copied) {
      setCopiedBackup(true);
      setTimeout(() => setCopiedBackup(false), 2500);
    }
  };

  const handleDownloadBackup = async () => {
    await downloadBackup();
  };

  const currentInnings = matchState.currentInnings;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 px-4 py-6">
      <div className="max-w-2xl mx-auto space-y-4">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/organizer/tournaments/${tournamentId}`}
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "gap-1.5")}
          >
            <ArrowLeft className="w-4 h-4" />
            {bn.common.back}
          </Link>

          <div className="flex items-center gap-2">
            <Badge
              variant={isOnline ? "default" : "destructive"}
              className={cn(
                "gap-1.5",
                isOnline
                  ? "bg-emerald-600 hover:bg-emerald-600 text-white"
                  : "bg-amber-600 hover:bg-amber-600 text-white"
              )}
            >
              {isOnline ? (
                <Wifi className="w-3.5 h-3.5" />
              ) : (
                <WifiOff className="w-3.5 h-3.5" />
              )}
              {isOnline ? bn.offline.onlineBadge : bn.offline.offlineBadge}
            </Badge>

            <Badge variant="outline" className="gap-1">
              <HardDrive className="w-3 h-3" />
              {storagePersisted
                ? bn.offline.storagePersisted
                : bn.offline.storageNotPersisted}
            </Badge>
          </div>
        </div>

        {/* Stale Epoch Conflict Banner (409 STALE_SCORER_EPOCH) */}
        {queueStatus.isStaleEpoch && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="font-bold text-sm text-rose-900 dark:text-rose-100">
                  {bn.offline.staleEpochTitle}
                </h2>
                <p className="text-xs text-rose-700 dark:text-rose-300">
                  {bn.offline.staleEpochDesc}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => window.location.reload()}
              className="gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {bn.offline.refreshOrTakeover}
            </Button>
          </div>
        )}

        {/* Match Header & Live Reducer Snapshot */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {tournamentName} • {roundName} • {bn.fixtures.matchNumber}{" "}
                {toBengaliDigits(matchNo)}
              </span>
              <Badge variant="secondary">
                {bn.scorer.matchEpochLabel}: {toBengaliDigits(queueStatus.scorerEpoch)}
              </Badge>
            </div>
            <CardTitle className="text-lg">
              {teamAName} {bn.match.vs} {teamBName}
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-lg bg-slate-100 dark:bg-slate-900 p-2.5">
                <div className="text-slate-500">{bn.scorer.rulesOversLabel}</div>
                <div className="font-semibold mt-0.5">
                  {toBengaliDigits(rules.oversPerInnings)}
                </div>
              </div>
              <div className="rounded-lg bg-slate-100 dark:bg-slate-900 p-2.5">
                <div className="text-slate-500">{bn.scorer.rulesPlayersLabel}</div>
                <div className="font-semibold mt-0.5">
                  {toBengaliDigits(rules.playersPerTeam)}
                </div>
              </div>
              <div className="rounded-lg bg-slate-100 dark:bg-slate-900 p-2.5">
                <div className="text-slate-500">{bn.scorer.lineupCountLabel}</div>
                <div className="font-semibold mt-0.5">
                  {toBengaliDigits(lineup.length)}
                </div>
              </div>
              <div className="rounded-lg bg-slate-100 dark:bg-slate-900 p-2.5">
                <div className="text-slate-500">{bn.scorer.eventsTotalLabel}</div>
                <div className="font-semibold mt-0.5">
                  {toBengaliDigits(queueStatus.totalCount)}
                </div>
              </div>
            </div>

            {currentInnings && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-3 flex items-center justify-between">
                <div>
                  <div className="text-xs text-emerald-700 dark:text-emerald-400">
                    {bn.scorer.inningsLabel}{" "}
                    {toBengaliDigits(currentInnings.inningsNo)}
                  </div>
                  <div className="text-xl font-bold text-emerald-950 dark:text-emerald-100">
                    {toBengaliDigits(currentInnings.runs)}/
                    {toBengaliDigits(currentInnings.wickets)} (
                    {toBengaliDigits(currentInnings.oversFormatted)})
                  </div>
                </div>
              </div>
            )}

            {/* Queue Sync Controls */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs space-y-1">
                <div>
                  <span className="text-slate-500">
                    {bn.offline.pendingEventsLabel}{" "}
                  </span>
                  <span className="font-bold">
                    {toBengaliDigits(queueStatus.pendingCount)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">
                    {bn.offline.lastSyncedSeqLabel}{" "}
                  </span>
                  <span className="font-bold">
                    {toBengaliDigits(queueStatus.lastSyncedSeq)}
                  </span>
                </div>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={
                  !isReady ||
                  isSyncing ||
                  !isOnline ||
                  queueStatus.isStaleEpoch ||
                  queueStatus.pendingCount === 0
                }
                onClick={syncNow}
                className="gap-1.5"
              >
                <CloudUpload className="w-4 h-4" />
                {isSyncing ? bn.offline.syncing : bn.offline.syncNowBtn}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* JSON Backup Export & Copy Card */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{bn.offline.backupSectionTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {bn.offline.backupSectionDesc}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleCopyBackup}
                className="gap-1.5"
              >
                {copiedBackup ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                {copiedBackup ? bn.offline.exportCopied : bn.offline.exportCopyBtn}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleDownloadBackup}
                className="gap-1.5"
              >
                <Download className="w-4 h-4" />
                {bn.offline.exportDownloadBtn}
              </Button>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-slate-500">
          {bn.scorer.keypadComingSoon}
        </p>
      </div>
    </div>
  );
}

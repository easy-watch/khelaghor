"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  Menu,
  X,
  ShieldAlert,
  RotateCcw,
  Trophy,
  ExternalLink,
  LogOut,
  Flag,
  UserCheck,
} from "lucide-react";
import { useOfflineScorer } from "@/lib/offline/use-offline-scorer";
import type { TournamentRules } from "@/lib/cricket/rules-schema";
import {
  resolveActiveEvents,
  type LineupPlayer,
  type MatchContext,
  type ScoringEvent,
} from "@/lib/cricket/scoring-reducer";
import { bn } from "@/lib/i18n/bn";
import { formatWinMargin, toBengaliDigits, type WinType } from "@/lib/format/bangla";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  BatterInModal,
  BowlerChangeModal,
  ExtrasModal,
  OpeningLineupModal,
  RetiredModal,
  TakeoverConfirmModal,
  WicketModal,
} from "@/components/scorer/scorer-modals";

interface ScorerOfflineShellProps {
  matchId: string;
  tournamentId: string;
  tournamentName: string;
  matchNo: number;
  roundName: string;
  teamAId: string;
  teamBId: string;
  teamAName: string;
  teamBName: string;
  scorerEpoch: number;
  rules: TournamentRules;
  lineup: LineupPlayer[];
  context: MatchContext;
  initialServerEvents: ScoringEvent[];
  authMode?: "USER" | "PIN_STAFF";
  staffLabel?: string;
}

type ActiveModal =
  | null
  | "OPENING_LINEUP"
  | "WICKET"
  | "BOWLER_CHANGE"
  | "BATTER_IN"
  | "RETIRED"
  | "EXTRAS_WIDE"
  | "EXTRAS_NO_BALL"
  | "EXTRAS_BYE"
  | "MENU_DRAWER"
  | "TAKEOVER";

export function ScorerOfflineShell({
  matchId,
  tournamentId,
  tournamentName,
  matchNo,
  roundName,
  teamAId,
  teamBId,
  teamAName,
  teamBName,
  scorerEpoch,
  rules,
  lineup: initialLineup,
  context,
  initialServerEvents,
  authMode = "USER",
  staffLabel,
}: ScorerOfflineShellProps) {
  const router = useRouter();
  const {
    isReady,
    isSyncing,
    isOnline,
    storagePersisted,
    queueStatus,
    events,
    rules: activeRules,
    lineup,
    matchState,
    lastSyncError,
    syncAttemptCount,
    enqueueEvent,
    syncNow,
    copyBackup,
    downloadBackup,
    adoptEpochAndRefresh,
    addLineupPlayer,
  } = useOfflineScorer({
    matchId,
    tournamentId,
    scorerEpoch,
    rules,
    lineup: initialLineup,
    context,
    teamAName,
    teamBName,
    initialServerEvents,
  });

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [takeoverBusy, setTakeoverBusy] = useState(false);
  const [takeoverError, setTakeoverError] = useState<string | null>(null);
  const [takeoverSuccessToast, setTakeoverSuccessToast] = useState(false);

  const currentInnings = matchState.currentInnings;

  const teamNameLookup = useMemo(() => {
    return new Map<string, string>([
      [teamAId, teamAName],
      [teamBId, teamBName],
    ]);
  }, [teamAId, teamAName, teamBId, teamBName]);

  const activeEventsSummary = useMemo(
    () => resolveActiveEvents(events.map((e) => e.event)),
    [events]
  );

  const lastUndoableEvent = useMemo(() => {
    const active = activeEventsSummary.activeEvents;
    for (let i = active.length - 1; i >= 0; i--) {
      const ev = active[i];
      if (ev.eventKind === "MATCH_START") continue;
      if (
        currentInnings &&
        ev.inningsNo != null &&
        ev.inningsNo !== currentInnings.inningsNo
      ) {
        continue;
      }
      return ev;
    }
    return null;
  }, [activeEventsSummary, currentInnings]);

  const handleCopyBackup = async () => {
    const res = await copyBackup();
    if (res.copied) {
      setCopiedBackup(true);
      setTimeout(() => setCopiedBackup(false), 2500);
    }
  };

  const handleTakeoverConfirm = async () => {
    setTakeoverBusy(true);
    setTakeoverError(null);
    try {
      const res = await fetch(`/api/matches/${matchId}/takeover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || bn.scorer.takeoverFailed);
      }
      await adoptEpochAndRefresh(data.scorerEpoch, data.events);
      setActiveModal(null);
      setTakeoverSuccessToast(true);
      setTimeout(() => setTakeoverSuccessToast(false), 3000);
    } catch (err) {
      setTakeoverError(
        err instanceof Error ? err.message : bn.scorer.takeoverFailed
      );
    } finally {
      setTakeoverBusy(false);
    }
  };

  const handlePinLogout = async () => {
    await fetch("/api/scorer/auth", { method: "DELETE" });
    router.refresh();
  };

  const ensureReadyForBall = (): boolean => {
    if (queueStatus.isStaleEpoch) return false;
    if (!currentInnings || currentInnings.isCompleted) return false;
    if (currentInnings.needsBatterIn) {
      setActiveModal("BATTER_IN");
      return false;
    }
    if (currentInnings.needsBowlerChange) {
      setActiveModal("BOWLER_CHANGE");
      return false;
    }
    return true;
  };

  const handleLegalRunTap = async (runs: number) => {
    if (!ensureReadyForBall() || !currentInnings) return;
    const isBoundary = runs === 4 || runs === 6;
    await enqueueEvent({
      eventKind: "BALL",
      inningsNo: currentInnings.inningsNo,
      runsOffBat: runs,
      runsRan: isBoundary ? 0 : runs,
      extraType: "NONE",
      extraRuns: 0,
      isLegalDelivery: true,
      isWicket: false,
      isBoundary,
    });
  };

  const handleUndoLast = async () => {
    if (queueStatus.isStaleEpoch || !lastUndoableEvent) return;
    await enqueueEvent({
      eventKind: "UNDO",
      inningsNo: lastUndoableEvent.inningsNo ?? currentInnings?.inningsNo ?? 1,
      targetClientUuid: lastUndoableEvent.clientUuid,
    });
  };

  const handleEndInningsManual = async () => {
    if (queueStatus.isStaleEpoch || !currentInnings) return;
    await enqueueEvent({
      eventKind: "INNINGS_END",
      inningsNo: currentInnings.inningsNo,
    });
    setActiveModal(null);
  };

  const striker = currentInnings?.battingCard.find(
    (b) => b.playerId === currentInnings.currentStrikerId
  );
  const nonStriker = currentInnings?.battingCard.find(
    (b) => b.playerId === currentInnings.currentNonStrikerId
  );
  const bowler = currentInnings?.bowlingCard.find(
    (bw) => bw.playerId === currentInnings.currentBowlerId
  );

  // Determine Opening Lineup Modal mode & defaults
  const openingConfig = useMemo(() => {
    if (matchState.status === "NOT_STARTED") {
      return {
        mode: "MATCH_START" as const,
        inningsNo: 1,
        defaultBattingTeamId: teamAId,
        defaultBowlingTeamId: teamBId,
      };
    }
    if (matchState.status === "INNINGS_BREAK") {
      const prev = matchState.innings[matchState.currentInningsNo];
      const nextInn = matchState.currentInningsNo + 1;
      const nextBat =
        prev?.bowlingTeamId ||
        (prev?.battingTeamId === teamAId ? teamBId : teamAId);
      const nextBowl = nextBat === teamAId ? teamBId : teamAId;
      return {
        mode: "INNINGS_START" as const,
        inningsNo: nextInn,
        defaultBattingTeamId: nextBat,
        defaultBowlingTeamId: nextBowl,
      };
    }
    if (matchState.status === "SUPER_OVER_BREAK") {
      const prev = matchState.innings[matchState.currentInningsNo];
      const nextInn = matchState.currentInningsNo + 1;
      // ICC Super Over: team that batted 2nd in main match bats 1st in Super Over
      const nextBat = prev?.battingTeamId || teamBId;
      const nextBowl = nextBat === teamAId ? teamBId : teamAId;
      return {
        mode: "SUPER_OVER" as const,
        inningsNo: nextInn,
        defaultBattingTeamId: nextBat,
        defaultBowlingTeamId: nextBowl,
      };
    }
    return {
      mode: "INNINGS_START" as const,
      inningsNo: 1,
      defaultBattingTeamId: teamAId,
      defaultBowlingTeamId: teamBId,
    };
  }, [matchState, teamAId, teamBId]);

  const resultWinText = useMemo(() => {
    if (!matchState.result.isCompleted) return null;
    const winnerName = matchState.result.winnerTeamId
      ? teamNameLookup.get(matchState.result.winnerTeamId) || ""
      : "";
    const type = matchState.result.resultType;
    if (type === "BY_RUNS") {
      return formatWinMargin({
        type: "BY_RUNS",
        winnerName,
        margin: matchState.result.marginRuns ?? 0,
      });
    }
    if (type === "BY_WICKETS") {
      return formatWinMargin({
        type: "BY_WICKETS",
        winnerName,
        margin: matchState.result.marginWickets ?? 0,
      });
    }
    if (type === "SUPER_OVER" || type === "TIE" || type === "WALKOVER" || type === "ABANDONED") {
      return formatWinMargin({
        type: type as WinType,
        winnerName,
      });
    }
    return null;
  }, [matchState.result, teamNameLookup]);

  const battingTeamName = currentInnings?.battingTeamId
    ? teamNameLookup.get(currentInnings.battingTeamId) || teamAName
    : teamAName;
  const bowlingTeamName = currentInnings?.bowlingTeamId
    ? teamNameLookup.get(currentInnings.bowlingTeamId) || teamBName
    : teamBName;

  const isKeypadActive =
    matchState.status === "IN_PROGRESS" &&
    currentInnings &&
    !currentInnings.isCompleted;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] overflow-x-hidden flex flex-col">
      <div className="w-full max-w-lg mx-auto flex-1 flex flex-col px-2.5 sm:px-4 py-2.5 gap-2.5">
        {/* Top Control Strip (All >= 48px touch targets, 360px safe) */}
        <header className="flex items-center justify-between gap-1.5">
          {authMode === "USER" ? (
            <Link
              href={`/organizer/tournaments/${tournamentId}`}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "min-h-[48px] min-w-[48px] px-2.5 bg-white border-2 border-slate-300 text-[#0F172A] font-bold text-xs gap-1 shrink-0"
              )}
            >
              <ArrowLeft className="size-4" />
              <span className="hidden xs:inline">{bn.common.back}</span>
            </Link>
          ) : (
            <div className="min-h-[48px] px-2.5 rounded-lg bg-white border-2 border-slate-200 flex items-center gap-1.5 text-[11px] font-bold text-[#0F172A] min-w-0">
              <UserCheck className="size-4 text-emerald-600 shrink-0" />
              <span className="truncate max-w-[95px]">
                {staffLabel || bn.scorer.scorerIdentityBadge}
              </span>
            </div>
          )}

          <div className="flex items-center gap-1.5 min-w-0">
            <Badge
              className={cn(
                "min-h-[34px] px-2 text-[11px] font-extrabold gap-1 shrink-0 border",
                isOnline
                  ? "bg-emerald-600 text-white border-emerald-700"
                  : "bg-amber-500 text-slate-950 border-amber-600"
              )}
            >
              {isOnline ? (
                <Wifi className="size-3.5" />
              ) : (
                <WifiOff className="size-3.5" />
              )}
              <span>{isOnline ? bn.offline.onlineBadge : bn.offline.offlineBadge}</span>
            </Badge>

            <Badge className="min-h-[34px] px-2 text-[11px] font-extrabold bg-white text-[#0F172A] border-2 border-slate-300 shrink-0">
              {bn.scorer.matchEpochLabel} #{toBengaliDigits(queueStatus.scorerEpoch)}
            </Badge>

            <Button
              type="button"
              variant="outline"
              onClick={() => setActiveModal("MENU_DRAWER")}
              className="min-h-[48px] min-w-[48px] px-2.5 bg-white border-2 border-slate-300 text-[#0F172A] font-bold text-xs gap-1 shrink-0"
            >
              <Menu className="size-4" />
              {queueStatus.pendingCount > 0 && (
                <span className="size-5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black flex items-center justify-center">
                  {toBengaliDigits(queueStatus.pendingCount)}
                </span>
              )}
            </Button>
          </div>
        </header>

        {/* Takeover Success Toast */}
        {takeoverSuccessToast && (
          <div className="rounded-xl border-2 border-emerald-500 bg-emerald-50 px-3 py-2.5 text-xs font-extrabold text-emerald-900 flex items-center gap-2">
            <Check className="size-4 text-emerald-600 shrink-0" />
            <span>{bn.scorer.takeoverSuccess}</span>
          </div>
        )}

        {/* Sync Error / Retry Feedback Banner (H1) */}
        {lastSyncError && !queueStatus.isStaleEpoch && (
          <div className="rounded-2xl border-2 border-amber-500 bg-amber-50 p-3.5 space-y-2.5 shadow-sm">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="size-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="font-extrabold text-sm text-amber-950">
                    {bn.offline.syncErrorBanner}
                  </h2>
                  {syncAttemptCount > 0 && (
                    <Badge className="bg-amber-200 text-amber-950 border-amber-300 text-[10px] font-black">
                      {bn.offline.syncRetryCountLabel} {toBengaliDigits(syncAttemptCount)}
                    </Badge>
                  )}
                  {queueStatus.pendingCount > 0 && (
                    <Badge className="bg-amber-200 text-amber-950 border-amber-300 text-[10px] font-black">
                      {bn.offline.pendingEventsLabel} {toBengaliDigits(queueStatus.pendingCount)}
                    </Badge>
                  )}
                </div>
                <p className="text-xs font-medium text-amber-900">
                  {lastSyncError.toLowerCase().includes("timeout")
                    ? bn.offline.syncFetchTimeout
                    : lastSyncError.toLowerCase().includes("unauthor") ||
                        lastSyncError.toLowerCase().includes("unauth") ||
                        lastSyncError.includes("401") ||
                        lastSyncError.includes("403")
                      ? bn.offline.syncAuthError
                      : lastSyncError.toLowerCase().includes("rejected") ||
                          lastSyncError.includes("422")
                        ? bn.offline.syncRejectedError
                        : lastSyncError}
                </p>
                <p className="text-[11px] text-amber-800">
                  {bn.offline.syncBackupHint}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={handleCopyBackup}
                className="min-h-[48px] bg-white border-2 border-amber-300 text-amber-950 text-xs font-bold gap-1 px-1.5"
              >
                {copiedBackup ? (
                  <Check className="size-4 text-emerald-600" />
                ) : (
                  <Copy className="size-4" />
                )}
                <span className="truncate">
                  {copiedBackup ? bn.offline.exportCopied : bn.offline.exportCopyBtn}
                </span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={downloadBackup}
                className="min-h-[48px] bg-white border-2 border-amber-300 text-amber-950 text-xs font-bold gap-1 px-1.5"
              >
                <Download className="size-4" />
                <span className="truncate">{bn.offline.exportDownloadBtn}</span>
              </Button>
              <Button
                type="button"
                disabled={isSyncing || !isOnline}
                onClick={syncNow}
                className="min-h-[48px] bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold gap-1 px-1.5"
              >
                <RefreshCw className={cn("size-4", isSyncing && "animate-spin")} />
                <span className="truncate">
                  {isSyncing ? bn.offline.syncing : bn.offline.syncNowBtn}
                </span>
              </Button>
            </div>
          </div>
        )}

        {/* Stale Epoch Banner (409 STALE_SCORER_EPOCH) */}
        {queueStatus.isStaleEpoch && (
          <div className="rounded-2xl border-2 border-rose-500 bg-rose-50 p-3.5 space-y-3 shadow-sm">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="size-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="font-extrabold text-sm text-rose-950">
                    {bn.offline.staleEpochTitle}
                  </h2>
                  <Badge className="bg-rose-200 text-rose-900 border-rose-300 text-[10px] font-black">
                    {bn.offline.staleReadOnlyNotice}
                  </Badge>
                </div>
                <p className="text-xs font-medium text-rose-800">
                  {bn.offline.staleEpochDesc}
                </p>
              </div>
            </div>

            {/* H3: Option to export unsynced balls from stale device */}
            {queueStatus.pendingCount > 0 && (
              <div className="rounded-xl border border-rose-200 bg-white p-2.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold text-rose-950">
                  <span>{bn.offline.staleExportTitle}</span>
                  <Badge className="bg-rose-100 text-rose-900 border-rose-300 font-extrabold text-[11px]">
                    {bn.offline.stalePendingLabel} {toBengaliDigits(queueStatus.pendingCount)}
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-600">
                  {bn.offline.staleExportDesc}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCopyBackup}
                    className="min-h-[48px] bg-rose-50 border-2 border-rose-300 text-rose-950 text-xs font-bold gap-1.5"
                  >
                    {copiedBackup ? (
                      <Check className="size-4 text-emerald-600" />
                    ) : (
                      <Copy className="size-4" />
                    )}
                    <span className="truncate">
                      {copiedBackup ? bn.offline.exportCopied : bn.offline.exportCopyBtn}
                    </span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={downloadBackup}
                    className="min-h-[48px] bg-rose-50 border-2 border-rose-300 text-rose-950 text-xs font-bold gap-1.5"
                  >
                    <Download className="size-4" />
                    <span className="truncate">{bn.offline.exportDownloadBtn}</span>
                  </Button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                onClick={() => setActiveModal("TAKEOVER")}
                className="min-h-[48px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold gap-1.5"
              >
                <ShieldAlert className="size-4" />
                <span>{bn.scorer.takeoverBtn}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => window.location.reload()}
                className="min-h-[48px] bg-white border-2 border-rose-300 text-rose-900 text-xs font-extrabold gap-1.5"
              >
                <RefreshCw className="size-4" />
                <span>{bn.founder.refresh}</span>
              </Button>
            </div>
          </div>
        )}

        {/* Live Scoreboard Header Card */}
        <section className="rounded-2xl bg-white border-2 border-slate-200 p-3.5 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-600">
            <span className="truncate">
              {tournamentName} • {roundName} • {bn.fixtures.matchNumber}{" "}
              {toBengaliDigits(matchNo)}
            </span>
            {currentInnings && (
              <Badge className="bg-emerald-100 text-emerald-950 border border-emerald-300 text-[10px] font-extrabold shrink-0">
                {bn.scorer.inningsLabel} {toBengaliDigits(currentInnings.inningsNo)}
              </Badge>
            )}
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-emerald-700 truncate">
                {currentInnings
                  ? `${battingTeamName} (${bn.scorer.battingLabel})`
                  : `${teamAName} ${bn.match.vs} ${teamBName}`}
              </div>
              {currentInnings ? (
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-4xl font-black tracking-tight text-[#0F172A]">
                    {toBengaliDigits(currentInnings.runs)}/
                    {toBengaliDigits(currentInnings.wickets)}
                  </span>
                  <span className="text-sm font-extrabold text-slate-700">
                    ({toBengaliDigits(currentInnings.oversFormatted)} /{" "}
                    {toBengaliDigits(
                      Math.floor(
                        currentInnings.allottedBalls / activeRules.ballsPerOver
                      )
                    )}{" "}
                    {bn.scorer.oversProgressSuffix})
                  </span>
                </div>
              ) : (
                <div className="text-base font-extrabold text-slate-700 mt-0.5">
                  {toBengaliDigits(activeRules.oversPerInnings)}{" "}
                  {bn.scorer.oversProgressSuffix} •{" "}
                  {toBengaliDigits(activeRules.playersPerTeam)}{" "}
                  {bn.publicHub.playersFormat}
                </div>
              )}
            </div>

            {currentInnings && (
              <div className="text-right shrink-0">
                <div className="text-[10px] font-bold text-slate-500 uppercase">
                  {bn.scorer.crrLabel}
                </div>
                <div className="text-base font-black text-[#0F172A]">
                  {toBengaliDigits(currentInnings.runRate.toFixed(2))}
                </div>
              </div>
            )}
          </div>

          {/* 2nd Innings Target / Chase Strip */}
          {currentInnings && currentInnings.target !== null && (
            <div className="rounded-xl bg-amber-50 border-2 border-amber-300 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-amber-950">
              <span>
                {bn.scorer.targetLabel}: {toBengaliDigits(currentInnings.target)}
              </span>
              {currentInnings.requiredRuns !== null &&
                currentInnings.ballsRemaining !== null && (
                  <span>
                    {bn.scorer.needRunsLabel}{" "}
                    {toBengaliDigits(currentInnings.requiredRuns)}{" "}
                    {bn.scorer.runsWord} ({toBengaliDigits(currentInnings.ballsRemaining)}{" "}
                    {bn.scorer.fromBallsWord})
                  </span>
                )}
              {currentInnings.requiredRunRate !== null && (
                <span>
                  {bn.scorer.rrrLabel}:{" "}
                  {toBengaliDigits(currentInnings.requiredRunRate.toFixed(2))}
                </span>
              )}
            </div>
          )}
        </section>

        {/* Lifecycle State Cards: NOT_STARTED / INNINGS_BREAK / SUPER_OVER_BREAK / COMPLETED */}
        {matchState.status === "NOT_STARTED" && (
          <section className="rounded-2xl bg-white border-2 border-emerald-300 p-4 space-y-3 shadow-xs">
            <Button
              type="button"
              disabled={queueStatus.isStaleEpoch}
              onClick={() => setActiveModal("OPENING_LINEUP")}
              className="w-full min-h-[56px] bg-emerald-600 hover:bg-emerald-700 text-white text-base font-extrabold rounded-xl shadow-sm"
            >
              {bn.scorer.startMatchBtn}
            </Button>
            <Link
              href={`/organizer/tournaments/${tournamentId}/matches/${matchId}/result`}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "w-full min-h-[48px] border-2 border-slate-300 text-[#0F172A] text-xs font-bold gap-1.5 rounded-xl"
              )}
            >
              <Trophy className="size-4 text-emerald-600" />
              <span>{bn.scorer.quickResultFallbackBtn}</span>
            </Link>
          </section>
        )}

        {matchState.status === "INNINGS_BREAK" && (
          <section className="rounded-2xl bg-white border-2 border-amber-400 p-4 space-y-3 shadow-xs">
            <div className="text-sm font-extrabold text-amber-950">
              {bn.scorer.inningsBreakTitle} •{" "}
              {bn.scorer.targetLabel}:{" "}
              {toBengaliDigits((currentInnings?.runs ?? 0) + 1)}
            </div>
            <Button
              type="button"
              disabled={queueStatus.isStaleEpoch}
              onClick={() => setActiveModal("OPENING_LINEUP")}
              className="w-full min-h-[56px] bg-emerald-600 hover:bg-emerald-700 text-white text-base font-extrabold rounded-xl"
            >
              {bn.scorer.startSecondInningsBtn}
            </Button>
          </section>
        )}

        {matchState.status === "SUPER_OVER_BREAK" && (
          <section className="rounded-2xl bg-white border-2 border-rose-400 p-4 space-y-3 shadow-xs">
            <div className="text-sm font-extrabold text-rose-950">
              {bn.scorer.superOverBreakTitle}
            </div>
            <Button
              type="button"
              disabled={queueStatus.isStaleEpoch}
              onClick={() => setActiveModal("OPENING_LINEUP")}
              className="w-full min-h-[56px] bg-rose-600 hover:bg-rose-700 text-white text-base font-extrabold rounded-xl"
            >
              {bn.scorer.startSuperOverBtn}
            </Button>
          </section>
        )}

        {matchState.status === "COMPLETED" && (
          <section className="rounded-2xl bg-emerald-50 border-2 border-emerald-500 p-4 space-y-3 shadow-xs">
            <div className="flex items-center gap-2 text-emerald-950 font-black text-base">
              <Trophy className="size-5 text-emerald-600 shrink-0" />
              <span>{bn.scorer.matchCompletedTitle}</span>
            </div>
            {resultWinText && (
              <p className="text-sm font-extrabold text-emerald-900">
                {resultWinText}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Link
                href={`/m/${matchId}`}
                className={cn(
                  buttonVariants(),
                  "min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5 rounded-xl"
                )}
              >
                <ExternalLink className="size-4" />
                <span>{bn.scorer.viewPublicScorecardBtn}</span>
              </Link>
              <Link
                href={`/organizer/tournaments/${tournamentId}/matches/${matchId}/result`}
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "min-h-[48px] bg-white border-2 border-slate-300 text-[#0F172A] font-bold text-xs gap-1.5 rounded-xl"
                )}
              >
                <span>{bn.quickResult.actionEditResult}</span>
              </Link>
            </div>
          </section>
        )}

        {/* Active Innings Crease & Bowler Cards */}
        {isKeypadActive && currentInnings && (
          <>
            {/* Missing Batter / Bowler Action Banners */}
            {currentInnings.needsBatterIn && (
              <div className="rounded-2xl border-2 border-rose-500 bg-rose-50 p-3 flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-rose-950">
                  {bn.scorer.needBatterInBanner}
                </span>
                <Button
                  type="button"
                  onClick={() => setActiveModal("BATTER_IN")}
                  className="min-h-[48px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shrink-0"
                >
                  {bn.scorer.selectNextBatterBtn}
                </Button>
              </div>
            )}

            {currentInnings.needsBowlerChange && (
              <div className="rounded-2xl border-2 border-amber-500 bg-amber-50 p-3 flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-amber-950">
                  {bn.scorer.needBowlerChangeBanner}
                </span>
                <Button
                  type="button"
                  onClick={() => setActiveModal("BOWLER_CHANGE")}
                  className="min-h-[48px] bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shrink-0"
                >
                  {bn.scorer.selectBowlerBtn}
                </Button>
              </div>
            )}

            {/* Striker & Non-Striker Crease Card */}
            <section className="rounded-2xl bg-white border-2 border-slate-200 p-3 space-y-2 shadow-xs">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                <span>{bn.scorer.creaseTitle}</span>
                {currentInnings.isLastManStanding && (
                  <Badge className="bg-amber-100 text-amber-950 border border-amber-300 text-[10px]">
                    {bn.scorer.lastManStandsBadge}
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {striker && (
                  <div className="rounded-xl border-2 border-emerald-500 bg-emerald-50/70 px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-black text-[#0F172A] truncate">
                        {striker.playerName} *
                      </div>
                      <div className="text-[10px] font-bold text-emerald-800">
                        {bn.scorer.strikerTag}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-black text-[#0F172A]">
                        {toBengaliDigits(striker.runs)} (
                        {toBengaliDigits(striker.ballsFaced)})
                      </div>
                      <div className="text-[10px] font-bold text-slate-600">
                        {toBengaliDigits(striker.fours)}×৪ •{" "}
                        {toBengaliDigits(striker.sixes)}×৬ • {bn.scorer.strikeRateShort}{" "}
                        {toBengaliDigits(striker.strikeRate.toFixed(0))}
                      </div>
                    </div>
                  </div>
                )}

                {nonStriker && (
                  <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#0F172A] truncate">
                        {nonStriker.playerName}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500">
                        {bn.scorer.nonStrikerTag}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-extrabold text-[#0F172A]">
                        {toBengaliDigits(nonStriker.runs)} (
                        {toBengaliDigits(nonStriker.ballsFaced)})
                      </div>
                      <div className="text-[10px] font-semibold text-slate-500">
                        {toBengaliDigits(nonStriker.fours)}×৪ •{" "}
                        {toBengaliDigits(nonStriker.sixes)}×৬
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Active Bowler & Over Ball-by-Ball Pills */}
            <section className="rounded-2xl bg-white border-2 border-slate-200 p-3 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-slate-500">
                    {bn.scorer.bowlerTitle} ({bowlingTeamName})
                  </div>
                  <div className="text-sm font-black text-[#0F172A] truncate">
                    {bowler ? bowler.playerName : bn.scorer.selectBowlerBtn}
                  </div>
                </div>

                {bowler ? (
                  <div className="text-right shrink-0">
                    <div className="text-xs font-black text-[#0F172A]">
                      {toBengaliDigits(bowler.oversFormatted)}-
                      {toBengaliDigits(bowler.maidens)}-
                      {toBengaliDigits(bowler.runsConceded)}-
                      {toBengaliDigits(bowler.wickets)}
                    </div>
                    <div className="text-[10px] font-bold text-slate-500">
                      {bn.scorer.econLabel}: {toBengaliDigits(bowler.economy.toFixed(1))}
                    </div>
                  </div>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setActiveModal("BOWLER_CHANGE")}
                    className="min-h-[48px] bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold"
                  >
                    {bn.scorer.selectBowlerBtn}
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                <span className="text-[11px] font-bold text-slate-600 mr-1">
                  {bn.scorer.thisOverLabel}
                </span>
                {currentInnings.currentOverEvents.length === 0 ? (
                  <span className="text-[11px] italic text-slate-400">
                    {bn.scorer.noBallsInOverYet}
                  </span>
                ) : (
                  currentInnings.currentOverEvents.map((ball) => {
                    const isBoundary =
                      ball.extraType === "NONE" &&
                      (ball.runsOffBat === 4 || ball.runsOffBat === 6);
                    const isExtra = ball.extraType !== "NONE";
                    return (
                      <span
                        key={ball.clientUuid}
                        className={cn(
                          "inline-flex items-center justify-center min-w-[32px] h-8 px-2 rounded-full text-xs font-black border",
                          ball.isWicket
                            ? "bg-rose-600 text-white border-rose-700"
                            : isBoundary
                              ? "bg-emerald-600 text-white border-emerald-700"
                              : isExtra
                                ? "bg-amber-100 text-amber-950 border-amber-400"
                                : "bg-slate-100 text-[#0F172A] border-slate-300"
                        )}
                      >
                        {toBengaliDigits(ball.label)}
                      </span>
                    );
                  })
                )}
              </div>
            </section>
          </>
        )}

        {/* Bottom Thumb-Zone Keypad (All buttons >= 48px x 48px) */}
        {isKeypadActive && (
          <section className="mt-auto pt-1 pb-2 space-y-2.5">
            {queueStatus.isStaleEpoch && (
              <div className="rounded-xl bg-rose-100 border border-rose-300 px-3 py-2 text-xs font-bold text-rose-900 text-center">
                {bn.scorer.staleLockedNotice}
              </div>
            )}

            {/* Primary Runs 0, 1, 2, 3, 4, 6 */}
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2, 3, 4, 6].map((run) => {
                const isBoundary = run === 4 || run === 6;
                return (
                  <button
                    key={run}
                    type="button"
                    disabled={!isReady || queueStatus.isStaleEpoch}
                    onClick={() => handleLegalRunTap(run)}
                    className={cn(
                      "min-h-[56px] min-w-[48px] rounded-2xl border-2 text-xl font-black transition-transform active:scale-95 disabled:opacity-50",
                      isBoundary
                        ? "bg-emerald-600 border-emerald-700 text-white shadow-sm"
                        : "bg-white border-slate-300 text-[#0F172A] hover:bg-slate-50 shadow-xs"
                    )}
                  >
                    {toBengaliDigits(run)}
                  </button>
                );
              })}
            </div>

            {/* Extras Row: Wide, No-Ball, Bye / Leg-Bye */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!isReady || queueStatus.isStaleEpoch}
                onClick={() => {
                  if (ensureReadyForBall()) setActiveModal("EXTRAS_WIDE");
                }}
                className="min-h-[52px] min-w-[48px] rounded-2xl border-2 border-amber-400 bg-amber-100 text-amber-950 text-xs font-extrabold px-1.5 active:scale-95 disabled:opacity-50"
              >
                {bn.scorer.wideBtn}
              </button>
              <button
                type="button"
                disabled={!isReady || queueStatus.isStaleEpoch}
                onClick={() => {
                  if (ensureReadyForBall()) setActiveModal("EXTRAS_NO_BALL");
                }}
                className="min-h-[52px] min-w-[48px] rounded-2xl border-2 border-amber-400 bg-amber-100 text-amber-950 text-xs font-extrabold px-1.5 active:scale-95 disabled:opacity-50"
              >
                {bn.scorer.noBallBtn}
              </button>
              <button
                type="button"
                disabled={!isReady || queueStatus.isStaleEpoch}
                onClick={() => {
                  if (ensureReadyForBall()) setActiveModal("EXTRAS_BYE");
                }}
                className="min-h-[52px] min-w-[48px] rounded-2xl border-2 border-amber-300 bg-amber-50 text-amber-950 text-xs font-extrabold px-1.5 active:scale-95 disabled:opacity-50"
              >
                {bn.scorer.byeLegByeBtn}
              </button>
            </div>

            {/* Wicket, Retired, Undo Row */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!isReady || queueStatus.isStaleEpoch}
                onClick={() => {
                  if (ensureReadyForBall()) setActiveModal("WICKET");
                }}
                className="min-h-[52px] min-w-[48px] rounded-2xl border-2 border-rose-700 bg-rose-600 text-white text-sm font-black px-2 shadow-sm active:scale-95 disabled:opacity-50"
              >
                {bn.scorer.wicketBtn}
              </button>
              <button
                type="button"
                disabled={!isReady || queueStatus.isStaleEpoch}
                onClick={() => setActiveModal("RETIRED")}
                className="min-h-[52px] min-w-[48px] rounded-2xl border-2 border-slate-300 bg-white text-[#0F172A] text-xs font-extrabold px-2 active:scale-95 disabled:opacity-50"
              >
                {bn.scorer.retiredBtn}
              </button>
              <button
                type="button"
                disabled={!isReady || queueStatus.isStaleEpoch || !lastUndoableEvent}
                onClick={handleUndoLast}
                className="min-h-[52px] min-w-[48px] rounded-2xl border-2 border-slate-900 bg-slate-900 text-white text-xs font-extrabold px-2 flex items-center justify-center gap-1 active:scale-95 disabled:opacity-40"
              >
                <RotateCcw className="size-3.5" />
                <span>{bn.scorer.undoBtn}</span>
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Modals & Drawers */}
      {activeModal === "OPENING_LINEUP" && (
        <OpeningLineupModal
          mode={openingConfig.mode}
          inningsNo={openingConfig.inningsNo}
          tournamentId={tournamentId}
          teamAId={teamAId}
          teamBId={teamBId}
          teamAName={teamAName}
          teamBName={teamBName}
          defaultBattingTeamId={openingConfig.defaultBattingTeamId}
          defaultBowlingTeamId={openingConfig.defaultBowlingTeamId}
          rules={activeRules}
          lineup={lineup}
          isOnline={isOnline}
          onPlayerAdded={addLineupPlayer}
          onConfirm={async (payload) => {
            if (openingConfig.mode === "MATCH_START") {
              await enqueueEvent({
                eventKind: "MATCH_START",
                teamAId,
                teamBId,
                tossWonByTeamId: payload.tossWonByTeamId,
                tossDecision: payload.tossDecision,
                allottedBalls: payload.allottedBalls,
              });
            }
            await enqueueEvent({
              eventKind: "INNINGS_START",
              inningsNo: openingConfig.inningsNo,
              isSuperOver: payload.isSuperOver,
              battingTeamId: payload.battingTeamId,
              bowlingTeamId: payload.bowlingTeamId,
              allottedBalls: payload.allottedBalls,
              strikerId: payload.strikerId,
              nonStrikerId: payload.nonStrikerId,
              bowlerId: payload.bowlerId,
            });
            setActiveModal(null);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === "WICKET" && currentInnings && (
        <WicketModal
          innings={currentInnings}
          rules={activeRules}
          lineup={lineup}
          onConfirm={async (payload) => {
            const isRunOut = payload.wicketType === "RUN_OUT";
            const runsOffBat =
              payload.extraType === "NONE" && isRunOut
                ? payload.runsRan
                : payload.extraType === "NO_BALL" && isRunOut
                  ? payload.runsRan
                  : 0;
            const extraRuns =
              payload.extraType === "WIDE"
                ? activeRules.wideRuns + payload.runsRan
                : payload.extraType === "NO_BALL"
                  ? activeRules.noBallRuns
                  : payload.extraType === "BYE" || payload.extraType === "LEG_BYE"
                    ? payload.runsRan
                    : 0;
            const isLegalDelivery =
              payload.extraType === "WIDE"
                ? !activeRules.wideRebowl
                : payload.extraType === "NO_BALL"
                  ? !activeRules.noBallRebowl
                  : true;

            await enqueueEvent({
              eventKind: "BALL",
              inningsNo: currentInnings.inningsNo,
              runsOffBat,
              runsRan: payload.runsRan,
              extraType: payload.extraType,
              extraRuns,
              isLegalDelivery,
              isWicket: true,
              wicketType: payload.wicketType,
              outPlayerId: payload.outPlayerId,
              fielderId: payload.fielderId,
              crossedOnWicket: payload.crossedOnWicket,
              isBoundary: false,
            });

            if (payload.nextBatterId) {
              await enqueueEvent({
                eventKind: "BATTER_IN",
                inningsNo: currentInnings.inningsNo,
                incomingPlayerId: payload.nextBatterId,
              });
            }
            setActiveModal(null);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === "BOWLER_CHANGE" && currentInnings && (
        <BowlerChangeModal
          innings={currentInnings}
          rules={activeRules}
          lineup={lineup}
          onSelectBowler={async (bowlerId) => {
            await enqueueEvent({
              eventKind: "BOWLER_CHANGE",
              inningsNo: currentInnings.inningsNo,
              incomingPlayerId: bowlerId,
            });
            setActiveModal(null);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === "BATTER_IN" && currentInnings && (
        <BatterInModal
          innings={currentInnings}
          lineup={lineup}
          onSelectBatter={async (batterId) => {
            await enqueueEvent({
              eventKind: "BATTER_IN",
              inningsNo: currentInnings.inningsNo,
              incomingPlayerId: batterId,
            });
            setActiveModal(null);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === "RETIRED" && currentInnings && (
        <RetiredModal
          innings={currentInnings}
          lineup={lineup}
          onConfirm={async (payload) => {
            await enqueueEvent({
              eventKind: "RETIRED",
              inningsNo: currentInnings.inningsNo,
              outgoingPlayerId: payload.outgoingPlayerId,
              retiredReason: payload.retiredReason,
              incomingPlayerId: payload.incomingPlayerId,
            });
            setActiveModal(null);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {(activeModal === "EXTRAS_WIDE" ||
        activeModal === "EXTRAS_NO_BALL" ||
        activeModal === "EXTRAS_BYE") &&
        currentInnings && (
          <ExtrasModal
            initialKind={
              activeModal === "EXTRAS_WIDE"
                ? "WIDE"
                : activeModal === "EXTRAS_NO_BALL"
                  ? "NO_BALL"
                  : "BYE_OR_LEGBYE"
            }
            rules={activeRules}
            onConfirm={async (payload) => {
              const isLegalDelivery =
                payload.extraType === "WIDE"
                  ? !activeRules.wideRebowl
                  : payload.extraType === "NO_BALL"
                    ? !activeRules.noBallRebowl
                    : true;
              await enqueueEvent({
                eventKind: "BALL",
                inningsNo: currentInnings.inningsNo,
                runsOffBat: payload.runsOffBat,
                runsRan: payload.runsRan,
                extraType: payload.extraType,
                extraRuns: payload.extraRuns,
                isLegalDelivery,
                isWicket: false,
              });
              setActiveModal(null);
            }}
            onClose={() => setActiveModal(null)}
          />
        )}

      {activeModal === "TAKEOVER" && (
        <TakeoverConfirmModal
          submitting={takeoverBusy}
          errorMsg={takeoverError}
          onConfirm={handleTakeoverConfirm}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Menu, Sync, Takeover, Backup & Quick Result Fallback Drawer */}
      {activeModal === "MENU_DRAWER" && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4 overflow-y-auto">
          <div className="bg-white text-[#0F172A] w-full max-w-lg rounded-t-2xl sm:rounded-2xl border-t-2 sm:border-2 border-slate-200 p-4 sm:p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                {bn.scorer.optionsBtn}
              </h3>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setActiveModal(null)}
                className="min-h-[48px] min-w-[48px] p-0 text-slate-600"
              >
                <X className="size-5" />
              </Button>
            </div>

            {/* Sync & Storage Status */}
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <span>
                  {bn.offline.pendingEventsLabel}{" "}
                  {toBengaliDigits(queueStatus.pendingCount)}
                </span>
                <span>
                  {bn.offline.lastSyncedSeqLabel}{" "}
                  {toBengaliDigits(queueStatus.lastSyncedSeq)}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                <HardDrive className="size-3.5 text-emerald-600" />
                <span>
                  {storagePersisted
                    ? bn.offline.storagePersisted
                    : bn.offline.storageNotPersisted}
                </span>
              </div>

              <Button
                type="button"
                disabled={
                  !isReady ||
                  isSyncing ||
                  !isOnline ||
                  queueStatus.isStaleEpoch ||
                  queueStatus.pendingCount === 0
                }
                onClick={syncNow}
                className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold gap-2"
              >
                <CloudUpload className="size-4" />
                <span>
                  {isSyncing ? bn.offline.syncing : bn.offline.syncNowBtn}
                </span>
              </Button>
            </div>

            {/* Take Over Scoring (scorerEpoch++) */}
            <Button
              type="button"
              variant="outline"
              disabled={!isOnline}
              onClick={() => setActiveModal("TAKEOVER")}
              className="w-full min-h-[48px] border-2 border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100 text-xs font-extrabold gap-2"
            >
              <ShieldAlert className="size-4 text-amber-700" />
              <span>{bn.scorer.takeoverBtn}</span>
            </Button>

            {/* Manual End Innings */}
            {isKeypadActive && (
              <Button
                type="button"
                variant="outline"
                disabled={queueStatus.isStaleEpoch}
                onClick={handleEndInningsManual}
                className="w-full min-h-[48px] border-2 border-slate-300 text-[#0F172A] text-xs font-bold gap-2"
              >
                <Flag className="size-4 text-slate-600" />
                <span>{bn.scorer.endInningsBtn}</span>
              </Button>
            )}

            {/* JSON Backup Export / Copy */}
            <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
              <div className="text-xs font-extrabold text-[#0F172A]">
                {bn.offline.backupSectionTitle}
              </div>
              <p className="text-[11px] text-slate-600">
                {bn.offline.backupSectionDesc}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCopyBackup}
                  className="min-h-[48px] border-2 border-slate-300 text-[#0F172A] text-xs font-bold gap-1.5"
                >
                  {copiedBackup ? (
                    <Check className="size-4 text-emerald-600" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                  <span className="truncate">
                    {copiedBackup ? bn.offline.exportCopied : bn.offline.exportCopyBtn}
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={downloadBackup}
                  className="min-h-[48px] border-2 border-slate-300 text-[#0F172A] text-xs font-bold gap-1.5"
                >
                  <Download className="size-4" />
                  <span className="truncate">{bn.offline.exportDownloadBtn}</span>
                </Button>
              </div>
            </div>

            {/* Mid-match Quick Result Fallback */}
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2">
              <p className="text-[11px] text-slate-600">
                {bn.scorer.quickResultFallbackHint}
              </p>
              <Link
                href={`/organizer/tournaments/${tournamentId}/matches/${matchId}/result`}
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "w-full min-h-[48px] bg-white border-2 border-slate-300 text-[#0F172A] text-xs font-extrabold gap-2"
                )}
              >
                <Trophy className="size-4 text-emerald-600" />
                <span>{bn.scorer.quickResultFallbackBtn}</span>
              </Link>
            </div>

            {authMode === "PIN_STAFF" && (
              <Button
                type="button"
                variant="outline"
                onClick={handlePinLogout}
                className="w-full min-h-[48px] border-2 border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-extrabold gap-2"
              >
                <LogOut className="size-4" />
                <span>{bn.scorerPin.logoutPinBtn}</span>
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

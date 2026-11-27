"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { formatDigits, formatLocalizedDate } from "@/lib/i18n/config";
import { Card, CardContent } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Calendar,
  MapPin,
  Trophy,
  Dices,
  ListOrdered,
  Sparkles,
  Edit2,
  AlertCircle,
  CheckCircle2,
  PlusCircle,
  RotateCcw,
  Check,
  Printer,
  KeyRound,
  Radio,
  Image as ImageIcon,
  Trash2,
  Eye,
  EyeOff,
  RefreshCw,
  Copy,
} from "lucide-react";
import { InfoHint } from "@/components/ui/info-hint";
import { FixtureMode } from "@/lib/fixture/fixture-schema";
import { createPrng, shuffleArray, generateDrawSeed } from "@/lib/fixture/draw-prng";
import { ScorerPinManager } from "@/components/scorer/scorer-pin-manager";
import { ShareCardModal } from "@/components/cards/share-card-modal";
import type { DayFixtureListCardData } from "@/lib/cards/canvas-card";

export interface FixtureTeam {
  id: string;
  name: string;
  shortName: string;
  themeColor?: string | null;
  joinCode?: string;
  registrationOrder?: number | null;
  groupName?: string | null;
  isEliminated: boolean;
  _count?: {
    squad: number;
  };
}

export interface FixtureInningsSummary {
  inningsNo: number;
  battingTeamId: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  isCompleted: boolean;
}

export interface FixtureMatch {
  id: string;
  matchNo: number;
  roundNumber: number;
  roundName: string;
  bracketPosition?: number | null;
  isBye: boolean;
  groundName?: string | null;
  scheduledAt?: string | Date | null;
  status: "SCHEDULED" | "LIVE" | "COMPLETED" | "ABANDONED" | "WALKOVER";
  resultType?: string | null;
  winnerTeamId?: string | null;
  teamA?: FixtureTeam | null;
  teamB?: FixtureTeam | null;
  winnerTeam?: { id: string; name: string; shortName: string } | null;
  innings?: FixtureInningsSummary[];
}

export interface RoundGroup {
  roundNumber: number;
  roundName: string;
  isCompleted: boolean;
  matches: FixtureMatch[];
}

export interface FixturesDashboardProps {
  tournamentId: string;
  tournamentName: string;
  isOwner?: boolean;
  initialRounds: RoundGroup[];
  advancingTeams: { id: string; name: string; shortName: string }[];
  eliminatedTeams: { id: string; name: string; shortName: string }[];
  approvedTeams: { id: string; name: string; shortName: string; registrationOrder?: number | null }[];
}

export function FixturesDashboard({
  tournamentId,
  tournamentName,
  isOwner = false,
  initialRounds,
  advancingTeams: initialAdvancing,
  eliminatedTeams: initialEliminated,
  approvedTeams,
}: FixturesDashboardProps) {
  const dict = useDict();
  const locale = useLocale();
  const [rounds, setRounds] = useState<RoundGroup[]>(initialRounds);
  const [activeRoundNumber, setActiveRoundNumber] = useState<number>(
    rounds.length > 0 ? rounds[rounds.length - 1].roundNumber : 1
  );
  const [advancingTeams, setAdvancingTeams] = useState(initialAdvancing);
  const [eliminatedTeams, setEliminatedTeams] = useState(initialEliminated);

  // Modal states
  const [showGenModal, setShowGenModal] = useState(false);
  const [genMode, setGenMode] = useState<FixtureMode>("REGISTRATION_ORDER");
  const [selectedByes, setSelectedByes] = useState<string[]>([]);
  const [selectedLuckyLosers, setSelectedLuckyLosers] = useState<string[]>([]);
  const [defaultGround, setDefaultGround] = useState("");
  const [defaultTime, setDefaultTime] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual pairs state
  const [manualPairs, setManualPairs] = useState<{ teamAId: string; teamBId: string }[]>([]);

  // Schedule modal state
  const [scheduleMatch, setScheduleMatch] = useState<FixtureMatch | null>(null);
  const [editGround, setEditGround] = useState("");
  const [editTime, setEditTime] = useState("");

  // Walkover modal state
  const [walkoverMatch, setWalkoverMatch] = useState<FixtureMatch | null>(null);
  const [walkoverWinnerId, setWalkoverWinnerId] = useState<string>("");

  // Scorer PIN-link manager modal state
  const [showPinManager, setShowPinManager] = useState(false);
  const [pinDefaultMatchId, setPinDefaultMatchId] = useState<string | null>(null);

  // Target bracket size & one-page day fixture-list card state
  const [targetSize, setTargetSize] = useState<number | null>(null);
  const [showDayFixturesCard, setShowDayFixturesCard] = useState(false);

  // Batch 2: Lottery seed & preview, safe recreate modal
  const [drawSeed, setDrawSeed] = useState<string>("");
  const [copiedSeed, setCopiedSeed] = useState<boolean>(false);
  const [showLotteryPreview, setShowLotteryPreview] = useState<boolean>(true);
  const [showRecreateConfirmModal, setShowRecreateConfirmModal] = useState<boolean>(false);

  const refreshFixtures = async () => {
    try {
      const res = await fetch(`/api/tournaments/${tournamentId}/fixtures`);
      if (res.ok) {
        const data = await res.json();
        if (data.rounds) {
          setRounds(data.rounds);
          if (data.rounds.length > 0 && !data.rounds.some((r: RoundGroup) => r.roundNumber === activeRoundNumber)) {
            setActiveRoundNumber(data.rounds[data.rounds.length - 1].roundNumber);
          }
        }
        if (data.advancingTeams) setAdvancingTeams(data.advancingTeams);
        if (data.eliminatedTeams) setEliminatedTeams(data.eliminatedTeams);
      }
    } catch {
      // background refresh silent fail
    }
  };

  const activeRound = rounds.find((r) => r.roundNumber === activeRoundNumber);
  const isHighestRound = rounds.length > 0 && activeRoundNumber === rounds[rounds.length - 1].roundNumber;
  const canSetupNextRound = rounds.length === 0 || (isHighestRound && activeRound?.isCompleted && advancingTeams.length >= 2);
  const nextTargetRoundNumber = rounds.length === 0 ? 1 : rounds[rounds.length - 1].roundNumber + 1;

  // Open fixture generation modal
  const openGenerateModal = (targetRound: number) => {
    setSelectedByes([]);
    setSelectedLuckyLosers([]);
    setTargetSize(null);
    setGenMode("REGISTRATION_ORDER");
    setDrawSeed(generateDrawSeed(targetRound));
    setShowLotteryPreview(true);
    setDefaultGround("");
    setDefaultTime("");
    setErrorMsg(null);

    // Default manual pairs if manual mode
    const pool = targetRound === 1 ? approvedTeams : advancingTeams;
    if (pool.length >= 2) {
      setManualPairs([{ teamAId: pool[0].id, teamBId: pool[1].id }]);
    } else {
      setManualPairs([]);
    }

    setShowGenModal(true);
  };

  const handleGenerateSubmit = async (recreate = false) => {
    setIsSubmitting(true);
    setErrorMsg(null);

    const targetRound = recreate ? activeRoundNumber : nextTargetRoundNumber;

    try {
      const payload: Record<string, unknown> = {
        roundNumber: targetRound,
        mode: genMode,
        byeTeamIds: selectedByes,
        luckyLoserTeamIds: selectedLuckyLosers,
        recreate,
      };

      if (genMode === "DIGITAL_LOTTERY" && drawSeed.trim()) {
        payload.drawSeed = drawSeed.trim();
      }

      if (targetSize !== null) {
        payload.targetSize = targetSize;
      }

      if (defaultGround.trim()) {
        payload.defaultGroundName = defaultGround.trim();
      }
      if (defaultTime) {
        payload.defaultScheduledAt = new Date(defaultTime).toISOString();
      }

      if (genMode === "MANUAL") {
        payload.manualPairs = manualPairs;
      }

      const res = await fetch(`/api/tournaments/${tournamentId}/fixtures`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || dict.common.error);
      }

      setShowGenModal(false);
      await refreshFixtures();
      setActiveRoundNumber(targetRound);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : dict.common.error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateSchedule = async () => {
    if (!scheduleMatch) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch(
        `/api/tournaments/${tournamentId}/matches/${scheduleMatch.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            groundName: editGround.trim() || null,
            scheduledAt: editTime ? new Date(editTime).toISOString() : null,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || dict.common.error);

      setScheduleMatch(null);
      await refreshFixtures();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : dict.common.error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleWalkoverSubmit = async () => {
    if (!walkoverMatch || !walkoverWinnerId) return;
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch(
        `/api/tournaments/${tournamentId}/matches/${walkoverMatch.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "WALKOVER",
            winnerTeamId: walkoverWinnerId,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || dict.common.error);

      setWalkoverMatch(null);
      await refreshFixtures();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : dict.common.error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const eligiblePoolForNewRound =
    nextTargetRoundNumber === 1 ? approvedTeams : advancingTeams;

  // Manual mode coverage helpers
  const assignedTeamIds = React.useMemo(() => {
    const set = new Set<string>();
    for (const p of manualPairs) {
      if (p.teamAId) set.add(p.teamAId);
      if (p.teamBId) set.add(p.teamBId);
    }
    return set;
  }, [manualPairs]);

  const uncoveredTeams = React.useMemo(() => {
    return eligiblePoolForNewRound.filter(
      (t) => !assignedTeamIds.has(t.id) && !selectedByes.includes(t.id)
    );
  }, [eligiblePoolForNewRound, assignedTeamIds, selectedByes]);

  const autoPairRemainingTeams = () => {
    const remaining = [...uncoveredTeams];
    const newPairs = [...manualPairs];
    const newByes = [...selectedByes];

    for (let i = 0; i < remaining.length; i += 2) {
      if (i + 1 < remaining.length) {
        newPairs.push({
          teamAId: remaining[i].id,
          teamBId: remaining[i + 1].id,
        });
      } else {
        // Odd team gets a Bye
        newByes.push(remaining[i].id);
      }
    }
    setManualPairs(newPairs);
    setSelectedByes(newByes);
  };

  const autoAssignRemainingByes = () => {
    setSelectedByes([...selectedByes, ...uncoveredTeams.map((t) => t.id)]);
  };

  const removeManualPair = (index: number) => {
    setManualPairs(manualPairs.filter((_, i) => i !== index));
  };

  // Digital Lottery live preview computation
  const lotteryPreview = React.useMemo(() => {
    if (genMode !== "DIGITAL_LOTTERY") return null;

    const basePool = eligiblePoolForNewRound;
    const luckyLoserPool = eliminatedTeams.filter((t) =>
      selectedLuckyLosers.includes(t.id)
    );
    const combinedCandidates = [...basePool, ...luckyLoserPool];
    if (combinedCandidates.length < 2) return null;

    const currentByeSet = new Set(selectedByes);
    const effectiveSeed = drawSeed.trim() || generateDrawSeed(nextTargetRoundNumber);
    const rng = createPrng(effectiveSeed);

    if (
      targetSize &&
      currentByeSet.size === 0 &&
      combinedCandidates.length > targetSize &&
      combinedCandidates.length < targetSize * 2
    ) {
      const byesNeeded = targetSize * 2 - combinedCandidates.length;
      const candidatePool = shuffleArray(combinedCandidates, rng);
      for (let i = 0; i < byesNeeded && i < candidatePool.length; i++) {
        currentByeSet.add(candidatePool[i].id);
      }
    }

    const byeTeamsList = combinedCandidates.filter((t) => currentByeSet.has(t.id));
    const playingTeamsList = combinedCandidates.filter((t) => !currentByeSet.has(t.id));

    const shuffled = shuffleArray(playingTeamsList, rng);
    const previewPairs: Array<{ teamA: { id: string; name: string }; teamB: { id: string; name: string } }> = [];

    for (let i = 0; i < shuffled.length; i += 2) {
      if (i + 1 < shuffled.length) {
        previewPairs.push({
          teamA: shuffled[i],
          teamB: shuffled[i + 1],
        });
      } else {
        byeTeamsList.push(shuffled[i]);
      }
    }

    return {
      seed: effectiveSeed,
      pairs: previewPairs,
      byes: byeTeamsList,
    };
  }, [
    genMode,
    eligiblePoolForNewRound,
    eliminatedTeams,
    selectedLuckyLosers,
    selectedByes,
    drawSeed,
    targetSize,
    nextTargetRoundNumber,
  ]);

  return (
    <div className="space-y-6">
      {/* Top Header & Action Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="size-5 text-emerald-600" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {tournamentName ? `${tournamentName} — ${dict.fixtures.title}` : dict.fixtures.title}
            </h2>
            <InfoHint
              content={dict.fixtures.infoContent}
              label={dict.fixtures.infoLabel}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {rounds.length === 0
              ? dict.fixtures.firstRoundPrompt
              : dict.fixtures.roundsCreatedSummary(formatDigits(rounds.length, locale))}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isOwner && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setPinDefaultMatchId(null);
                setShowPinManager(true);
              }}
              className="min-h-[44px] text-xs border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl gap-1.5"
            >
              <KeyRound className="size-3.5 text-emerald-600" />
              <span>{dict.scorerPin.openManagerBtn}</span>
            </Button>
          )}

          {rounds.length === 0 ? (
            <Button
              onClick={() => openGenerateModal(1)}
              className="min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 rounded-xl font-medium px-4 shadow-xs"
            >
              <PlusCircle className="size-4" />
              <span>{dict.fixtures.generateFixturesBtn}</span>
            </Button>
          ) : (
            <>
              {canSetupNextRound && (
                <Button
                  onClick={() => openGenerateModal(nextTargetRoundNumber)}
                  className="min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 rounded-xl font-medium px-4 shadow-xs"
                >
                  <Sparkles className="size-4" />
                  <span>{dict.fixtures.nextRoundBtn}</span>
                </Button>
              )}

              {activeRound && activeRound.matches.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowDayFixturesCard(true)}
                  className="min-h-[44px] text-xs border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl gap-1.5"
                >
                  <ImageIcon className="size-3.5 text-slate-600 dark:text-slate-400" />
                  <span>{dict.cards.dayFixtureListBtn}</span>
                </Button>
              )}

              {/* Recreate round button if all matches in active round are scheduled */}
              {activeRound &&
                !activeRound.matches.some(
                  (m) =>
                    m.status === "COMPLETED" ||
                    m.status === "LIVE" ||
                    m.status === "WALKOVER" ||
                    m.status === "ABANDONED"
                ) && (
                  <Button
                    onClick={() => setShowRecreateConfirmModal(true)}
                    variant="outline"
                    size="sm"
                    className="min-h-[44px] text-xs border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl gap-1.5"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>{dict.fixtures.recreateRoundBtn}</span>
                  </Button>
                )}
            </>
          )}
        </div>
      </div>

      {/* Awkward Count Helper Notice (3 or 6 teams remaining) */}
      {isHighestRound && activeRound?.isCompleted && (
        <>
          {advancingTeams.length === 3 && (
            <div className="bg-amber-50/80 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 rounded-2xl p-3.5 text-xs flex items-start gap-2.5">
              <AlertCircle className="size-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{dict.fixtures.threeTeamNotice}</p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                  {dict.fixtures.threeTeamActionHint}
                </p>
              </div>
            </div>
          )}

          {advancingTeams.length === 6 && (
            <div className="bg-emerald-50/80 dark:bg-emerald-950/20 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 rounded-2xl p-3.5 text-xs flex items-start gap-2.5">
              <AlertCircle className="size-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{dict.fixtures.sixTeamNotice}</p>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 mt-0.5">
                  {dict.fixtures.sixTeamActionHint}
                </p>
              </div>
            </div>
          )}
        </>
      )}

      {/* Round-Wise Tabs */}
      {rounds.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800 scrollbar-none">
          {rounds.map((round) => (
            <button
              key={round.roundNumber}
              onClick={() => setActiveRoundNumber(round.roundNumber)}
              className={`px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-2 cursor-pointer ${
                activeRoundNumber === round.roundNumber
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-foreground hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <span>{round.roundName}</span>
              {round.isCompleted ? (
                <CheckCircle2 className="size-3.5 text-emerald-200" />
              ) : (
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded-md font-mono ${
                    activeRoundNumber === round.roundNumber
                      ? "bg-emerald-700/60 text-emerald-100"
                      : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {formatDigits(round.matches.length, locale)}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Matches Grid for Active Round */}
      {rounds.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center space-y-3">
          <div className="size-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <Trophy className="size-6" />
          </div>
          <p className="text-sm font-semibold text-foreground">
            {dict.fixtures.noMatchesYet}
          </p>
          <Button
            onClick={() => openGenerateModal(1)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
          >
            <PlusCircle className="size-4" />
            <span>{dict.fixtures.generateFixturesBtn}</span>
          </Button>
        </div>
      ) : activeRound ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">
              {dict.fixtures.roundMatchesSummary(
                activeRound.roundName,
                formatDigits(activeRound.matches.length, locale)
              )}
            </span>
            <span>
              {activeRound.isCompleted ? (
                <span className="text-emerald-600 font-medium">
                  {dict.fixtures.allMatchesCompleted}
                </span>
              ) : (
                <span className="text-amber-600 font-medium">
                  {dict.fixtures.roundInProgress}
                </span>
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeRound.matches.map((match) => (
              <Card
                key={match.id}
                className="overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors"
              >
                <div className="bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {dict.fixtures.matchNumber} {formatDigits(match.matchNo, locale)}
                  </span>
                  <div className="flex items-center gap-2">
                    {match.isBye ? (
                      <Badge variant="outline" className="border-emerald-300 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 text-[10px] font-medium">
                        {dict.rounds.byeBadge}
                      </Badge>
                    ) : match.status === "WALKOVER" ? (
                      <Badge variant="outline" className="border-rose-300 text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 text-[10px] font-medium">
                        {dict.results.walkover}
                      </Badge>
                    ) : match.status === "COMPLETED" ? (
                      <Badge variant="outline" className="border-slate-300 text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 text-[10px] font-medium">
                        {dict.match.statusCompleted}
                      </Badge>
                    ) : match.status === "LIVE" ? (
                      <Badge variant="outline" className="border-emerald-500 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-[10px] font-medium animate-pulse">
                        {dict.fixtures.liveBadge}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-[10px] font-medium">
                        {dict.match.statusScheduled}
                      </Badge>
                    )}
                  </div>
                </div>

                <CardContent className="p-4 space-y-3">
                  {match.isBye ? (
                    /* Bye Card Display */
                    <div className="py-2 flex items-center justify-between bg-emerald-50/50 dark:bg-emerald-950/20 p-3 rounded-xl border border-emerald-200 dark:border-emerald-800">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="size-3 rounded-full shrink-0"
                          style={{
                            backgroundColor:
                              match.teamA?.themeColor || "#16a34a",
                          }}
                        />
                        <div>
                          <p className="text-sm font-bold text-foreground">
                            {match.teamA?.name}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {dict.fixtures.idPrefix} {match.teamA?.shortName}
                          </p>
                        </div>
                      </div>
                      <Badge className="bg-emerald-600 text-white text-[10px] font-medium">
                        {dict.fixtures.byeAdvanceLabel}
                      </Badge>
                    </div>
                  ) : (
                    /* Regular Match Head-to-Head */
                    <div className="space-y-2">
                      {/* Team A */}
                      <div
                        className={`flex items-center justify-between p-2.5 rounded-xl transition-colors ${
                          match.winnerTeamId === match.teamA?.id
                            ? "bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 font-semibold text-slate-900 dark:text-white"
                            : match.winnerTeamId && match.winnerTeamId !== match.teamA?.id
                            ? "opacity-60 line-through text-slate-500"
                            : "bg-slate-50/70 dark:bg-slate-800/40 text-foreground"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className="size-2.5 rounded-full shrink-0"
                            style={{
                              backgroundColor:
                                match.teamA?.themeColor || "#16a34a",
                            }}
                          />
                          <span className="text-xs sm:text-sm font-medium">
                            {match.teamA?.name}
                          </span>
                        </div>
                        {match.winnerTeamId === match.teamA?.id && (
                          <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0 font-medium">
                            {dict.fixtures.winnerBadge}
                          </Badge>
                        )}
                      </div>

                      <div className="text-center text-[10px] text-muted-foreground font-semibold py-0.5">
                        {dict.match.vs}
                      </div>

                      {/* Team B */}
                      <div
                        className={`flex items-center justify-between p-2.5 rounded-xl transition-colors ${
                          match.winnerTeamId === match.teamB?.id
                            ? "bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 font-semibold text-slate-900 dark:text-white"
                            : match.winnerTeamId && match.winnerTeamId !== match.teamB?.id
                            ? "opacity-60 line-through text-slate-500"
                            : "bg-slate-50/70 dark:bg-slate-800/40 text-foreground"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className="size-2.5 rounded-full shrink-0"
                            style={{
                              backgroundColor:
                                match.teamB?.themeColor || "#2563eb",
                            }}
                          />
                          <span className="text-xs sm:text-sm font-medium">
                            {match.teamB?.name}
                          </span>
                        </div>
                        {match.winnerTeamId === match.teamB?.id && (
                          <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0 font-medium">
                            {dict.fixtures.winnerBadge}
                          </Badge>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Schedule & Ground Info */}
                  {!match.isBye && (
                    <div className="flex flex-wrap items-center justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-muted-foreground gap-2">
                      <div className="flex items-center gap-3">
                        {match.groundName && (
                          <span className="flex items-center gap-1">
                            <MapPin className="size-3 text-emerald-600" />
                            <span>{match.groundName}</span>
                          </span>
                        )}
                        {match.scheduledAt && (
                          <span className="flex items-center gap-1">
                            <Calendar className="size-3 text-emerald-600" />
                            <span>{formatLocalizedDate(match.scheduledAt, locale)}</span>
                          </span>
                        )}
                        {!match.groundName && !match.scheduledAt && (
                          <span className="italic text-slate-400">
                            {dict.fixtures.unscheduledLabel}
                          </span>
                        )}
                      </div>

                      {/* Action buttons (only if scheduled or live) */}
                      {(match.status === "SCHEDULED" || match.status === "LIVE") && (
                        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                          <Link
                            href={`/organizer/tournaments/${tournamentId}/matches/${match.id}/result`}
                            className={cn(
                              buttonVariants({ size: "sm" }),
                              "min-h-[44px] text-xs px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-xl gap-1.5 shadow-xs"
                            )}
                          >
                            <Trophy className="size-3.5" />
                            <span>{dict.quickResult.actionEnterResult}</span>
                          </Link>

                          <Link
                            href={`/scorer/${match.id}`}
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                              "min-h-[44px] text-xs px-2.5 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium rounded-xl gap-1.5"
                            )}
                          >
                            <Radio className="size-3.5 text-emerald-600" />
                            <span>{dict.scorer.liveScoreBtn}</span>
                          </Link>

                          {isOwner && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setPinDefaultMatchId(match.id);
                                setShowPinManager(true);
                              }}
                              title={dict.scorerPin.openManagerBtn}
                              className="min-h-[44px] text-xs px-2.5 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium rounded-xl gap-1"
                            >
                              <KeyRound className="size-3.5" />
                              <span>{dict.fixtures.pinShort}</span>
                            </Button>
                          )}

                          <Link
                            href={`/organizer/tournaments/${tournamentId}/print-sheet?matchId=${match.id}`}
                            title={dict.fixtures.printScoresheetTitle}
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                              "min-h-[44px] text-xs px-2.5 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium rounded-xl gap-1"
                            )}
                          >
                            <Printer className="size-3.5" />
                            <span>{dict.fixtures.scoresheetShort}</span>
                          </Link>

                          <Button
                            onClick={() => {
                              setScheduleMatch(match);
                              setEditGround(match.groundName || "");
                              setEditTime(
                                match.scheduledAt
                                  ? new Date(match.scheduledAt)
                                      .toISOString()
                                      .slice(0, 16)
                                  : ""
                              );
                            }}
                            variant="ghost"
                            size="sm"
                            className="min-h-[44px] text-xs px-2.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl gap-1"
                          >
                            <Edit2 className="size-3.5" />
                            <span>{dict.fixtures.timeAndGroundShort}</span>
                          </Button>

                          <Button
                            onClick={() => {
                              setWalkoverMatch(match);
                              setWalkoverWinnerId(match.teamA?.id || "");
                            }}
                            variant="ghost"
                            size="sm"
                            className="min-h-[44px] text-xs px-2.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl"
                          >
                            <span>{dict.fixtures.walkoverShort}</span>
                          </Button>
                        </div>
                      )}

                      {/* Completed match actions: print sheet, edit result, view card & share */}
                      {match.status === "COMPLETED" && (
                        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                          <Link
                            href={`/m/${match.id}`}
                            title={dict.fixtures.shareCardTitle}
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                              "min-h-[44px] text-xs px-2.5 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium rounded-xl gap-1.5"
                            )}
                          >
                            <Sparkles className="size-3.5 text-emerald-600" />
                            <span>{dict.fixtures.shareCardShort}</span>
                          </Link>

                          <Link
                            href={`/organizer/tournaments/${tournamentId}/print-sheet?matchId=${match.id}`}
                            title={dict.fixtures.printScoresheetTitle}
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                              "min-h-[44px] text-xs px-2.5 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium rounded-xl gap-1"
                            )}
                          >
                            <Printer className="size-3.5" />
                            <span>{dict.fixtures.scoresheetShort}</span>
                          </Link>

                          <Link
                            href={`/organizer/tournaments/${tournamentId}/matches/${match.id}/result`}
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                              "min-h-[44px] text-xs px-2.5 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium rounded-xl gap-1"
                            )}
                          >
                            <Edit2 className="size-3.5" />
                            <span>{dict.quickResult.actionEditResult}</span>
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {/* Modal: Generate Fixtures */}
      {showGenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-lg rounded-2xl shadow-2xl p-4 sm:p-6 space-y-4 my-6">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  {nextTargetRoundNumber === 1
                    ? dict.fixtures.firstRoundModalTitle
                    : dict.fixtures.nthRoundModalTitle(formatDigits(nextTargetRoundNumber, locale))}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {dict.fixtures.eligibleTeamsCount(formatDigits(eligiblePoolForNewRound.length, locale))}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowGenModal(false)}
                className="min-w-[44px] min-h-[44px] p-0 rounded-xl"
              >
                ✕
              </Button>
            </div>

            {errorMsg && (
              <div className="p-3 text-xs bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-xl flex items-start gap-2">
                <AlertCircle className="size-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Mode selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">
                  {dict.fixtures.modeTitle}
                </label>
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setGenMode("REGISTRATION_ORDER")}
                  className={`min-h-[44px] p-3 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                    genMode === "REGISTRATION_ORDER"
                      ? "border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-950 dark:text-emerald-100"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <ListOrdered className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-xs font-bold text-foreground">
                      {dict.fixtures.modeRegOrder}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {dict.fixtures.modeRegOrderDesc}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGenMode("DIGITAL_LOTTERY");
                    if (!drawSeed) setDrawSeed(generateDrawSeed(nextTargetRoundNumber));
                  }}
                  className={`min-h-[44px] p-3 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                    genMode === "DIGITAL_LOTTERY"
                      ? "border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-950 dark:text-emerald-100"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <Dices className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-bold text-foreground">
                        {dict.fixtures.modeLottery}
                      </p>
                      <InfoHint
                        label={dict.fixtures.modeLottery}
                        content={dict.fixtures.lotteryHintContent}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {dict.fixtures.modeLotteryDesc}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setGenMode("MANUAL")}
                  className={`min-h-[44px] p-3 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                    genMode === "MANUAL"
                      ? "border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-950 dark:text-emerald-100"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <Edit2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-xs font-bold text-foreground">
                      {dict.fixtures.modeManual}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {dict.fixtures.modeManualDesc}
                    </p>
                  </div>
                </button>
              </div>

              {/* Digital Lottery Transparency & Seed Controls */}
              {genMode === "DIGITAL_LOTTERY" && (
                <div className="space-y-3 pt-2 mt-2 bg-emerald-50/60 dark:bg-emerald-950/20 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/50">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <label className="text-xs font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                        <Dices className="size-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>{dict.fixtures.drawSeedLabel}</span>
                      </label>
                      <InfoHint
                        label={dict.fixtures.seedAuditLabel}
                        content={dict.fixtures.seedAuditContent}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (drawSeed) {
                            navigator.clipboard?.writeText(drawSeed);
                            setCopiedSeed(true);
                            setTimeout(() => setCopiedSeed(false), 2000);
                          }
                        }}
                        className="min-h-[44px] text-xs px-3 rounded-xl bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100 gap-1"
                      >
                        {copiedSeed ? (
                          <>
                            <Check className="size-3.5 text-emerald-600" />
                            <span>{dict.fixtures.seedCopied}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="size-3.5 text-emerald-600" />
                            <span>{dict.fixtures.copySeedBtn}</span>
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setDrawSeed(generateDrawSeed(nextTargetRoundNumber))}
                        className="min-h-[44px] text-xs px-3 rounded-xl bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100 gap-1"
                      >
                        <RefreshCw className="size-3.5 text-emerald-600" />
                        <span>{dict.fixtures.rerollSeedBtn}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowLotteryPreview(!showLotteryPreview)}
                        className="min-h-[44px] text-xs px-3 rounded-xl text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/40 gap-1"
                      >
                        {showLotteryPreview ? (
                          <>
                            <EyeOff className="size-3.5 text-emerald-600" />
                            <span>{dict.fixtures.hidePreviewBtn}</span>
                          </>
                        ) : (
                          <>
                            <Eye className="size-3.5 text-emerald-600" />
                            <span>{dict.fixtures.previewDrawBtn}</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={drawSeed}
                      onChange={(e) => setDrawSeed(e.target.value)}
                      placeholder={dict.fixtures.drawSeedPlaceholder}
                      className="w-full text-xs font-mono min-h-[44px] p-2.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-foreground"
                    />
                  </div>

                  {/* Live Lottery Preview */}
                  {showLotteryPreview && lotteryPreview && (
                    <div className="space-y-2 pt-2 border-t border-emerald-200 dark:border-emerald-900/50">
                      <div className="flex items-center justify-between text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                        <span>{dict.fixtures.drawSummaryTitle}</span>
                        <span className="font-mono text-[10px] bg-emerald-200/80 dark:bg-emerald-900/60 px-2 py-0.5 rounded-md text-emerald-900 dark:text-emerald-200">
                          {lotteryPreview.seed}
                        </span>
                      </div>

                      <div className="space-y-1.5 max-h-36 overflow-y-auto">
                        {lotteryPreview.pairs.map((p, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between text-xs bg-white/90 dark:bg-slate-900/90 border border-emerald-200/70 dark:border-emerald-900/40 p-2 rounded-xl"
                          >
                            <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {p.teamA.name}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 mx-1">
                              {dict.match.vs}
                            </span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200 truncate text-right">
                              {p.teamB.name}
                            </span>
                          </div>
                        ))}
                        {lotteryPreview.byes.map((b, idx) => (
                          <div
                            key={`bye-${idx}`}
                            className="flex items-center justify-between text-xs bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 p-2 rounded-xl"
                          >
                            <span className="font-semibold text-amber-900 dark:text-amber-200 truncate">
                              {b.name}
                            </span>
                            <Badge className="bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] border-amber-300 dark:border-amber-800 hover:bg-amber-100">
                              {dict.rounds.byeBadge}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Target Size Selector (Next-Round Bracket Alignment: 4 / 8 / 16 / 2) */}
            <div className="space-y-2 pt-2 border-t border-border">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    {dict.fixtures.targetSizeTitle}
                  </label>
                  <InfoHint
                    label={dict.fixtures.targetSizeTitle}
                    content={dict.fixtures.targetSizeHintContent}
                  />
                </div>
                <span className="text-[10px] text-muted-foreground">
                  {dict.fixtures.totalTeamsColon} {formatDigits(eligiblePoolForNewRound.length, locale)}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[null, 2, 4, 8, 16].map((size) => {
                  const isActive = targetSize === size;
                  return (
                    <button
                      key={size ?? "auto"}
                      type="button"
                      onClick={() => setTargetSize(size)}
                      className={cn(
                        "min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition-colors inline-flex items-center justify-center",
                        isActive
                          ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                          : "bg-background text-foreground border-border hover:bg-muted/50"
                      )}
                    >
                      {size === null
                        ? dict.fixtures.targetSizeAuto
                        : dict.fixtures.teamsUnitSuffix(formatDigits(size, locale))}
                    </button>
                  );
                })}
              </div>

              {targetSize !== null && (() => {
                const baseCount =
                  (nextTargetRoundNumber === 1
                    ? approvedTeams.length
                    : advancingTeams.length) + selectedLuckyLosers.length;
                const byesForNextRound =
                  baseCount > targetSize && baseCount < targetSize * 2
                    ? targetSize * 2 - baseCount
                    : 0;
                const luckyLosersForTarget =
                  baseCount < targetSize ? targetSize - baseCount : 0;

                return (
                  <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 p-3 text-xs text-emerald-900 dark:text-emerald-200 space-y-2">
                    {byesForNextRound > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {dict.fixtures.byesNeededMsg(
                            formatDigits(targetSize, locale),
                            formatDigits(byesForNextRound, locale)
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const autoIds = eligiblePoolForNewRound
                              .slice(0, byesForNextRound)
                              .map((t) => t.id);
                            setSelectedByes(autoIds);
                          }}
                          className="min-h-[44px] px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 shadow-xs inline-flex items-center justify-center"
                        >
                          {dict.fixtures.targetSizeApplyByes}
                        </button>
                      </div>
                    )}
                    {luckyLosersForTarget > 0 && eliminatedTeams.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {dict.fixtures.luckyLosersNeededMsg(
                            formatDigits(targetSize, locale),
                            formatDigits(luckyLosersForTarget, locale)
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const needed = targetSize - (nextTargetRoundNumber === 1 ? approvedTeams.length : advancingTeams.length);
                            if (needed > 0) {
                              setSelectedLuckyLosers(
                                eliminatedTeams.slice(0, needed).map((t) => t.id)
                              );
                            }
                          }}
                          className="min-h-[44px] px-3 py-1.5 rounded-xl bg-amber-600 text-white font-semibold hover:bg-amber-700 shadow-xs inline-flex items-center justify-center"
                        >
                          {dict.fixtures.targetSizeApplyLuckyLosers}
                        </button>
                      </div>
                    )}
                    {byesForNextRound === 0 && luckyLosersForTarget === 0 && (
                      <span>
                        {dict.fixtures.exactBracketMsg(
                          formatDigits(baseCount, locale),
                          formatDigits(targetSize, locale)
                        )}
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Byes Section */}
            <div className="space-y-1.5 pt-2 border-t border-border">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    {dict.fixtures.byeTitle}
                  </label>
                  <InfoHint
                    label={dict.fixtures.byeTitle}
                    content={dict.fixtures.byeHintContent}
                  />
                </div>
                {selectedByes.length > 0 && (
                  <span className="text-[11px] text-emerald-600 font-medium">
                    {dict.fixtures.selectedCount(formatDigits(selectedByes.length, locale))}
                  </span>
                )}
              </div>
              <div className="max-h-36 overflow-y-auto border border-border rounded-xl p-2 space-y-1">
                {eligiblePoolForNewRound.map((team) => {
                  const isChecked = selectedByes.includes(team.id);
                  return (
                    <label
                      key={team.id}
                      className="min-h-[44px] flex items-center gap-3 text-xs p-2 rounded-lg hover:bg-muted/40 cursor-pointer transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedByes([...selectedByes, team.id]);
                          } else {
                            setSelectedByes(
                              selectedByes.filter((id) => id !== team.id)
                            );
                          }
                        }}
                        className="size-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="font-medium text-foreground">{team.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Lucky Losers Section (if prior round has eliminated teams) */}
            {eliminatedTeams.length > 0 && nextTargetRoundNumber > 1 && (
              <div className="space-y-1.5 pt-2 border-t border-border">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      {dict.fixtures.luckyLoserTitle}
                    </label>
                    <InfoHint
                      label={dict.fixtures.luckyLoserTitle}
                      content={dict.fixtures.luckyLoserHintContent}
                    />
                  </div>
                  {selectedLuckyLosers.length > 0 && (
                    <span className="text-[11px] text-amber-600 font-medium">
                      {dict.fixtures.selectedCount(formatDigits(selectedLuckyLosers.length, locale))}
                    </span>
                  )}
                </div>
                <div className="max-h-32 overflow-y-auto border border-border rounded-xl p-2 space-y-1">
                  {eliminatedTeams.map((team) => {
                    const isChecked = selectedLuckyLosers.includes(team.id);
                    return (
                      <label
                        key={team.id}
                        className="min-h-[44px] flex items-center gap-3 text-xs p-2 rounded-lg hover:bg-muted/40 cursor-pointer transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedLuckyLosers([
                                ...selectedLuckyLosers,
                                team.id,
                              ]);
                            } else {
                              setSelectedLuckyLosers(
                                selectedLuckyLosers.filter((id) => id !== team.id)
                              );
                            }
                          }}
                          className="size-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="font-medium text-foreground">{team.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Manual Pairs Builder (if mode === MANUAL) */}
            {genMode === "MANUAL" && (
              <div className="space-y-2.5 pt-2 border-t border-border">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      {dict.fixtures.manualPairsTitle}
                    </label>
                    <InfoHint
                      label={dict.fixtures.manualPairsLabel}
                      content={dict.fixtures.manualPairsContent}
                    />
                  </div>
                  <span className="text-[10px] text-muted-foreground">
                    {dict.fixtures.totalEligibleLabel(formatDigits(eligiblePoolForNewRound.length, locale))}
                  </span>
                </div>

                {/* Team Coverage Status & Uncovered Teams - SAFETY RULE: NEVER HIDE IN INFOHINT */}
                {uncoveredTeams.length > 0 ? (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-bold">
                          {dict.fixtures.unassignedTeamsTitle} ({dict.fixtures.unassignedCount(formatDigits(uncoveredTeams.length, locale))})
                        </p>
                        <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                          {uncoveredTeams.map((t) => t.name).join(" • ")}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={autoPairRemainingTeams}
                        className="min-h-[44px] text-xs px-3 rounded-xl bg-white dark:bg-slate-900 border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100"
                      >
                        {dict.fixtures.autoPairRemainingBtn}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={autoAssignRemainingByes}
                        className="min-h-[44px] text-xs px-3 rounded-xl bg-white dark:bg-slate-900 border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100"
                      >
                        {dict.fixtures.autoAssignRemainingByesBtn}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{dict.fixtures.allTeamsAssigned}</span>
                  </div>
                )}

                {manualPairs.map((pair, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <div className="grid grid-cols-2 gap-2 text-xs flex-1">
                      <div>
                        <span className="text-[10px] text-muted-foreground block mb-1">
                          {dict.fixtures.pairTeamA}
                        </span>
                        <select
                          value={pair.teamAId}
                          onChange={(e) => {
                            const updated = [...manualPairs];
                            updated[index].teamAId = e.target.value;
                            setManualPairs(updated);
                          }}
                          className="w-full text-xs min-h-[44px] p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-foreground"
                        >
                          {eligiblePoolForNewRound
                            .filter((t) => !selectedByes.includes(t.id))
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground block mb-1">
                          {dict.fixtures.pairTeamB}
                        </span>
                        <select
                          value={pair.teamBId}
                          onChange={(e) => {
                            const updated = [...manualPairs];
                            updated[index].teamBId = e.target.value;
                            setManualPairs(updated);
                          }}
                          className="w-full text-xs min-h-[44px] p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-foreground"
                        >
                          {eligiblePoolForNewRound
                            .filter((t) => !selectedByes.includes(t.id))
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                    {manualPairs.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeManualPair(index)}
                        className="min-h-[44px] min-w-[44px] p-0 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 shrink-0 mt-4"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </div>
                ))}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const remaining = eligiblePoolForNewRound.filter(
                      (t) => !selectedByes.includes(t.id) && !assignedTeamIds.has(t.id)
                    );
                    if (remaining.length >= 2) {
                      setManualPairs([
                        ...manualPairs,
                        { teamAId: remaining[0].id, teamBId: remaining[1].id },
                      ]);
                    } else if (eligiblePoolForNewRound.length >= 2) {
                      setManualPairs([
                        ...manualPairs,
                        { teamAId: eligiblePoolForNewRound[0].id, teamBId: eligiblePoolForNewRound[1].id },
                      ]);
                    }
                  }}
                  className="w-full min-h-[44px] text-xs rounded-xl"
                >
                  + {dict.fixtures.addManualMatch}
                </Button>
              </div>
            )}

            {/* Optional Default Schedule */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground">
                  {dict.fixtures.groundNameLabel}
                </label>
                <input
                  type="text"
                  value={defaultGround}
                  onChange={(e) => setDefaultGround(e.target.value)}
                  placeholder={dict.fixtures.groundNamePlaceholder}
                  className="w-full text-xs min-h-[44px] p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-1"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground">
                  {dict.fixtures.matchTimeLabel}
                </label>
                <input
                  type="datetime-local"
                  value={defaultTime}
                  onChange={(e) => setDefaultTime(e.target.value)}
                  className="w-full text-xs min-h-[44px] p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-1"
                />
              </div>
            </div>

            {/* Modal actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 border-t border-border">
              {genMode === "MANUAL" && uncoveredTeams.length > 0 ? (
                <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                  {dict.fixtures.uncoveredTeamsWarning}
                </span>
              ) : <div />}
              <div className="flex items-center gap-2 ml-auto w-full sm:w-auto justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowGenModal(false)}
                  disabled={isSubmitting}
                  className="min-h-[44px] text-xs px-4 rounded-xl flex-1 sm:flex-none"
                >
                  {dict.common.cancel}
                </Button>
                <Button
                  onClick={() => handleGenerateSubmit(false)}
                  disabled={isSubmitting || (genMode === "MANUAL" && uncoveredTeams.length > 0)}
                  className="min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 px-5 rounded-xl shadow-xs font-medium flex-1 sm:flex-none"
                >
                  {isSubmitting ? (
                    <span>{dict.common.loading}</span>
                  ) : (
                    <>
                      <Check className="size-4" />
                      <span>{dict.fixtures.generateFixturesBtn}</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Recreate / Re-roll Confirmation Guard */}
      {showRecreateConfirmModal && activeRound && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-md rounded-2xl shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="size-10 rounded-full bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertCircle className="size-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-foreground">
                  {dict.fixtures.recreateConfirmTitle} ({activeRound.roundName})
                </h3>
                <p className="text-xs text-muted-foreground">
                  {dict.fixtures.recreateConfirmDesc}
                </p>
                <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium mt-1">
                  {dict.fixtures.recreateReplaceNotice(formatDigits(activeRound.matches.length, locale))}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowRecreateConfirmModal(false)}
                disabled={isSubmitting}
                className="min-h-[44px] text-xs px-4 rounded-xl"
              >
                {dict.common.cancel}
              </Button>
              <Button
                onClick={async () => {
                  setShowRecreateConfirmModal(false);
                  await handleGenerateSubmit(true);
                }}
                disabled={isSubmitting}
                className="bg-rose-600 hover:bg-rose-700 text-white min-h-[44px] text-xs gap-1.5 px-4 rounded-xl font-medium"
              >
                <RotateCcw className="size-3.5" />
                <span>{dict.fixtures.recreateConfirmBtn}</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Schedule & Ground Editor */}
      {scheduleMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-sm rounded-2xl shadow-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-foreground">
              {dict.fixtures.matchNumber} {formatDigits(scheduleMatch.matchNo, locale)} — {dict.fixtures.scheduleTitle}
            </h3>

            {errorMsg && (
              <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 p-2.5 rounded-xl border border-rose-200 dark:border-rose-900">
                {errorMsg}
              </p>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-foreground">
                  {dict.fixtures.groundNameLabel}
                </label>
                <input
                  type="text"
                  value={editGround}
                  onChange={(e) => setEditGround(e.target.value)}
                  placeholder={dict.fixtures.groundNamePlaceholder}
                  className="w-full text-xs min-h-[44px] p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-1"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-foreground">
                  {dict.fixtures.matchTimeLabel}
                </label>
                <input
                  type="datetime-local"
                  value={editTime}
                  onChange={(e) => setEditTime(e.target.value)}
                  className="w-full text-xs min-h-[44px] p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-1"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setScheduleMatch(null)}
                disabled={isSubmitting}
                className="min-h-[44px] text-xs px-4 rounded-xl"
              >
                {dict.common.cancel}
              </Button>
              <Button
                onClick={handleUpdateSchedule}
                disabled={isSubmitting}
                className="bg-emerald-600 hover:bg-emerald-700 text-white min-h-[44px] text-xs px-5 rounded-xl font-medium shadow-xs"
              >
                {isSubmitting ? dict.common.loading : dict.fixtures.saveSchedule}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: 1-Tap Walkover Confirmation */}
      {walkoverMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-sm rounded-2xl shadow-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
              <AlertCircle className="size-5" />
              <span>{dict.fixtures.walkoverTitle}</span>
            </h3>

            <p className="text-xs text-muted-foreground">
              {dict.fixtures.walkoverConfirm}
            </p>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground">
                {dict.fixtures.walkoverWinnerSelect}
              </label>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setWalkoverWinnerId(walkoverMatch.teamA?.id || "")}
                  className={`w-full min-h-[44px] p-3 rounded-xl border text-left text-xs font-semibold transition-colors flex items-center justify-between ${
                    walkoverWinnerId === walkoverMatch.teamA?.id
                      ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200"
                      : "border-slate-200 dark:border-slate-800 text-foreground hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <span>{walkoverMatch.teamA?.name}</span>
                  {walkoverWinnerId === walkoverMatch.teamA?.id && (
                    <Badge className="bg-emerald-600 text-white text-[10px]">
                      {dict.fixtures.winnerBadge}
                    </Badge>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setWalkoverWinnerId(walkoverMatch.teamB?.id || "")}
                  className={`w-full min-h-[44px] p-3 rounded-xl border text-left text-xs font-semibold transition-colors flex items-center justify-between ${
                    walkoverWinnerId === walkoverMatch.teamB?.id
                      ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200"
                      : "border-slate-200 dark:border-slate-800 text-foreground hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <span>{walkoverMatch.teamB?.name}</span>
                  {walkoverWinnerId === walkoverMatch.teamB?.id && (
                    <Badge className="bg-emerald-600 text-white text-[10px]">
                      {dict.fixtures.winnerBadge}
                    </Badge>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setWalkoverMatch(null)}
                disabled={isSubmitting}
                className="min-h-[44px] text-xs px-4 rounded-xl"
              >
                {dict.common.cancel}
              </Button>
              <Button
                onClick={handleWalkoverSubmit}
                disabled={isSubmitting || !walkoverWinnerId}
                className="bg-rose-600 hover:bg-rose-700 text-white min-h-[44px] text-xs px-4 rounded-xl font-medium"
              >
                {isSubmitting ? dict.common.loading : dict.fixtures.walkoverAction}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Scorer PIN-Link Manager Modal */}
      {isOwner && showPinManager && (
        <ScorerPinManager
          tournamentId={tournamentId}
          tournamentName={tournamentName}
          matches={rounds.flatMap((r) =>
            r.matches
              .filter((m) => !m.isBye && m.teamA && m.teamB)
              .map((m) => ({
                id: m.id,
                matchNo: m.matchNo,
                roundName: m.roundName,
                teamAName: m.teamA?.shortName || m.teamA?.name || "",
                teamBName: m.teamB?.shortName || m.teamB?.name || "",
              }))
          )}
          defaultMatchId={pinDefaultMatchId}
          onClose={() => setShowPinManager(false)}
        />
      )}

      {/* One-Page Day Fixture-List Card Modal */}
      {showDayFixturesCard && activeRound && (
        <ShareCardModal
          isOpen={showDayFixturesCard}
          onClose={() => setShowDayFixturesCard(false)}
          defaultType="DAY_FIXTURES"
          tournamentId={tournamentId}
          isStaff={true}
          dayFixturesData={{
            tournamentName,
            dateLabel: activeRound.roundName,
            matches: activeRound.matches.map((m) => ({
              matchNo: m.matchNo,
              roundName: m.roundName,
              matchTime: m.scheduledAt
                ? formatLocalizedDate(m.scheduledAt, locale)
                : dict.fixtures.scheduledTimeFallback,
              groundName: m.groundName,
              teamAName: m.teamA?.name || dict.fixtures.team1Fallback,
              teamBName: m.teamB?.name || dict.fixtures.team2Fallback,
              isBye: m.isBye,
              statusLabel: m.isBye
                ? dict.fixtures.statusBye
                : m.status === "COMPLETED" || m.status === "WALKOVER"
                ? dict.fixtures.statusCompleted
                : m.status === "LIVE"
                ? dict.fixtures.liveBadge
                : dict.fixtures.statusScheduled,
            })),
          } satisfies DayFixtureListCardData}
        />
      )}
    </div>
  );
}

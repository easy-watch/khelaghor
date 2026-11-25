"use client";

import React, { useState } from "react";
import Link from "next/link";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits, formatBanglaDate } from "@/lib/format/bangla";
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
} from "lucide-react";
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
  isEliminated: boolean;
  _count?: {
    squad: number;
  };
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
        throw new Error(data.error || bn.common.error);
      }

      setShowGenModal(false);
      await refreshFixtures();
      setActiveRoundNumber(targetRound);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : bn.common.error);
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
      if (!res.ok) throw new Error(data.error || bn.common.error);

      setScheduleMatch(null);
      await refreshFixtures();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : bn.common.error);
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
      if (!res.ok) throw new Error(data.error || bn.common.error);

      setWalkoverMatch(null);
      await refreshFixtures();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : bn.common.error);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card border border-border p-4 rounded-xl shadow-xs">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
            <Trophy className="size-5 text-emerald-600" />
            <span>{tournamentName ? `${tournamentName} — ${bn.fixtures.title}` : bn.fixtures.title}</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {rounds.length === 0
              ? "টুর্নামেন্টের প্রথম রাউন্ডের ফিক্সচার তৈরি করতে নিচের বাটনে চাপ দিন"
              : `মোট ${toBengaliDigits(rounds.length)}টি রাউন্ড তৈরি হয়েছে`}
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
              className="text-xs border-emerald-300 text-emerald-800 hover:bg-emerald-50 gap-1.5"
            >
              <KeyRound className="size-3.5 text-emerald-600" />
              <span>{bn.scorerPin.openManagerBtn}</span>
            </Button>
          )}

          {rounds.length === 0 ? (
            <Button
              onClick={() => openGenerateModal(1)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
            >
              <PlusCircle className="size-4" />
              <span>{bn.fixtures.generateFixturesBtn}</span>
            </Button>
          ) : (
            <>
              {canSetupNextRound && (
                <Button
                  onClick={() => openGenerateModal(nextTargetRoundNumber)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 shadow-xs"
                >
                  <Sparkles className="size-4" />
                  <span>{bn.fixtures.nextRoundBtn}</span>
                </Button>
              )}

              {activeRound && activeRound.matches.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowDayFixturesCard(true)}
                  className="text-xs border-amber-300 text-amber-800 hover:bg-amber-50 gap-1.5"
                >
                  <ImageIcon className="size-3.5 text-amber-600" />
                  <span>{bn.cards.dayFixtureListBtn}</span>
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
                    className="text-xs text-slate-700 border-slate-300 gap-1.5"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>{bn.fixtures.recreateRoundBtn}</span>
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
            <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-lg p-3 text-xs flex items-start gap-2">
              <AlertCircle className="size-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{bn.fixtures.threeTeamNotice}</p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  &apos;পরের রাউন্ড সাজান&apos; বাটনে চাপ দিয়ে ১টি দলকে বাই নির্বাচন করুন।
                </p>
              </div>
            </div>
          )}

          {advancingTeams.length === 6 && (
            <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-lg p-3 text-xs flex items-start gap-2">
              <AlertCircle className="size-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{bn.fixtures.sixTeamNotice}</p>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  বাই বা লাকি লুজার দিয়ে খুব সহজেই সেমিফাইনাল ব্র্যাকেট মেলানো যাবে।
                </p>
              </div>
            </div>
          )}
        </>
      )}

      {/* Round-Wise Tabs */}
      {rounds.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-border">
          {rounds.map((round) => (
            <button
              key={round.roundNumber}
              onClick={() => setActiveRoundNumber(round.roundNumber)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                activeRoundNumber === round.roundNumber
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80"
              }`}
            >
              <span>{round.roundName}</span>
              {round.isCompleted ? (
                <CheckCircle2 className="size-3 text-emerald-200" />
              ) : (
                <Badge
                  variant="outline"
                  className={`text-[9px] px-1 py-0 border-current ${
                    activeRoundNumber === round.roundNumber
                      ? "text-emerald-100"
                      : "text-muted-foreground"
                  }`}
                >
                  {toBengaliDigits(round.matches.length)} ম্যাচ
                </Badge>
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
            {bn.fixtures.noMatchesYet}
          </p>
          <Button
            onClick={() => openGenerateModal(1)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
          >
            <PlusCircle className="size-4" />
            <span>{bn.fixtures.generateFixturesBtn}</span>
          </Button>
        </div>
      ) : activeRound ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">
              {activeRound.roundName} — মোট {toBengaliDigits(activeRound.matches.length)}টি ম্যাচ
            </span>
            <span>
              {activeRound.isCompleted ? (
                <span className="text-emerald-600 font-medium">
                  {bn.fixtures.allMatchesCompleted}
                </span>
              ) : (
                <span className="text-amber-600 font-medium">
                  {bn.fixtures.roundInProgress}
                </span>
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeRound.matches.map((match) => (
              <Card
                key={match.id}
                className="overflow-hidden border border-border shadow-xs hover:border-emerald-300 transition-colors"
              >
                <div className="bg-muted/40 border-b border-border px-4 py-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-foreground">
                    ম্যাচ {toBengaliDigits(match.matchNo)}
                  </span>
                  <div className="flex items-center gap-2">
                    {match.isBye ? (
                      <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px]">
                        {bn.rounds.byeBadge}
                      </Badge>
                    ) : match.status === "WALKOVER" ? (
                      <Badge className="bg-rose-100 text-rose-800 border border-rose-300 text-[10px]">
                        {bn.results.walkover}
                      </Badge>
                    ) : match.status === "COMPLETED" ? (
                      <Badge className="bg-slate-100 text-slate-800 border border-slate-300 text-[10px]">
                        {bn.match.statusCompleted}
                      </Badge>
                    ) : (
                      <Badge className="bg-blue-100 text-blue-800 border border-blue-300 text-[10px]">
                        {bn.match.statusScheduled}
                      </Badge>
                    )}
                  </div>
                </div>

                <CardContent className="p-4 space-y-3">
                  {match.isBye ? (
                    /* Bye Card Display */
                    <div className="py-2 flex items-center justify-between bg-emerald-50/50 p-3 rounded-lg border border-emerald-200">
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
                            আইডি: {match.teamA?.shortName}
                          </p>
                        </div>
                      </div>
                      <Badge className="bg-emerald-600 text-white text-[10px]">
                        সরাসরি উত্তীর্ণ
                      </Badge>
                    </div>
                  ) : (
                    /* Regular Match Head-to-Head */
                    <div className="space-y-2">
                      {/* Team A */}
                      <div
                        className={`flex items-center justify-between p-2 rounded-lg transition-colors ${
                          match.winnerTeamId === match.teamA?.id
                            ? "bg-emerald-50 border border-emerald-300 font-bold"
                            : match.winnerTeamId && match.winnerTeamId !== match.teamA?.id
                            ? "opacity-60 line-through"
                            : "bg-muted/30"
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
                          <span className="text-xs sm:text-sm text-foreground">
                            {match.teamA?.name}
                          </span>
                        </div>
                        {match.winnerTeamId === match.teamA?.id && (
                          <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0">
                            জয়ী
                          </Badge>
                        )}
                      </div>

                      <div className="text-center text-[10px] text-muted-foreground font-semibold">
                        {bn.match.vs}
                      </div>

                      {/* Team B */}
                      <div
                        className={`flex items-center justify-between p-2 rounded-lg transition-colors ${
                          match.winnerTeamId === match.teamB?.id
                            ? "bg-emerald-50 border border-emerald-300 font-bold"
                            : match.winnerTeamId && match.winnerTeamId !== match.teamB?.id
                            ? "opacity-60 line-through"
                            : "bg-muted/30"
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
                          <span className="text-xs sm:text-sm text-foreground">
                            {match.teamB?.name}
                          </span>
                        </div>
                        {match.winnerTeamId === match.teamB?.id && (
                          <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0">
                            জয়ী
                          </Badge>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Schedule & Ground Info */}
                  {!match.isBye && (
                    <div className="flex flex-wrap items-center justify-between pt-2 border-t border-border/60 text-[11px] text-muted-foreground gap-2">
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
                            <span>{formatBanglaDate(match.scheduledAt)}</span>
                          </span>
                        )}
                        {!match.groundName && !match.scheduledAt && (
                          <span className="italic text-slate-400">
                            সময় ও মাঠ নির্ধারিত হয়নি
                          </span>
                        )}
                      </div>

                      {/* Action buttons (only if scheduled or live) */}
                      {(match.status === "SCHEDULED" || match.status === "LIVE") && (
                        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                          <Link
                            href={`/scorer/${match.id}`}
                            className={cn(
                              buttonVariants({ size: "sm" }),
                              "h-7 text-[11px] px-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold gap-1"
                            )}
                          >
                            <Radio className="size-3 text-emerald-400" />
                            <span>{bn.scorer.liveScoreBtn}</span>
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
                              title={bn.scorerPin.openManagerBtn}
                              className="h-7 text-[11px] px-2 border-amber-300 text-amber-800 hover:bg-amber-50 font-semibold gap-1"
                            >
                              <KeyRound className="size-3" />
                              <span className="hidden sm:inline">PIN</span>
                            </Button>
                          )}

                          <Link
                            href={`/organizer/tournaments/${tournamentId}/print-sheet?matchId=${match.id}`}
                            title="স্কোরশিট প্রিন্ট করুন"
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                              "h-7 text-[11px] px-2 text-slate-700 hover:bg-slate-100 font-semibold gap-1"
                            )}
                          >
                            <Printer className="size-3" />
                            <span className="hidden sm:inline">স্কোরশিট</span>
                          </Link>

                          <Link
                            href={`/organizer/tournaments/${tournamentId}/matches/${match.id}/result`}
                            className={cn(
                              buttonVariants({ size: "sm" }),
                              "h-7 text-[11px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
                            )}
                          >
                            <Trophy className="size-3" />
                            <span>{bn.quickResult.actionEnterResult}</span>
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
                            className="h-7 text-[11px] px-2 text-slate-700 hover:bg-slate-100"
                          >
                            <Edit2 className="size-3 mr-1" />
                            <span>সময় ও মাঠ</span>
                          </Button>

                          <Button
                            onClick={() => {
                              setWalkoverMatch(match);
                              setWalkoverWinnerId(match.teamA?.id || "");
                            }}
                            variant="ghost"
                            size="sm"
                            className="h-7 text-[11px] px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                          >
                            <span>ওয়াকওভার</span>
                          </Button>
                        </div>
                      )}

                      {/* Completed match actions: print sheet, edit result, view card & share */}
                      {match.status === "COMPLETED" && (
                        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                          <Link
                            href={`/m/${match.id}`}
                            title="ম্যাচ কার্ড ও শেয়ার"
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                              "h-7 text-[11px] px-2 text-emerald-700 hover:bg-emerald-50 border-emerald-300 font-semibold gap-1"
                            )}
                          >
                            <Sparkles className="size-3" />
                            <span>কার্ড ও শেয়ার</span>
                          </Link>

                          <Link
                            href={`/organizer/tournaments/${tournamentId}/print-sheet?matchId=${match.id}`}
                            title="স্কোরশিট প্রিন্ট করুন"
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                              "h-7 text-[11px] px-2 text-slate-700 hover:bg-slate-100 font-semibold gap-1"
                            )}
                          >
                            <Printer className="size-3" />
                            <span className="hidden sm:inline">স্কোরশিট</span>
                          </Link>

                          <Link
                            href={`/organizer/tournaments/${tournamentId}/matches/${match.id}/result`}
                            className={cn(
                              buttonVariants({ variant: "outline", size: "sm" }),
                              "h-7 text-[11px] px-2.5 text-slate-700 hover:bg-slate-100 font-semibold gap-1"
                            )}
                          >
                            <Edit2 className="size-3" />
                            <span>{bn.quickResult.actionEditResult}</span>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="bg-card border border-border w-full max-w-lg rounded-xl shadow-xl p-5 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  {nextTargetRoundNumber === 1
                    ? "১ম রাউন্ডের ফিক্সচার তৈরি করুন"
                    : `${toBengaliDigits(nextTargetRoundNumber)}ম রাউন্ডের ফিক্সচার সাজান`}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  যোগ্য দল সংখ্যা: {toBengaliDigits(eligiblePoolForNewRound.length)}টি
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowGenModal(false)}
                className="h-8 w-8 p-0"
              >
                ✕
              </Button>
            </div>

            {errorMsg && (
              <div className="p-3 text-xs bg-rose-50 border border-rose-300 text-rose-800 rounded-lg flex items-start gap-2">
                <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Mode selection */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground">
                {bn.fixtures.modeTitle}
              </label>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setGenMode("REGISTRATION_ORDER")}
                  className={`p-3 rounded-lg border text-left flex items-start gap-3 transition-colors ${
                    genMode === "REGISTRATION_ORDER"
                      ? "border-emerald-600 bg-emerald-50/50"
                      : "border-border bg-card hover:bg-muted/40"
                  }`}
                >
                  <ListOrdered className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-foreground">
                      {bn.fixtures.modeRegOrder}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {bn.fixtures.modeRegOrderDesc}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setGenMode("DIGITAL_LOTTERY");
                    if (!drawSeed) setDrawSeed(generateDrawSeed(nextTargetRoundNumber));
                  }}
                  className={`p-3 rounded-lg border text-left flex items-start gap-3 transition-colors ${
                    genMode === "DIGITAL_LOTTERY"
                      ? "border-emerald-600 bg-emerald-50/50"
                      : "border-border bg-card hover:bg-muted/40"
                  }`}
                >
                  <Dices className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-foreground">
                      {bn.fixtures.modeLottery}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {bn.fixtures.modeLotteryDesc}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setGenMode("MANUAL")}
                  className={`p-3 rounded-lg border text-left flex items-start gap-3 transition-colors ${
                    genMode === "MANUAL"
                      ? "border-emerald-600 bg-emerald-50/50"
                      : "border-border bg-card hover:bg-muted/40"
                  }`}
                >
                  <Edit2 className="size-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-foreground">
                      {bn.fixtures.modeManual}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {bn.fixtures.modeManualDesc}
                    </p>
                  </div>
                </button>
              </div>

              {/* Digital Lottery Transparency & Seed Controls */}
              {genMode === "DIGITAL_LOTTERY" && (
                <div className="space-y-3 pt-2 mt-2 bg-emerald-50/60 p-3 rounded-lg border border-emerald-200">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <label className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                        <Dices className="size-3.5 text-emerald-700" />
                        <span>{bn.fixtures.drawSeedLabel}</span>
                      </label>
                      <p className="text-[10px] text-emerald-800">
                        লটারি সম্পূর্ণ নিরপেক্ষ ও স্বচ্ছ রাখতে এই কোডটি ব্যবহৃত হবে
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setDrawSeed(generateDrawSeed(nextTargetRoundNumber))}
                        className="h-7 text-[11px] px-2 bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-100 gap-1"
                      >
                        <RefreshCw className="size-3 text-emerald-600" />
                        <span>{bn.fixtures.rerollSeedBtn}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowLotteryPreview(!showLotteryPreview)}
                        className="h-7 text-[11px] px-2 text-emerald-800 hover:bg-emerald-100 gap-1"
                      >
                        {showLotteryPreview ? (
                          <>
                            <EyeOff className="size-3 text-emerald-600" />
                            <span>{bn.fixtures.hidePreviewBtn}</span>
                          </>
                        ) : (
                          <>
                            <Eye className="size-3 text-emerald-600" />
                            <span>{bn.fixtures.previewDrawBtn}</span>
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
                      placeholder={bn.fixtures.drawSeedPlaceholder}
                      className="w-full text-xs font-mono p-1.5 rounded border border-emerald-300 bg-white text-foreground"
                    />
                  </div>

                  {/* Live Lottery Preview */}
                  {showLotteryPreview && lotteryPreview && (
                    <div className="space-y-2 pt-2 border-t border-emerald-200">
                      <div className="flex items-center justify-between text-[11px] font-bold text-emerald-900">
                        <span>{bn.fixtures.drawSummaryTitle}</span>
                        <span className="font-mono text-[10px] bg-emerald-200/80 px-1.5 py-0.5 rounded text-emerald-900">
                          {lotteryPreview.seed}
                        </span>
                      </div>

                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {lotteryPreview.pairs.map((p, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between text-xs bg-white/80 border border-emerald-200/70 p-1.5 rounded"
                          >
                            <span className="font-semibold text-slate-800 truncate">
                              {p.teamA.name}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 mx-1">
                              বনাম
                            </span>
                            <span className="font-semibold text-slate-800 truncate text-right">
                              {p.teamB.name}
                            </span>
                          </div>
                        ))}
                        {lotteryPreview.byes.map((b, idx) => (
                          <div
                            key={`bye-${idx}`}
                            className="flex items-center justify-between text-xs bg-amber-50/80 border border-amber-200 p-1.5 rounded"
                          >
                            <span className="font-semibold text-amber-900 truncate">
                              {b.name}
                            </span>
                            <Badge className="bg-amber-100 text-amber-800 text-[10px] border-amber-300 hover:bg-amber-100">
                              {bn.rounds.byeBadge}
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
                <label className="text-xs font-semibold text-foreground">
                  {bn.fixtures.targetSizeTitle}
                </label>
                <span className="text-[10px] text-muted-foreground">
                  মোট দল: {toBengaliDigits(eligiblePoolForNewRound.length)}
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
                        "px-2.5 py-1 rounded-full text-xs font-medium border transition-colors",
                        isActive
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-background text-foreground border-border hover:bg-muted/50"
                      )}
                    >
                      {size === null
                        ? bn.fixtures.targetSizeAuto
                        : `${toBengaliDigits(size)} দল`}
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
                  <div className="rounded-lg bg-emerald-50/80 border border-emerald-200 p-2 text-[11px] text-emerald-900 space-y-1.5">
                    {byesForNextRound > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          পরবর্তী ধাপে {toBengaliDigits(targetSize)} দল পেতে{" "}
                          <strong>{toBengaliDigits(byesForNextRound)}টি বাই</strong> প্রয়োজন।
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const autoIds = eligiblePoolForNewRound
                              .slice(0, byesForNextRound)
                              .map((t) => t.id);
                            setSelectedByes(autoIds);
                          }}
                          className="px-2 py-0.5 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                        >
                          {bn.fixtures.targetSizeApplyByes}
                        </button>
                      </div>
                    )}
                    {luckyLosersForTarget > 0 && eliminatedTeams.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {toBengaliDigits(targetSize)} দলের রাউন্ড পূর্ণ করতে{" "}
                          <strong>{toBengaliDigits(luckyLosersForTarget)}টি লাকি লুজার</strong> প্রয়োজন।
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
                          className="px-2 py-0.5 rounded bg-amber-600 text-white font-semibold hover:bg-amber-700"
                        >
                          {bn.fixtures.targetSizeApplyLuckyLosers}
                        </button>
                      </div>
                    )}
                    {byesForNextRound === 0 && luckyLosersForTarget === 0 && (
                      <span>
                        বর্তমান {toBengaliDigits(baseCount)}টি দল সরাসরি {toBengaliDigits(targetSize)} দলের লক্ষ্যমাত্রার সাথে সামঞ্জস্যপূর্ণ।
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Byes Section */}
            <div className="space-y-1.5 pt-2 border-t border-border">
              <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                <span>{bn.fixtures.byeTitle}</span>
                <span className="text-[10px] text-muted-foreground font-normal">
                  (ঐচ্ছিক — না খেলিয়ে সরাসরি পরের রাউন্ডে পাঠাতে)
                </span>
              </label>
              <div className="max-h-28 overflow-y-auto border border-border rounded-lg p-2 space-y-1">
                {eligiblePoolForNewRound.map((team) => {
                  const isChecked = selectedByes.includes(team.id);
                  return (
                    <label
                      key={team.id}
                      className="flex items-center gap-2 text-xs p-1 rounded hover:bg-muted/40 cursor-pointer"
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
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>{team.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Lucky Losers Section (if prior round has eliminated teams) */}
            {eliminatedTeams.length > 0 && nextTargetRoundNumber > 1 && (
              <div className="space-y-1.5 pt-2 border-t border-border">
                <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                  <span>{bn.fixtures.luckyLoserTitle}</span>
                  <span className="text-[10px] text-emerald-700 font-normal">
                    (বিদায় নেওয়া দল থেকে অতিরিক্ত দল নেওয়া)
                  </span>
                </label>
                <div className="max-h-24 overflow-y-auto border border-border rounded-lg p-2 space-y-1">
                  {eliminatedTeams.map((team) => {
                    const isChecked = selectedLuckyLosers.includes(team.id);
                    return (
                      <label
                        key={team.id}
                        className="flex items-center gap-2 text-xs p-1 rounded hover:bg-muted/40 cursor-pointer"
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
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span>{team.name}</span>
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
                  <label className="text-xs font-semibold text-foreground">
                    ম্যাচ জোড়া নির্বাচন করুন
                  </label>
                  <span className="text-[10px] text-muted-foreground">
                    মোট যোগ্য দল: {toBengaliDigits(eligiblePoolForNewRound.length)}টি
                  </span>
                </div>

                {/* Team Coverage Status & Uncovered Teams */}
                {uncoveredTeams.length > 0 ? (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 space-y-2">
                    <div className="flex items-start gap-1.5">
                      <AlertCircle className="size-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-bold">
                          {bn.fixtures.unassignedTeamsTitle} ({toBengaliDigits(uncoveredTeams.length)}টি দল বাদ রয়েছে)
                        </p>
                        <p className="text-[11px] text-amber-800 mt-0.5">
                          {uncoveredTeams.map((t) => t.name).join(" • ")}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={autoPairRemainingTeams}
                        className="h-6 text-[10px] bg-white border-amber-400 text-amber-900 hover:bg-amber-100"
                      >
                        {bn.fixtures.autoPairRemainingBtn}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={autoAssignRemainingByes}
                        className="h-6 text-[10px] bg-white border-amber-400 text-amber-900 hover:bg-amber-100"
                      >
                        {bn.fixtures.autoAssignRemainingByesBtn}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 text-emerald-600 shrink-0" />
                    <span>সকল দল সফলভাবে ম্যাচ অথবা বাইয়ে নির্ধারিত হয়েছে।</span>
                  </div>
                )}

                {manualPairs.map((pair, index) => (
                  <div key={index} className="flex items-center gap-1.5">
                    <div className="grid grid-cols-2 gap-2 text-xs flex-1">
                      <div>
                        <span className="text-[10px] text-muted-foreground">
                          {bn.fixtures.pairTeamA}
                        </span>
                        <select
                          value={pair.teamAId}
                          onChange={(e) => {
                            const updated = [...manualPairs];
                            updated[index].teamAId = e.target.value;
                            setManualPairs(updated);
                          }}
                          className="w-full text-xs p-1.5 rounded border border-border bg-background"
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
                        <span className="text-[10px] text-muted-foreground">
                          {bn.fixtures.pairTeamB}
                        </span>
                        <select
                          value={pair.teamBId}
                          onChange={(e) => {
                            const updated = [...manualPairs];
                            updated[index].teamBId = e.target.value;
                            setManualPairs(updated);
                          }}
                          className="w-full text-xs p-1.5 rounded border border-border bg-background"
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
                        className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700 shrink-0 mt-3"
                      >
                        <Trash2 className="size-3.5" />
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
                  className="w-full text-xs"
                >
                  + {bn.fixtures.addManualMatch}
                </Button>
              </div>
            )}

            {/* Optional Default Schedule */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground">
                  {bn.fixtures.groundNameLabel}
                </label>
                <input
                  type="text"
                  value={defaultGround}
                  onChange={(e) => setDefaultGround(e.target.value)}
                  placeholder={bn.fixtures.groundNamePlaceholder}
                  className="w-full text-xs p-2 rounded-lg border border-border bg-background mt-1"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground">
                  {bn.fixtures.matchTimeLabel}
                </label>
                <input
                  type="datetime-local"
                  value={defaultTime}
                  onChange={(e) => setDefaultTime(e.target.value)}
                  className="w-full text-xs p-2 rounded-lg border border-border bg-background mt-1"
                />
              </div>
            </div>

            {/* Modal actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 border-t border-border">
              {genMode === "MANUAL" && uncoveredTeams.length > 0 ? (
                <span className="text-[11px] text-amber-700 font-medium">
                  {bn.fixtures.uncoveredTeamsWarning}
                </span>
              ) : <div />}
              <div className="flex items-center gap-2 ml-auto">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowGenModal(false)}
                  disabled={isSubmitting}
                  className="text-xs"
                >
                  {bn.common.cancel}
                </Button>
                <Button
                  onClick={() => handleGenerateSubmit(false)}
                  disabled={isSubmitting || (genMode === "MANUAL" && uncoveredTeams.length > 0)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1"
                >
                  {isSubmitting ? (
                    <span>{bn.common.loading}</span>
                  ) : (
                    <>
                      <Check className="size-4" />
                      <span>ফিক্সচার তৈরি নিশ্চিত করুন</span>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-card border border-border w-full max-w-md rounded-xl shadow-xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="size-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertCircle className="size-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-foreground">
                  {bn.fixtures.recreateConfirmTitle} ({activeRound.roundName})
                </h3>
                <p className="text-xs text-muted-foreground">
                  {bn.fixtures.recreateConfirmDesc}
                </p>
                <p className="text-[11px] text-amber-700 font-medium mt-1">
                  বর্তমান {toBengaliDigits(activeRound.matches.length)}টি ম্যাচ/বাই বাতিল হবে।
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowRecreateConfirmModal(false)}
                disabled={isSubmitting}
                className="text-xs"
              >
                {bn.common.cancel}
              </Button>
              <Button
                onClick={async () => {
                  setShowRecreateConfirmModal(false);
                  await handleGenerateSubmit(true);
                }}
                disabled={isSubmitting}
                className="bg-rose-600 hover:bg-rose-700 text-white text-xs gap-1.5"
              >
                <RotateCcw className="size-3.5" />
                <span>{bn.fixtures.recreateConfirmBtn}</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Schedule & Ground Editor */}
      {scheduleMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-card border border-border w-full max-w-sm rounded-xl shadow-xl p-5 space-y-4">
            <h3 className="text-base font-bold text-foreground">
              ম্যাচ {toBengaliDigits(scheduleMatch.matchNo)} — {bn.fixtures.scheduleTitle}
            </h3>

            {errorMsg && (
              <p className="text-xs text-rose-600 bg-rose-50 p-2 rounded">
                {errorMsg}
              </p>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-foreground">
                  {bn.fixtures.groundNameLabel}
                </label>
                <input
                  type="text"
                  value={editGround}
                  onChange={(e) => setEditGround(e.target.value)}
                  placeholder={bn.fixtures.groundNamePlaceholder}
                  className="w-full text-xs p-2 rounded-lg border border-border bg-background mt-1"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-foreground">
                  {bn.fixtures.matchTimeLabel}
                </label>
                <input
                  type="datetime-local"
                  value={editTime}
                  onChange={(e) => setEditTime(e.target.value)}
                  className="w-full text-xs p-2 rounded-lg border border-border bg-background mt-1"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setScheduleMatch(null)}
                disabled={isSubmitting}
                className="text-xs"
              >
                {bn.common.cancel}
              </Button>
              <Button
                onClick={handleUpdateSchedule}
                disabled={isSubmitting}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
              >
                {isSubmitting ? bn.common.loading : bn.fixtures.saveSchedule}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: 1-Tap Walkover Confirmation */}
      {walkoverMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-card border border-border w-full max-w-sm rounded-xl shadow-xl p-5 space-y-4">
            <h3 className="text-base font-bold text-foreground text-rose-600 flex items-center gap-2">
              <AlertCircle className="size-5" />
              <span>{bn.fixtures.walkoverTitle}</span>
            </h3>

            <p className="text-xs text-muted-foreground">
              {bn.fixtures.walkoverConfirm}
            </p>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground">
                {bn.fixtures.walkoverWinnerSelect}
              </label>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setWalkoverWinnerId(walkoverMatch.teamA?.id || "")}
                  className={`w-full p-2.5 rounded-lg border text-left text-xs font-semibold transition-colors flex items-center justify-between ${
                    walkoverWinnerId === walkoverMatch.teamA?.id
                      ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                      : "border-border text-foreground hover:bg-muted"
                  }`}
                >
                  <span>{walkoverMatch.teamA?.name}</span>
                  {walkoverWinnerId === walkoverMatch.teamA?.id && (
                    <Badge className="bg-emerald-600 text-white text-[9px]">
                      জয়ী
                    </Badge>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setWalkoverWinnerId(walkoverMatch.teamB?.id || "")}
                  className={`w-full p-2.5 rounded-lg border text-left text-xs font-semibold transition-colors flex items-center justify-between ${
                    walkoverWinnerId === walkoverMatch.teamB?.id
                      ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                      : "border-border text-foreground hover:bg-muted"
                  }`}
                >
                  <span>{walkoverMatch.teamB?.name}</span>
                  {walkoverWinnerId === walkoverMatch.teamB?.id && (
                    <Badge className="bg-emerald-600 text-white text-[9px]">
                      জয়ী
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
                className="text-xs"
              >
                {bn.common.cancel}
              </Button>
              <Button
                onClick={handleWalkoverSubmit}
                disabled={isSubmitting || !walkoverWinnerId}
                className="bg-rose-600 hover:bg-rose-700 text-white text-xs"
              >
                {isSubmitting ? bn.common.loading : "ওয়াকওভার নিশ্চিত করুন"}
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
                ? formatBanglaDate(m.scheduledAt)
                : "নির্ধারিত সময়",
              groundName: m.groundName,
              teamAName: m.teamA?.name || "দল ১",
              teamBName: m.teamB?.name || "দল ২",
              isBye: m.isBye,
              statusLabel: m.isBye
                ? "বাই"
                : m.status === "COMPLETED" || m.status === "WALKOVER"
                ? "সমাপ্ত"
                : m.status === "LIVE"
                ? "লাইভ"
                : "নির্ধারিত",
            })),
          } satisfies DayFixtureListCardData}
        />
      )}
    </div>
  );
}

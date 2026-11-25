"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits, fromBengaliDigits, formatWinMargin, WinType } from "@/lib/format/bangla";
import { Card, CardContent } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Trophy,
  ChevronLeft,
  UserPlus,
  Sparkles,
  Check,
  AlertCircle,
  ShieldAlert,
  Trash2,
  Printer,
} from "lucide-react";
import { autoSuggestMoM, MoMSuggestion } from "@/lib/cricket/mom-suggest";
import {
  MatchResultTypeValue,
  ballsToOvers,
  parseAndValidateOvers,
} from "@/lib/match/quick-result-schema";
import { MatchCardButton } from "@/components/cards/match-card-button";

export interface SquadPlayer {
  id: string;
  name: string;
  khelaghorId: string;
  playingRole: string;
  area?: string | null;
  isMinor?: boolean;
}

export interface SquadMemberItem {
  id: string;
  playerId: string;
  isCaptain: boolean;
  player: SquadPlayer;
}

export interface MatchTeamData {
  id: string;
  name: string;
  shortName: string;
  themeColor?: string | null;
  squad: SquadMemberItem[];
}

export interface InitialMatchData {
  tournament: {
    id: string;
    name: string;
    slug: string;
    rulesJson?: unknown;
  };
  match: {
    id: string;
    matchNo: number;
    roundNumber: number;
    roundName: string;
    status: string;
    teamAId: string | null;
    teamBId: string | null;
    teamA: MatchTeamData | null;
    teamB: MatchTeamData | null;
    winnerTeamId?: string | null;
    resultType?: string | null;
    marginRuns?: number | null;
    marginWickets?: number | null;
    momPlayerId?: string | null;
    ogVersion?: number | null;
    innings?: unknown[];
    playerStats?: unknown[];
  };
  rules?: unknown;
  suggestedMoM: MoMSuggestion[];
  isDownstreamLocked?: boolean;
  lockedMatch?: {
    id: string;
    matchNo: number;
    roundNumber: number;
    status: string;
  } | null;
}

interface PerformerStat {
  tempKey: string;
  playerId: string;
  playerName: string;
  teamId: string;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  oversBowled: number | string;
  runsConceded: number;
  wickets: number;
  catches: number;
  runOuts: number;
  stumpings: number;
}

export function QuickResultForm({
  tournamentId,
  matchId,
  initialData,
}: {
  tournamentId: string;
  matchId: string;
  initialData: InitialMatchData;
}) {
  const router = useRouter();
  const { match, rules } = initialData;

  const teamA = useMemo(
    () => match.teamA || { id: match.teamAId || "A", name: "Team A", shortName: "A", squad: [] },
    [match.teamA, match.teamAId]
  );
  const teamB = useMemo(
    () => match.teamB || { id: match.teamBId || "B", name: "Team B", shortName: "B", squad: [] },
    [match.teamB, match.teamBId]
  );
  const teamAId = match.teamAId || teamA.id;
  const teamBId = match.teamBId || teamB.id;

  const rulesObj = rules as {
    oversPerInnings?: number;
    playersPerTeam?: number;
    ballsPerOver?: number;
  } | null | undefined;
  const defaultOvers = rulesObj?.oversPerInnings ?? 8;
  const maxSquadCap = rulesObj?.playersPerTeam ?? 9;
  const ballsPerOver = rulesObj?.ballsPerOver ?? 6;

  // Local squad state for both teams (updated when inline players are added)
  const [squadA, setSquadA] = useState<SquadMemberItem[]>(teamA.squad || []);
  const [squadB, setSquadB] = useState<SquadMemberItem[]>(teamB.squad || []);

  const isCompleted = match.status === "COMPLETED";
  const isLive = match.status === "LIVE";
  const [confirmOverwriteLive, setConfirmOverwriteLive] = useState<boolean>(false);
  const isDownstreamLocked = Boolean(initialData.isDownstreamLocked);

  const existingInnings = (match.innings as Array<{
    inningsNo: number;
    battingTeamId: string;
    bowlingTeamId: string;
    runs: number;
    wickets: number;
    legalBalls: number;
    allottedBalls?: number | null;
  }>) || [];
  const inn1Data = existingInnings.find((i) => i.inningsNo === 1);
  const inn2Data = existingInnings.find((i) => i.inningsNo === 2);

  // 1. Batting order selection: who batted first?
  const [firstBattingTeamId, setFirstBattingTeamId] = useState<string>(
    inn1Data?.battingTeamId || teamAId
  );
  const secondBattingTeamId = firstBattingTeamId === teamAId ? teamBId : teamAId;

  const team1 = firstBattingTeamId === teamAId ? teamA : teamB;
  const team2 = firstBattingTeamId === teamAId ? teamB : teamA;

  // 2. Innings 1 state
  const [inn1Runs, setInn1Runs] = useState<number>(inn1Data?.runs ?? 0);
  const [inn1Wickets, setInn1Wickets] = useState<number>(inn1Data?.wickets ?? 0);
  const [inn1Overs, setInn1Overs] = useState<string>(
    inn1Data ? ballsToOvers(inn1Data.legalBalls, 6) : String(defaultOvers)
  );
  const [inn1AllottedOvers, setInn1AllottedOvers] = useState<string>(
    inn1Data?.allottedBalls ? ballsToOvers(inn1Data.allottedBalls, 6) : ""
  );

  // 3. Innings 2 state
  const [inn2Runs, setInn2Runs] = useState<number>(inn2Data?.runs ?? 0);
  const [inn2Wickets, setInn2Wickets] = useState<number>(inn2Data?.wickets ?? 0);
  const [inn2Overs, setInn2Overs] = useState<string>(
    inn2Data ? ballsToOvers(inn2Data.legalBalls, 6) : String(defaultOvers)
  );
  const [inn2AllottedOvers, setInn2AllottedOvers] = useState<string>(
    inn2Data?.allottedBalls ? ballsToOvers(inn2Data.allottedBalls, 6) : ""
  );

  // 4. Result & Winner selection
  const [winnerTeamId, setWinnerTeamId] = useState<string>(match.winnerTeamId || "");
  const [resultType, setResultType] = useState<MatchResultTypeValue>(
    (match.resultType as MatchResultTypeValue) || "BY_RUNS"
  );
  const [marginRuns, setMarginRuns] = useState<number>(match.marginRuns ?? 0);
  const [marginWickets, setMarginWickets] = useState<number>(match.marginWickets ?? 0);

  // 5. Player performances (top 2-4 lines)
  const initialPerformers = useMemo<PerformerStat[]>(() => {
    const existingStats = (match.playerStats as Array<{
      id?: string;
      playerId: string;
      teamId: string;
      runs: number;
      ballsFaced: number;
      fours: number;
      sixes: number;
      isOut: boolean;
      ballsBowled: number;
      runsConceded: number;
      wickets: number;
      catches: number;
      runOuts: number;
      stumpings: number;
      player?: { id: string; name: string; khelaghorId: string };
    }>) || [];

    if (existingStats.length === 0) return [];
    return existingStats.map((s) => ({
      tempKey: s.id || s.playerId,
      playerId: s.playerId,
      playerName: s.player?.name || "Player",
      teamId: s.teamId,
      runs: s.runs,
      ballsFaced: s.ballsFaced,
      fours: s.fours,
      sixes: s.sixes,
      isOut: Boolean(s.isOut),
      oversBowled: ballsToOvers(s.ballsBowled, 6),
      runsConceded: s.runsConceded,
      wickets: s.wickets,
      catches: s.catches,
      runOuts: s.runOuts,
      stumpings: s.stumpings,
    }));
  }, [match.playerStats]);

  const [performers, setPerformers] = useState<PerformerStat[]>(initialPerformers);

  // 6. Man of the Match selection
  const [selectedMomId, setSelectedMomId] = useState<string>(match.momPlayerId || "");

  // Inline Player Add modal/drawer state
  const [showInlineAddModal, setShowInlineAddModal] = useState<boolean>(false);
  const [inlineTeamId, setInlineTeamId] = useState<string>(teamAId);
  const [inlineName, setInlineName] = useState<string>("");
  const [inlineArea, setInlineArea] = useState<string>("");
  const [inlineRole, setInlineRole] = useState<string>("ALL_ROUNDER");
  const [inlineIsMinor, setInlineIsMinor] = useState<boolean>(false);
  const [isAddingPlayer, setIsAddingPlayer] = useState<boolean>(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Auto-calculate winner & margins when scores change if user hasn't overridden
  const handleAutoResultEvaluation = (
    r1: number,
    w1: number,
    r2: number,
    w2: number
  ) => {
    if (isDownstreamLocked) return;

    if (r2 > r1) {
      // Chasing team won
      setWinnerTeamId(secondBattingTeamId);
      setResultType("BY_WICKETS");
      const remainingWickets = Math.max(0, maxSquadCap - 1 - w2);
      setMarginWickets(remainingWickets);
      setMarginRuns(0);
    } else if (r1 > r2) {
      // First batting team won
      setWinnerTeamId(firstBattingTeamId);
      setResultType("BY_RUNS");
      setMarginRuns(r1 - r2);
      setMarginWickets(0);
    } else if (r1 === r2 && r1 > 0) {
      // Tie
      setResultType("TIE");
      setMarginRuns(0);
      setMarginWickets(0);
    }
  };

  // Live Auto-Suggested MoM candidates based on current performers
  const suggestedMoMs: MoMSuggestion[] = useMemo(() => {
    if (performers.length === 0) return [];

    return autoSuggestMoM(
      performers.map((p) => ({
        playerId: p.playerId,
        playerName: p.playerName,
        teamId: p.teamId,
        runs: p.runs,
        ballsFaced: p.ballsFaced,
        fours: p.fours,
        sixes: p.sixes,
        wickets: p.wickets,
        oversBowled: Number(p.oversBowled) || 0,
        runsConceded: p.runsConceded,
        catches: p.catches,
        runOuts: p.runOuts,
        stumpings: p.stumpings,
      })),
      winnerTeamId,
      3
    );
  }, [performers, winnerTeamId]);

  // Combined squad pool
  const allSquadPlayers = useMemo(() => {
    const listA = squadA.map((s) => ({
      ...s.player,
      teamId: teamAId,
      teamName: teamA.name,
    }));
    const listB = squadB.map((s) => ({
      ...s.player,
      teamId: teamBId,
      teamName: teamB.name,
    }));
    return [...listA, ...listB];
  }, [squadA, squadB, teamAId, teamBId, teamA.name, teamB.name]);

  // Add new performer row
  const handleAddPerformer = (teamId: string, player: SquadPlayer) => {
    // Check if already added
    if (performers.some((p) => p.playerId === player.id)) return;

    const newPerformer: PerformerStat = {
      tempKey: `${player.id}-${Date.now()}`,
      playerId: player.id,
      playerName: player.name,
      teamId,
      runs: 0,
      ballsFaced: 0,
      fours: 0,
      sixes: 0,
      isOut: false,
      oversBowled: 0,
      runsConceded: 0,
      wickets: 0,
      catches: 0,
      runOuts: 0,
      stumpings: 0,
    };
    setPerformers((prev) => [...prev, newPerformer]);
  };

  const handleRemovePerformer = (playerId: string) => {
    setPerformers((prev) => prev.filter((p) => p.playerId !== playerId));
    if (selectedMomId === playerId) {
      setSelectedMomId("");
    }
  };

  const updatePerformerField = (
    playerId: string,
    field: keyof PerformerStat,
    value: string | number | boolean
  ) => {
    setPerformers((prev) =>
      prev.map((p) => (p.playerId === playerId ? { ...p, [field]: value } : p))
    );
  };

  // Handle inline player creation
  const handleCreateInlinePlayer = async () => {
    if (!inlineName.trim()) {
      setInlineError("খেলোয়াড়ের নাম আবশ্যক");
      return;
    }

    setIsAddingPlayer(true);
    setInlineError(null);

    try {
      const res = await fetch(
        `/api/tournaments/${tournamentId}/teams/${inlineTeamId}/players/inline`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: inlineName.trim(),
            area: inlineArea.trim() || undefined,
            playingRole: inlineRole,
            isMinor: inlineIsMinor,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to add inline player");
      }

      const createdMember: SquadMemberItem = data.squadMember;

      // Update appropriate team's local squad
      if (inlineTeamId === match.teamAId) {
        setSquadA((prev) => [...prev, createdMember]);
      } else {
        setSquadB((prev) => [...prev, createdMember]);
      }

      // Automatically add as a performer
      handleAddPerformer(inlineTeamId, createdMember.player);

      // Reset modal
      setInlineName("");
      setInlineArea("");
      setShowInlineAddModal(false);
    } catch (err: unknown) {
      setInlineError(err instanceof Error ? err.message : "সমস্যা হয়েছে");
    } finally {
      setIsAddingPlayer(false);
    }
  };

  // Structured Win Margin Text Preview
  const resultTextPreview = useMemo(() => {
    const winnerName =
      winnerTeamId === teamAId
        ? teamA.name
        : winnerTeamId === teamBId
        ? teamB.name
        : "";

    const winType: WinType = resultType as WinType;
    const margin =
      winType === "BY_RUNS"
        ? marginRuns
        : winType === "BY_WICKETS"
        ? marginWickets
        : undefined;

    return formatWinMargin({
      type: winType,
      winnerName,
      margin,
    });
  }, [winnerTeamId, resultType, marginRuns, marginWickets, teamA, teamB, teamAId, teamBId]);

  // Submit Quick Result
  const handleSubmit = async () => {
    setSubmitError(null);

    if (!winnerTeamId) {
      if (resultType === "TIE") {
        setSubmitError(
          "নকআউট ম্যাচে টাই হলে সুপার ওভার বা টাইব্রেকার বিজয়ী দল নির্বাচন করুন।"
        );
        return;
      }
      if (resultType === "ABANDONED") {
        setSubmitError(
          "নকআউট ম্যাচে পরিত্যক্ত হলে টস বা কমিটির সিদ্ধান্তের বিজয়ী দল নির্বাচন করুন।"
        );
        return;
      }
      setSubmitError(bn.quickResult.selectWinnerNotice);
      return;
    }

    if (resultType === "SUPER_OVER") {
      const r1 = Number(fromBengaliDigits(String(inn1Runs ?? "")).trim()) || 0;
      const r2 = Number(fromBengaliDigits(String(inn2Runs ?? "")).trim()) || 0;
      if (r1 !== r2) {
        setSubmitError(bn.quickResult.superOverScoresMustTie);
        return;
      }
    }

    if (isLive && !confirmOverwriteLive) {
      setSubmitError(bn.quickResult.matchIsLiveWarning);
      return;
    }

    setIsSubmitting(true);

    try {
      const normNum = (v: unknown, fallback = 0) => {
        const parsed = Number(fromBengaliDigits(String(v ?? "")).trim());
        return Number.isFinite(parsed) ? parsed : fallback;
      };
      const normOversStr = (v: unknown, fallback: number | string) => {
        const s = fromBengaliDigits(String(v ?? "")).trim();
        return s || String(fallback);
      };

      const inn1OversNorm = normOversStr(inn1Overs, defaultOvers);
      const inn2OversNorm = normOversStr(inn2Overs, defaultOvers);
      const inn1OversCheck = parseAndValidateOvers(inn1OversNorm, ballsPerOver);
      if (!inn1OversCheck.valid) {
        setSubmitError(inn1OversCheck.error || "১ম ইনিংসের ওভার সঠিক নয়");
        setIsSubmitting(false);
        return;
      }
      const inn2OversCheck = parseAndValidateOvers(inn2OversNorm, ballsPerOver);
      if (!inn2OversCheck.valid) {
        setSubmitError(inn2OversCheck.error || "২য় ইনিংসের ওভার সঠিক নয়");
        setIsSubmitting(false);
        return;
      }

      const payload = {
        expectedOgVersion: isCompleted ? match.ogVersion ?? 1 : undefined,
        confirmOverwriteLive: isLive ? confirmOverwriteLive : undefined,
        firstBattingTeamId,
        innings1: {
          battingTeamId: firstBattingTeamId,
          bowlingTeamId: secondBattingTeamId,
          runs: normNum(inn1Runs, 0),
          wickets: normNum(inn1Wickets, 0),
          overs: inn1OversNorm,
          allottedOvers: inn1AllottedOvers ? normOversStr(inn1AllottedOvers, defaultOvers) : undefined,
        },
        innings2: {
          battingTeamId: secondBattingTeamId,
          bowlingTeamId: firstBattingTeamId,
          runs: normNum(inn2Runs, 0),
          wickets: normNum(inn2Wickets, 0),
          overs: inn2OversNorm,
          allottedOvers: inn2AllottedOvers ? normOversStr(inn2AllottedOvers, defaultOvers) : undefined,
        },
        winnerTeamId: winnerTeamId || null,
        resultType,
        marginRuns: resultType === "BY_RUNS" ? normNum(marginRuns, 0) : null,
        marginWickets: resultType === "BY_WICKETS" ? normNum(marginWickets, 0) : null,
        momPlayerId: selectedMomId || (suggestedMoMs.length > 0 ? suggestedMoMs[0].playerId : null),
        playerStats: performers.map((p) => ({
          playerId: p.playerId,
          teamId: p.teamId,
          runs: normNum(p.runs, 0),
          ballsFaced: normNum(p.ballsFaced, 0),
          fours: normNum(p.fours, 0),
          sixes: normNum(p.sixes, 0),
          isOut: Boolean(p.isOut),
          oversBowled: normOversStr(p.oversBowled, 0),
          runsConceded: normNum(p.runsConceded, 0),
          wickets: normNum(p.wickets, 0),
          catches: normNum(p.catches, 0),
          runOuts: normNum(p.runOuts, 0),
          stumpings: normNum(p.stumpings, 0),
        })),
      };

      const res = await fetch(
        `/api/tournaments/${tournamentId}/matches/${matchId}/result`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save match result");
      }

      // Success: redirect back to fixtures view
      router.push(`/organizer/tournaments/${tournamentId}`);
      router.refresh();
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : bn.common.error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-border pb-3">
        <Link
          href={`/organizer/tournaments/${tournamentId}`}
          className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 font-medium"
        >
          <ChevronLeft className="size-4" />
          <span>{bn.common.back}</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href={`/organizer/tournaments/${tournamentId}/print-sheet?matchId=${matchId}`}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "h-7 text-xs gap-1 border-slate-300 text-slate-700 hover:bg-slate-100"
            )}
          >
            <Printer className="size-3" />
            <span>স্কোরশিট</span>
          </Link>
          <Badge variant="outline" className="text-xs bg-emerald-50 text-emerald-800 border-emerald-300">
            {match.roundName} • ম্যাচ {toBengaliDigits(match.matchNo)}
          </Badge>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">
            {isCompleted ? bn.quickResult.editTitle : bn.quickResult.title}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {isCompleted ? bn.quickResult.editSubtitle : bn.quickResult.subtitle}
          </p>
        </div>
        {isCompleted && (
          <MatchCardButton
            tournament={{
              id: tournamentId,
              slug: initialData.tournament.slug,
              name: initialData.tournament.name,
            }}
            match={{
              id: matchId,
              matchNo: match.matchNo,
              roundName: match.roundName,
              status: "COMPLETED",
              teamA: { name: teamA.name },
              teamB: { name: teamB.name },
              winnerTeam:
                winnerTeamId === teamA.id
                  ? { name: teamA.name }
                  : winnerTeamId === teamB.id
                  ? { name: teamB.name }
                  : null,
              resultText: resultTextPreview,
            }}
            teamAScore={`${inn1Overs} ওভারে ${toBengaliDigits(inn1Runs)}/${toBengaliDigits(inn1Wickets)}`}
            teamBScore={`${inn2Overs} ওভারে ${toBengaliDigits(inn2Runs)}/${toBengaliDigits(inn2Wickets)}`}
            isStaff={true}
            variant="outline"
          />
        )}
      </div>

      {isLive && (
        <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 space-y-2">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="size-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-amber-900">
                {bn.quickResult.matchIsLiveWarning}
              </p>
              <p className="text-[11px] text-amber-800">
                এই ম্যাচটিতে বর্তমানে বল-বাই-বল লাইভ স্কোরিং চলছে। কুইক রেজাল্ট সংরক্ষণ করলে লাইভ স্কোরিং বন্ধ হয়ে যাবে এবং চূড়ান্ত ফলাফল নির্ধারিত হবে।
              </p>
            </div>
          </div>
          <label className="flex items-center gap-2 pt-1 text-xs font-semibold text-amber-950 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmOverwriteLive}
              onChange={(e) => setConfirmOverwriteLive(e.target.checked)}
              className="size-4 rounded text-amber-600"
            />
            <span>{bn.quickResult.confirmOverwriteLiveLabel}</span>
          </label>
        </div>
      )}

      {isDownstreamLocked && (
        <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-amber-900 flex items-start gap-2.5">
          <ShieldAlert className="size-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs font-bold text-amber-900">
              {bn.quickResult.downstreamMatchStartedShort}
            </p>
            <p className="text-[11px] text-amber-800">
              {bn.quickResult.downstreamMatchStarted}
            </p>
          </div>
        </div>
      )}

      {submitError && (
        <div className="p-3 text-xs bg-rose-50 border border-rose-300 text-rose-800 rounded-lg flex items-start gap-2">
          <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Head-to-Head Card */}
      <Card className="border border-border shadow-xs">
        <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3 text-center">
            {/* Team A */}
            <div className="p-3 rounded-lg bg-muted/40 border border-border/80">
              <div className="flex items-center justify-center gap-1.5 mb-1">
                <div
                  className="size-3 rounded-full"
                  style={{ backgroundColor: teamA.themeColor || "#16a34a" }}
                />
                <span className="font-bold text-sm text-foreground">
                  {teamA.name}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                স্কোয়াড: {toBengaliDigits(squadA.length)}/{toBengaliDigits(maxSquadCap)} জন
              </p>
            </div>

            {/* Team B */}
            <div className="p-3 rounded-lg bg-muted/40 border border-border/80">
              <div className="flex items-center justify-center gap-1.5 mb-1">
                <div
                  className="size-3 rounded-full"
                  style={{ backgroundColor: teamB.themeColor || "#2563eb" }}
                />
                <span className="font-bold text-sm text-foreground">
                  {teamB.name}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                স্কোয়াড: {toBengaliDigits(squadB.length)}/{toBengaliDigits(maxSquadCap)} জন
              </p>
            </div>
          </div>

          {/* Section 1: First Batting Selection */}
          <div className="pt-2 border-t border-border">
            <label className="block text-xs font-semibold text-foreground mb-2">
              {bn.quickResult.firstBattingLabel}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFirstBattingTeamId(teamAId)}
                className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-all text-center ${
                  firstBattingTeamId === teamAId
                    ? "bg-emerald-600 text-white border-emerald-700 shadow-xs"
                    : "bg-muted text-muted-foreground border-border hover:bg-muted/80"
                }`}
              >
                {teamA.name} (১ম ব্যাটিং)
              </button>
              <button
                type="button"
                onClick={() => setFirstBattingTeamId(teamBId)}
                className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-all text-center ${
                  firstBattingTeamId === teamBId
                    ? "bg-emerald-600 text-white border-emerald-700 shadow-xs"
                    : "bg-muted text-muted-foreground border-border hover:bg-muted/80"
                }`}
              >
                {teamB.name} (১ম ব্যাটিং)
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Innings Scores */}
      <div className="space-y-4">
        {/* Innings 1 */}
        <Card className="border border-border shadow-xs">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <span className="text-xs font-bold text-foreground">
                {bn.quickResult.innings1Title} — {team1.name}
              </span>
              <Badge variant="outline" className="text-[10px] bg-slate-50">
                ১ম ইনিংস
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                  {bn.quickResult.runs}
                </label>
                <input
                  type="number"
                  min="0"
                  value={inn1Runs}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    setInn1Runs(val);
                    handleAutoResultEvaluation(val, inn1Wickets, inn2Runs, inn2Wickets);
                  }}
                  className="w-full text-center text-lg font-bold py-2 border rounded-lg bg-background text-foreground"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                  {bn.quickResult.wickets}
                </label>
                <input
                  type="number"
                  min="0"
                  max={maxSquadCap}
                  value={inn1Wickets}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    setInn1Wickets(val);
                    handleAutoResultEvaluation(inn1Runs, val, inn2Runs, inn2Wickets);
                  }}
                  className="w-full text-center text-lg font-bold py-2 border rounded-lg bg-background text-foreground"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                  {bn.quickResult.overs}
                </label>
                <input
                  type="text"
                  value={inn1Overs}
                  onChange={(e) => setInn1Overs(e.target.value)}
                  className="w-full text-center text-lg font-bold py-2 border rounded-lg bg-background text-foreground"
                />
              </div>
            </div>

            {/* Optional Shortened Match overs */}
            <div>
              <label className="text-[10px] text-muted-foreground block mb-1">
                {bn.quickResult.allottedOvers}
              </label>
              <input
                type="text"
                placeholder={bn.quickResult.allottedOversPlaceholder}
                value={inn1AllottedOvers}
                onChange={(e) => setInn1AllottedOvers(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 border rounded-md bg-background text-foreground"
              />
            </div>
          </CardContent>
        </Card>

        {/* Innings 2 */}
        <Card className="border border-border shadow-xs">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <span className="text-xs font-bold text-foreground">
                {bn.quickResult.innings2Title} — {team2.name}
              </span>
              <div className="text-[11px] text-emerald-700 font-semibold">
                টার্গেট: {toBengaliDigits(inn1Runs + 1)} রান
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                  {bn.quickResult.runs}
                </label>
                <input
                  type="number"
                  min="0"
                  value={inn2Runs}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    setInn2Runs(val);
                    handleAutoResultEvaluation(inn1Runs, inn1Wickets, val, inn2Wickets);
                  }}
                  className="w-full text-center text-lg font-bold py-2 border rounded-lg bg-background text-foreground"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                  {bn.quickResult.wickets}
                </label>
                <input
                  type="number"
                  min="0"
                  max={maxSquadCap}
                  value={inn2Wickets}
                  onChange={(e) => {
                    const val = Number(e.target.value) || 0;
                    setInn2Wickets(val);
                    handleAutoResultEvaluation(inn1Runs, inn1Wickets, inn2Runs, val);
                  }}
                  className="w-full text-center text-lg font-bold py-2 border rounded-lg bg-background text-foreground"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                  {bn.quickResult.overs}
                </label>
                <input
                  type="text"
                  value={inn2Overs}
                  onChange={(e) => setInn2Overs(e.target.value)}
                  className="w-full text-center text-lg font-bold py-2 border rounded-lg bg-background text-foreground"
                />
              </div>
            </div>

            {/* Optional Shortened Match overs */}
            <div>
              <label className="text-[10px] text-muted-foreground block mb-1">
                {bn.quickResult.allottedOvers}
              </label>
              <input
                type="text"
                placeholder={bn.quickResult.allottedOversPlaceholder}
                value={inn2AllottedOvers}
                onChange={(e) => setInn2AllottedOvers(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 border rounded-md bg-background text-foreground"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Section 3: Winner & Structured Result */}
      <Card className="border border-border shadow-xs">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="text-xs font-bold text-foreground">
              {bn.quickResult.winnerLabel} ও ফলাফল
            </span>
            <Badge className="bg-emerald-600 text-white text-[10px]">
              ফাইনাল ফলাফল
            </Badge>
          </div>

          {/* Winner Selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-foreground">
                {bn.quickResult.winnerLabel}
              </label>
              {isDownstreamLocked && (
                <Badge variant="outline" className="text-[10px] text-amber-800 bg-amber-50 border-amber-300">
                  {bn.quickResult.downstreamLockedNotice}
                </Badge>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isDownstreamLocked}
                onClick={() => {
                  if (isDownstreamLocked) return;
                  setWinnerTeamId(teamAId);
                  if (resultType === "TIE") setResultType("BY_RUNS");
                }}
                className={`py-2 px-3 text-xs font-semibold rounded-lg border text-center transition-all ${
                  isDownstreamLocked
                    ? winnerTeamId === teamAId
                      ? "bg-emerald-700 text-white border-emerald-800 cursor-not-allowed opacity-90"
                      : "bg-muted text-muted-foreground border-border cursor-not-allowed opacity-50"
                    : winnerTeamId === teamAId
                    ? "bg-emerald-600 text-white border-emerald-700 shadow-xs"
                    : "bg-muted text-muted-foreground border-border hover:bg-muted/80"
                }`}
              >
                {teamA.name}
              </button>
              <button
                type="button"
                disabled={isDownstreamLocked}
                onClick={() => {
                  if (isDownstreamLocked) return;
                  setWinnerTeamId(teamBId);
                  if (resultType === "TIE") setResultType("BY_WICKETS");
                }}
                className={`py-2 px-3 text-xs font-semibold rounded-lg border text-center transition-all ${
                  isDownstreamLocked
                    ? winnerTeamId === teamBId
                      ? "bg-emerald-700 text-white border-emerald-800 cursor-not-allowed opacity-90"
                      : "bg-muted text-muted-foreground border-border cursor-not-allowed opacity-50"
                    : winnerTeamId === teamBId
                    ? "bg-emerald-600 text-white border-emerald-700 shadow-xs"
                    : "bg-muted text-muted-foreground border-border hover:bg-muted/80"
                }`}
              >
                {teamB.name}
              </button>
            </div>
          </div>

          {/* Result Type & Margin */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">
                {bn.quickResult.resultTypeLabel}
              </label>
              <select
                value={resultType}
                onChange={(e) => setResultType(e.target.value as MatchResultTypeValue)}
                className="w-full text-xs px-2.5 py-2 border rounded-lg bg-background text-foreground"
              >
                <option value="BY_RUNS">{bn.quickResult.typeByRuns}</option>
                <option value="BY_WICKETS">{bn.quickResult.typeByWickets}</option>
                <option value="SUPER_OVER">{bn.quickResult.typeSuperOver}</option>
                <option value="TIE">{bn.quickResult.typeTie}</option>
                <option value="WALKOVER">{bn.quickResult.typeWalkover}</option>
                <option value="ABANDONED">{bn.quickResult.typeAbandoned}</option>
              </select>
            </div>

            {resultType === "BY_RUNS" && (
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">
                  {bn.quickResult.marginRunsLabel}
                </label>
                <input
                  type="number"
                  min="0"
                  value={marginRuns}
                  onChange={(e) => setMarginRuns(Number(e.target.value) || 0)}
                  className="w-full text-xs px-2.5 py-2 border rounded-lg bg-background text-foreground"
                />
              </div>
            )}

            {resultType === "BY_WICKETS" && (
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">
                  {bn.quickResult.marginWicketsLabel}
                </label>
                <input
                  type="number"
                  min="0"
                  value={marginWickets}
                  onChange={(e) => setMarginWickets(Number(e.target.value) || 0)}
                  className="w-full text-xs px-2.5 py-2 border rounded-lg bg-background text-foreground"
                />
              </div>
            )}
          </div>

          {/* Win Margin Preview Banner */}
          {resultTextPreview && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-center text-xs font-bold text-emerald-800">
              ফলাফল: {resultTextPreview}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Section 4: Top Performers (Top 2-4 Batters / Bowlers) + Inline Player Add */}
      <Card className="border border-border shadow-xs">
        <CardContent className="p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <div>
              <span className="text-xs font-bold text-foreground">
                {bn.quickResult.topPerformersTitle}
              </span>
              <p className="text-[10px] text-muted-foreground">
                {bn.quickResult.topPerformersDesc}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setInlineTeamId(teamAId);
                setShowInlineAddModal(true);
              }}
              className="text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50 h-8 gap-1"
            >
              <UserPlus className="size-3.5" />
              <span>{bn.quickResult.inlineAddBtn}</span>
            </Button>
          </div>

          {/* Player Pickers for Team A and Team B */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Team A Picker */}
            <div className="p-2.5 rounded-lg bg-muted/30 border border-border space-y-2">
              <span className="text-[11px] font-semibold text-foreground block">
                {teamA.name} থেকে পারফর্মার যোগ করুন:
              </span>
              {squadA.length === 0 ? (
                <div className="text-[11px] text-amber-600 italic">
                  কোনো খেলোয়াড় নিবন্ধিত নেই। নিচের বাটনে নতুন খেলোয়াড় যোগ করুন।
                </div>
              ) : (
                <select
                  onChange={(e) => {
                    const found = squadA.find((s) => s.player.id === e.target.value);
                    if (found) handleAddPerformer(teamAId, found.player);
                    e.target.value = "";
                  }}
                  className="w-full text-xs px-2 py-1.5 border rounded-md bg-background text-foreground"
                >
                  <option value="">+ খেলোয়াড় নির্বাচন করুন</option>
                  {squadA.map((s) => (
                    <option key={s.player.id} value={s.player.id}>
                      {s.player.name} ({s.player.khelaghorId})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Team B Picker */}
            <div className="p-2.5 rounded-lg bg-muted/30 border border-border space-y-2">
              <span className="text-[11px] font-semibold text-foreground block">
                {teamB.name} থেকে পারফর্মার যোগ করুন:
              </span>
              {squadB.length === 0 ? (
                <div className="text-[11px] text-amber-600 italic">
                  কোনো খেলোয়াড় নিবন্ধিত নেই। নিচের বাটনে নতুন খেলোয়াড় যোগ করুন।
                </div>
              ) : (
                <select
                  onChange={(e) => {
                    const found = squadB.find((s) => s.player.id === e.target.value);
                    if (found) handleAddPerformer(teamBId, found.player);
                    e.target.value = "";
                  }}
                  className="w-full text-xs px-2 py-1.5 border rounded-md bg-background text-foreground"
                >
                  <option value="">+ খেলোয়াড় নির্বাচন করুন</option>
                  {squadB.map((s) => (
                    <option key={s.player.id} value={s.player.id}>
                      {s.player.name} ({s.player.khelaghorId})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Added Performers List */}
          {performers.length === 0 ? (
            <div className="text-center py-4 text-xs text-muted-foreground border border-dashed rounded-lg">
              কোনো পারফর্মার যোগ করা হয়নি। ম্যান অব দ্য ম্যাচ ও ব্যক্তিগত স্কোরের জন্য ২-৪ জন সেরা খেলোয়াড় যোগ করুন।
            </div>
          ) : (
            <div className="space-y-3">
              {performers.map((p) => {
                const teamName = p.teamId === teamAId ? teamA.name : teamB.name;
                return (
                  <div
                    key={p.playerId}
                    className="p-3 rounded-lg border border-border bg-card space-y-2.5 shadow-2xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-foreground">
                          {p.playerName}
                        </span>
                        <Badge variant="outline" className="text-[10px] py-0">
                          {teamName}
                        </Badge>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemovePerformer(p.playerId)}
                        className="text-rose-600 hover:text-rose-700 h-6 px-1.5 text-xs"
                      >
                        <Trash2 className="size-3.5 mr-1" />
                        <span>বাদ দিন</span>
                      </Button>
                    </div>

                    {/* Batting inputs */}
                    <div className="grid grid-cols-4 gap-2 text-xs">
                      <div>
                        <span className="text-[10px] text-muted-foreground block">রান</span>
                        <input
                          type="number"
                          min="0"
                          value={p.runs}
                          onChange={(e) =>
                            updatePerformerField(p.playerId, "runs", Number(e.target.value) || 0)
                          }
                          className="w-full text-center py-1 border rounded bg-background"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground block">বল</span>
                        <input
                          type="number"
                          min="0"
                          value={p.ballsFaced}
                          onChange={(e) =>
                            updatePerformerField(p.playerId, "ballsFaced", Number(e.target.value) || 0)
                          }
                          className="w-full text-center py-1 border rounded bg-background"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground block">৪</span>
                        <input
                          type="number"
                          min="0"
                          value={p.fours}
                          onChange={(e) =>
                            updatePerformerField(p.playerId, "fours", Number(e.target.value) || 0)
                          }
                          className="w-full text-center py-1 border rounded bg-background"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground block">৬</span>
                        <input
                          type="number"
                          min="0"
                          value={p.sixes}
                          onChange={(e) =>
                            updatePerformerField(p.playerId, "sixes", Number(e.target.value) || 0)
                          }
                          className="w-full text-center py-1 border rounded bg-background"
                        />
                      </div>
                    </div>

                    {/* Bowling & Fielding inputs */}
                    <div className="grid grid-cols-4 gap-2 text-xs pt-1 border-t border-border/50">
                      <div>
                        <span className="text-[10px] text-muted-foreground block">ওভার</span>
                        <input
                          type="text"
                          value={p.oversBowled}
                          onChange={(e) =>
                            updatePerformerField(p.playerId, "oversBowled", e.target.value)
                          }
                          className="w-full text-center py-1 border rounded bg-background"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground block">রান দেওয়া</span>
                        <input
                          type="number"
                          min="0"
                          value={p.runsConceded}
                          onChange={(e) =>
                            updatePerformerField(
                              p.playerId,
                              "runsConceded",
                              Number(e.target.value) || 0
                            )
                          }
                          className="w-full text-center py-1 border rounded bg-background"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground block">উইকেট</span>
                        <input
                          type="number"
                          min="0"
                          value={p.wickets}
                          onChange={(e) =>
                            updatePerformerField(p.playerId, "wickets", Number(e.target.value) || 0)
                          }
                          className="w-full text-center py-1 border rounded bg-background"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground block">ক্যাচ</span>
                        <input
                          type="number"
                          min="0"
                          value={p.catches}
                          onChange={(e) =>
                            updatePerformerField(p.playerId, "catches", Number(e.target.value) || 0)
                          }
                          className="w-full text-center py-1 border rounded bg-background"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Section 5: Auto-Suggest MoM (Man of the Match) */}
      <Card className="border border-border shadow-xs">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <div className="flex items-center gap-1.5">
              <Trophy className="size-4 text-amber-500" />
              <span className="text-xs font-bold text-foreground">
                {bn.quickResult.momSectionTitle}
              </span>
            </div>
            <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[10px] flex items-center gap-1">
              <Sparkles className="size-3" />
              <span>{bn.quickResult.momAutoSuggestBadge}</span>
            </Badge>
          </div>

          <p className="text-[11px] text-muted-foreground">
            {bn.quickResult.momSuggestedDesc}
          </p>

          {/* Top 3 Suggestion Chips */}
          {suggestedMoMs.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {suggestedMoMs.map((sug) => {
                const isSelected = selectedMomId === sug.playerId;
                return (
                  <button
                    key={sug.playerId}
                    type="button"
                    onClick={() => setSelectedMomId(sug.playerId)}
                    className={`p-2.5 rounded-lg border text-left transition-all relative ${
                      isSelected
                        ? "bg-amber-50 border-amber-400 shadow-xs"
                        : "bg-muted/40 border-border hover:bg-muted"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-foreground">
                        {sug.playerName}
                      </span>
                      <Badge className="text-[9px] px-1 py-0 bg-amber-600 text-white">
                        {toBengaliDigits(sug.impactPoints)} পয়েন্ট
                      </Badge>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1 truncate">
                      {sug.summaryBangla}
                    </p>
                    {isSelected && (
                      <div className="absolute top-1.5 right-1.5 size-4 bg-amber-500 rounded-full flex items-center justify-center text-white">
                        <Check className="size-2.5" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-slate-400 italic py-1">
              পারফর্মার যোগ করলে সেরা ৩ জনের পয়েন্ট অনুযায়ী প্রস্তাবনা প্রদর্শিত হবে।
            </div>
          )}

          {/* Manual MoM Select Dropdown */}
          <div className="pt-2 border-t border-border">
            <label className="text-[11px] font-medium text-muted-foreground block mb-1">
              বা অন্য যেকোনো খেলোয়াড় নির্বাচন করুন:
            </label>
            <select
              value={selectedMomId}
              onChange={(e) => setSelectedMomId(e.target.value)}
              className="w-full text-xs px-2.5 py-2 border rounded-lg bg-background text-foreground"
            >
              <option value="">-- ম্যান অব দ্য ম্যাচ বেছে নিন --</option>
              {allSquadPlayers.map((player) => (
                <option key={player.id} value={player.id}>
                  {player.name} ({player.teamName} - {player.khelaghorId})
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Section 6: Squad Lock & Elimination Warning + Submit Button */}
      <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 space-y-1">
        <div className="flex items-center gap-1.5 font-bold">
          <ShieldAlert className="size-4 text-amber-600 shrink-0" />
          <span>নকআউট টুর্নামেন্ট নীতি:</span>
        </div>
        <p className="text-[11px] leading-relaxed">
          {bn.quickResult.squadLockedNotice}
        </p>
      </div>

      <Button
        type="button"
        disabled={isSubmitting}
        onClick={handleSubmit}
        className="w-full h-12 text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md gap-2"
      >
        <Trophy className="size-4" />
        <span>
          {isSubmitting
            ? bn.quickResult.saving
            : isCompleted
            ? bn.quickResult.updateResultBtn
            : bn.quickResult.saveResultBtn}
        </span>
      </Button>

      {/* Modal: Inline Match-Day Player Add */}
      {showInlineAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="bg-card border border-border w-full max-w-md rounded-xl shadow-xl p-5 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  {bn.quickResult.inlineAddTitle}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  নিবন্ধন ছাড়া উপস্থিত খেলোয়াড় সরাসরি স্কোয়াডে যোগ করুন
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowInlineAddModal(false)}
                className="h-8 w-8 p-0"
              >
                ✕
              </Button>
            </div>

            {inlineError && (
              <div className="p-2.5 text-xs bg-rose-50 border border-rose-300 text-rose-800 rounded-lg flex items-start gap-1.5">
                <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{inlineError}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">
                  কোন দলের খেলোয়াড়?
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setInlineTeamId(teamAId)}
                    className={`py-2 px-3 text-xs font-semibold rounded-lg border text-center transition-all ${
                      inlineTeamId === teamAId
                        ? "bg-emerald-600 text-white border-emerald-700"
                        : "bg-muted text-muted-foreground border-border hover:bg-muted/80"
                    }`}
                  >
                    {teamA.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInlineTeamId(teamBId)}
                    className={`py-2 px-3 text-xs font-semibold rounded-lg border text-center transition-all ${
                      inlineTeamId === teamBId
                        ? "bg-emerald-600 text-white border-emerald-700"
                        : "bg-muted text-muted-foreground border-border hover:bg-muted/80"
                    }`}
                  >
                    {teamB.name}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">
                  খেলোয়াড়ের নাম *
                </label>
                <input
                  type="text"
                  placeholder={bn.quickResult.inlinePlayerNamePlaceholder}
                  value={inlineName}
                  onChange={(e) => setInlineName(e.target.value)}
                  className="w-full text-xs px-3 py-2 border rounded-lg bg-background text-foreground"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">
                  এলাকা / গ্রাম (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  placeholder={bn.quickResult.inlinePlayerAreaPlaceholder}
                  value={inlineArea}
                  onChange={(e) => setInlineArea(e.target.value)}
                  className="w-full text-xs px-3 py-2 border rounded-lg bg-background text-foreground"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">
                  {bn.quickResult.inlinePlayerRoleLabel}
                </label>
                <select
                  value={inlineRole}
                  onChange={(e) => setInlineRole(e.target.value)}
                  className="w-full text-xs px-3 py-2 border rounded-lg bg-background text-foreground"
                >
                  <option value="ALL_ROUNDER">{bn.squad.roleAllRounder}</option>
                  <option value="BATTER">{bn.squad.roleBatter}</option>
                  <option value="BOWLER">{bn.squad.roleBowler}</option>
                  <option value="WICKET_KEEPER">{bn.squad.roleWicketKeeper}</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="inlineMinor"
                  checked={inlineIsMinor}
                  onChange={(e) => setInlineIsMinor(e.target.checked)}
                  className="size-4 rounded text-emerald-600"
                />
                <label htmlFor="inlineMinor" className="text-xs text-foreground cursor-pointer">
                  {bn.squad.isMinor}
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowInlineAddModal(false)}
                className="text-xs"
              >
                {bn.common.cancel}
              </Button>
              <Button
                disabled={isAddingPlayer}
                onClick={handleCreateInlinePlayer}
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1"
              >
                <UserPlus className="size-3.5" />
                <span>{isAddingPlayer ? "যোগ হচ্ছে..." : bn.quickResult.inlineAddBtn}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

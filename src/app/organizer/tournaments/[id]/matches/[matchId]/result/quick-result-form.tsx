"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { formatDigits, formatWinMarginLocalized } from "@/lib/i18n/config";
import { fromBengaliDigits, type WinType } from "@/lib/format/bangla";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { InfoHint } from "@/components/ui/info-hint";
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
  const dict = useDict();
  const locale = useLocale();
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

  // Live MoM candidates based on current performers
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
      setInlineError(dict.quickResult.playerNameRequired);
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
      setInlineError(err instanceof Error ? err.message : dict.common.error);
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

    return formatWinMarginLocalized(
      {
        type: winType,
        winnerName,
        margin,
      },
      locale
    );
  }, [winnerTeamId, resultType, marginRuns, marginWickets, teamA, teamB, teamAId, teamBId, locale]);

  // Submit Quick Result
  const handleSubmit = async () => {
    setSubmitError(null);

    if (!winnerTeamId) {
      if (resultType === "TIE") {
        setSubmitError(dict.quickResult.knockoutTieSelectWinner);
        return;
      }
      if (resultType === "ABANDONED") {
        setSubmitError(dict.quickResult.knockoutAbandonedSelectWinner);
        return;
      }
      setSubmitError(dict.quickResult.selectWinnerNotice);
      return;
    }

    if (resultType === "SUPER_OVER") {
      const r1 = Number(fromBengaliDigits(String(inn1Runs ?? "")).trim()) || 0;
      const r2 = Number(fromBengaliDigits(String(inn2Runs ?? "")).trim()) || 0;
      if (r1 !== r2) {
        setSubmitError(dict.quickResult.superOverScoresMustTie);
        return;
      }
    }

    if (isLive && !confirmOverwriteLive) {
      setSubmitError(dict.quickResult.matchIsLiveWarning);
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
        setSubmitError(inn1OversCheck.error || dict.quickResult.inn1OversInvalid);
        setIsSubmitting(false);
        return;
      }
      const inn2OversCheck = parseAndValidateOvers(inn2OversNorm, ballsPerOver);
      if (!inn2OversCheck.valid) {
        setSubmitError(inn2OversCheck.error || dict.quickResult.inn2OversInvalid);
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
      setSubmitError(err instanceof Error ? err.message : dict.common.error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-4 py-6 space-y-6 font-sans">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
        <Link
          href={`/organizer/tournaments/${tournamentId}`}
          className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 font-medium min-h-[44px] -my-2 py-2 cursor-pointer transition-colors"
        >
          <ChevronLeft className="size-4" />
          <span>{dict.common.back}</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href={`/organizer/tournaments/${tournamentId}/print-sheet?matchId=${matchId}`}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "min-h-[44px] h-9 text-xs px-3 gap-1.5 rounded-xl border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            )}
          >
            <Printer className="size-3.5" />
            <span>{dict.fixtures.scoresheetShort}</span>
          </Link>
          <Badge variant="outline" className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 py-1 px-2.5 rounded-full">
            {match.roundName} • {dict.fixtures.matchNumber} {formatDigits(match.matchNo, locale)}
          </Badge>
        </div>
      </div>

      {/* Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">
            {isCompleted ? dict.quickResult.editTitle : dict.quickResult.title}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {isCompleted ? dict.quickResult.editSubtitle : dict.quickResult.subtitle}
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
            teamAScore={dict.quickResult.oversScoreSummary(
              formatDigits(inn1Overs, locale),
              formatDigits(inn1Runs, locale),
              formatDigits(inn1Wickets, locale)
            )}
            teamBScore={dict.quickResult.oversScoreSummary(
              formatDigits(inn2Overs, locale),
              formatDigits(inn2Runs, locale),
              formatDigits(inn2Wickets, locale)
            )}
            isStaff={true}
            variant="outline"
            className="min-h-[44px] h-9 text-xs px-3 rounded-xl border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          />
        )}
      </div>

      {/* Safety Alerts (Never inside InfoHint) */}
      {isCompleted && !isDownstreamLocked && (
        <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-2xl text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <AlertCircle className="size-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
              {dict.quickResult.editTitle}
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              {dict.quickResult.editRecalculationWarning}
            </p>
          </div>
        </div>
      )}

      {isLive && (
        <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-2xl text-amber-900 dark:text-amber-200 space-y-2">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="size-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                {dict.quickResult.matchIsLiveWarning}
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                {dict.quickResult.liveOverrideNotice}
              </p>
            </div>
          </div>
          <label className="flex items-center gap-2 pt-1 text-xs font-semibold text-amber-950 dark:text-amber-100 cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              checked={confirmOverwriteLive}
              onChange={(e) => setConfirmOverwriteLive(e.target.checked)}
              className="size-4 rounded text-amber-600 cursor-pointer"
            />
            <span>{dict.quickResult.confirmOverwriteLiveLabel}</span>
          </label>
        </div>
      )}

      {isDownstreamLocked && (
        <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-2xl text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <ShieldAlert className="size-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
              {dict.quickResult.downstreamMatchStartedShort}
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              {dict.quickResult.downstreamMatchStarted}
            </p>
          </div>
        </div>
      )}

      {submitError && (
        <div className="p-3.5 text-xs bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-2xl flex items-start gap-2.5">
          <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{submitError}</span>
        </div>
      )}

      {/* Section 1: Head-to-Head & Batting Order */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3 text-center">
          {/* Team A */}
          <div className="p-3 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 min-w-0">
            <div className="flex items-center justify-center gap-1.5 mb-1 min-w-0">
              <div
                className="size-3 rounded-full shrink-0"
                style={{ backgroundColor: teamA.themeColor || "#16a34a" }}
              />
              <span className="font-bold text-sm text-foreground truncate">
                {teamA.name}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {dict.quickResult.squadCountSummary(
                formatDigits(squadA.length, locale),
                formatDigits(maxSquadCap, locale)
              )}
            </p>
          </div>

          {/* Team B */}
          <div className="p-3 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 min-w-0">
            <div className="flex items-center justify-center gap-1.5 mb-1 min-w-0">
              <div
                className="size-3 rounded-full shrink-0"
                style={{ backgroundColor: teamB.themeColor || "#2563eb" }}
              />
              <span className="font-bold text-sm text-foreground truncate">
                {teamB.name}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {dict.quickResult.squadCountSummary(
                formatDigits(squadB.length, locale),
                formatDigits(maxSquadCap, locale)
              )}
            </p>
          </div>
        </div>

        {/* Batting Order Selector */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
          <label className="block text-xs font-semibold text-foreground mb-2">
            {dict.quickResult.firstBattingLabel}
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setFirstBattingTeamId(teamAId)}
              className={`min-h-[44px] py-2.5 px-3 text-xs font-semibold rounded-xl border transition-all text-center flex items-center justify-center gap-1.5 cursor-pointer ${
                firstBattingTeamId === teamAId
                  ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-500 shadow-xs"
                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              {firstBattingTeamId === teamAId && <Check className="size-3.5 text-emerald-600 shrink-0" />}
              <span className="truncate">{teamA.name}</span>
            </button>
            <button
              type="button"
              onClick={() => setFirstBattingTeamId(teamBId)}
              className={`min-h-[44px] py-2.5 px-3 text-xs font-semibold rounded-xl border transition-all text-center flex items-center justify-center gap-1.5 cursor-pointer ${
                firstBattingTeamId === teamBId
                  ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-500 shadow-xs"
                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              {firstBattingTeamId === teamBId && <Check className="size-3.5 text-emerald-600 shrink-0" />}
              <span className="truncate">{teamB.name}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Section 2: Innings Scores */}
      <div className="space-y-4">
        {/* Innings 1 */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <span className="text-xs sm:text-sm font-bold text-foreground truncate">
              {team1.name}
            </span>
            <Badge variant="outline" className="text-[10px] bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 shrink-0">
              {dict.quickResult.innings1Short}
            </Badge>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                {dict.quickResult.runs}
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
                className="w-full text-center text-base sm:text-lg font-bold min-h-[44px] py-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                {dict.quickResult.wickets}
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
                className="w-full text-center text-base sm:text-lg font-bold min-h-[44px] py-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-medium text-muted-foreground">
                  {dict.quickResult.overs}
                </label>
                <InfoHint content={dict.quickResult.oversFormatHint} label={dict.quickResult.oversHintLabel} />
              </div>
              <input
                type="text"
                value={inn1Overs}
                onChange={(e) => setInn1Overs(e.target.value)}
                className="w-full text-center text-base sm:text-lg font-bold min-h-[44px] py-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Shortened Match overs */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] text-muted-foreground">
                {dict.quickResult.allottedOvers}
              </label>
              <InfoHint content={dict.quickResult.allottedOversHint} label={dict.quickResult.allottedOversHintLabel} />
            </div>
            <input
              type="text"
              placeholder={dict.quickResult.allottedOversPlaceholder}
              value={inn1AllottedOvers}
              onChange={(e) => setInn1AllottedOvers(e.target.value)}
              className="w-full text-xs px-3 min-h-[44px] border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {/* Innings 2 */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <span className="text-xs sm:text-sm font-bold text-foreground truncate">
              {team2.name}
            </span>
            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold shrink-0">
              {dict.quickResult.targetRunsSummary(formatDigits(inn1Runs + 1, locale))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                {dict.quickResult.runs}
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
                className="w-full text-center text-base sm:text-lg font-bold min-h-[44px] py-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                {dict.quickResult.wickets}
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
                className="w-full text-center text-base sm:text-lg font-bold min-h-[44px] py-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-medium text-muted-foreground">
                  {dict.quickResult.overs}
                </label>
                <InfoHint content={dict.quickResult.oversFormatHint} label={dict.quickResult.oversHintLabel} />
              </div>
              <input
                type="text"
                value={inn2Overs}
                onChange={(e) => setInn2Overs(e.target.value)}
                className="w-full text-center text-base sm:text-lg font-bold min-h-[44px] py-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Shortened Match overs */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] text-muted-foreground">
                {dict.quickResult.allottedOvers}
              </label>
              <InfoHint content={dict.quickResult.allottedOversHint} label={dict.quickResult.allottedOversHintLabel} />
            </div>
            <input
              type="text"
              placeholder={dict.quickResult.allottedOversPlaceholder}
              value={inn2AllottedOvers}
              onChange={(e) => setInn2AllottedOvers(e.target.value)}
              className="w-full text-xs px-3 min-h-[44px] border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>
      </div>

      {/* Section 3: Winner & Structured Result */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
          <span className="text-xs sm:text-sm font-bold text-foreground">
            {dict.quickResult.winnerAndResultTitle}
          </span>
          <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 text-[10px]">
            {dict.quickResult.resultHeading}
          </Badge>
        </div>

        {/* Winner Selector */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-foreground">
              {dict.quickResult.winnerLabel}
            </label>
            {isDownstreamLocked && (
              <Badge variant="outline" className="text-[10px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800">
                {dict.quickResult.downstreamLockedNotice}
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
              className={`min-h-[44px] py-2 px-3 text-xs font-semibold rounded-xl border text-center transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                isDownstreamLocked
                  ? winnerTeamId === teamAId
                    ? "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 cursor-not-allowed opacity-90"
                    : "bg-slate-50 dark:bg-slate-900 text-slate-400 dark:text-slate-600 border-slate-200 dark:border-slate-800 cursor-not-allowed opacity-50"
                  : winnerTeamId === teamAId
                  ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-500 shadow-xs"
                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              {winnerTeamId === teamAId && <Check className="size-3.5 text-emerald-600 shrink-0" />}
              <span className="truncate">{teamA.name}</span>
            </button>
            <button
              type="button"
              disabled={isDownstreamLocked}
              onClick={() => {
                if (isDownstreamLocked) return;
                setWinnerTeamId(teamBId);
                if (resultType === "TIE") setResultType("BY_WICKETS");
              }}
              className={`min-h-[44px] py-2 px-3 text-xs font-semibold rounded-xl border text-center transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                isDownstreamLocked
                  ? winnerTeamId === teamBId
                    ? "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 cursor-not-allowed opacity-90"
                    : "bg-slate-50 dark:bg-slate-900 text-slate-400 dark:text-slate-600 border-slate-200 dark:border-slate-800 cursor-not-allowed opacity-50"
                  : winnerTeamId === teamBId
                  ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-500 shadow-xs"
                  : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              {winnerTeamId === teamBId && <Check className="size-3.5 text-emerald-600 shrink-0" />}
              <span className="truncate">{teamB.name}</span>
            </button>
          </div>
        </div>

        {/* Result Type & Margin with InfoHint */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                {dict.quickResult.resultTypeLabel}
              </label>
              <InfoHint content={dict.quickResult.resultTypeRulesHint} label={dict.quickResult.resultTypeHintLabel} />
            </div>
            <select
              value={resultType}
              onChange={(e) => setResultType(e.target.value as MatchResultTypeValue)}
              className="w-full text-xs px-3 min-h-[44px] border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="BY_RUNS">{dict.quickResult.typeByRuns}</option>
              <option value="BY_WICKETS">{dict.quickResult.typeByWickets}</option>
              <option value="SUPER_OVER">{dict.quickResult.typeSuperOver}</option>
              <option value="TIE">{dict.quickResult.typeTie}</option>
              <option value="WALKOVER">{dict.quickResult.typeWalkover}</option>
              <option value="ABANDONED">{dict.quickResult.typeAbandoned}</option>
            </select>
          </div>

          {resultType === "BY_RUNS" && (
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1.5">
                {dict.quickResult.marginRunsLabel}
              </label>
              <input
                type="number"
                min="0"
                value={marginRuns}
                onChange={(e) => setMarginRuns(Number(e.target.value) || 0)}
                className="w-full text-xs px-3 min-h-[44px] border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          )}

          {resultType === "BY_WICKETS" && (
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1.5">
                {dict.quickResult.marginWicketsLabel}
              </label>
              <input
                type="number"
                min="0"
                value={marginWickets}
                onChange={(e) => setMarginWickets(Number(e.target.value) || 0)}
                className="w-full text-xs px-3 min-h-[44px] border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          )}
        </div>

        {/* Win Margin Preview Banner */}
        {resultTextPreview && (
          <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center text-xs font-bold text-emerald-800 dark:text-emerald-300">
            {dict.quickResult.resultPreviewLabel} {resultTextPreview}
          </div>
        )}
      </div>

      {/* Section 4: Top Performers + Inline Player Add */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
          <div className="flex items-center gap-1.5">
            <span className="text-xs sm:text-sm font-bold text-foreground">
              {dict.quickResult.topPerformersTitle}
            </span>
            <InfoHint content={dict.quickResult.partialStatsHint} label={dict.quickResult.performerHintLabel} />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setInlineTeamId(teamAId);
              setShowInlineAddModal(true);
            }}
            className="text-xs min-h-[44px] h-9 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 gap-1.5 rounded-xl cursor-pointer"
          >
            <UserPlus className="size-3.5" />
            <span>{dict.quickResult.inlineAddBtn}</span>
          </Button>
        </div>

        {/* Player Pickers for Team A and Team B */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Team A Picker */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <span className="text-xs font-semibold text-foreground block truncate">
              {teamA.name}
            </span>
            {squadA.length === 0 ? (
              <div className="text-[11px] text-amber-700 dark:text-amber-400">
                {dict.quickResult.noPlayersAddPrompt}
              </div>
            ) : (
              <select
                onChange={(e) => {
                  const found = squadA.find((s) => s.player.id === e.target.value);
                  if (found) handleAddPerformer(teamAId, found.player);
                  e.target.value = "";
                }}
                className="w-full text-xs px-2.5 min-h-[44px] border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="">+ {dict.quickResult.selectPlayer}</option>
                {squadA.map((s) => (
                  <option key={s.player.id} value={s.player.id}>
                    {s.player.name} ({s.player.khelaghorId})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Team B Picker */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <span className="text-xs font-semibold text-foreground block truncate">
              {teamB.name}
            </span>
            {squadB.length === 0 ? (
              <div className="text-[11px] text-amber-700 dark:text-amber-400">
                {dict.quickResult.noPlayersAddPrompt}
              </div>
            ) : (
              <select
                onChange={(e) => {
                  const found = squadB.find((s) => s.player.id === e.target.value);
                  if (found) handleAddPerformer(teamBId, found.player);
                  e.target.value = "";
                }}
                className="w-full text-xs px-2.5 min-h-[44px] border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="">+ {dict.quickResult.selectPlayer}</option>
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
          <div className="text-center py-6 text-xs text-muted-foreground border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            {dict.quickResult.noPerformersYet}
          </div>
        ) : (
          <div className="space-y-3">
            {performers.map((p) => {
              const teamName = p.teamId === teamAId ? teamA.name : teamB.name;
              return (
                <div
                  key={p.playerId}
                  className="p-3 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs sm:text-sm font-bold text-foreground truncate">
                        {p.playerName}
                      </span>
                      <Badge variant="outline" className="text-[10px] py-0.5 px-2 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 shrink-0">
                        {teamName}
                      </Badge>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemovePerformer(p.playerId)}
                      className="text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 min-h-[44px] h-9 px-2 text-xs cursor-pointer"
                    >
                      <Trash2 className="size-3.5 mr-1" />
                      <span>{dict.quickResult.removePerformerBtn}</span>
                    </Button>
                  </div>

                  {/* Batting inputs */}
                  <div className="grid grid-cols-4 gap-1.5 sm:gap-2 text-xs">
                    <div>
                      <span className="text-[10px] font-medium text-muted-foreground block mb-1 text-center">{dict.quickResult.runsScored}</span>
                      <input
                        type="number"
                        min="0"
                        value={p.runs}
                        onChange={(e) =>
                          updatePerformerField(p.playerId, "runs", Number(e.target.value) || 0)
                        }
                        className="w-full text-center min-h-[40px] py-1 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-medium text-muted-foreground block mb-1 text-center">{dict.quickResult.ballsFaced}</span>
                      <input
                        type="number"
                        min="0"
                        value={p.ballsFaced}
                        onChange={(e) =>
                          updatePerformerField(p.playerId, "ballsFaced", Number(e.target.value) || 0)
                        }
                        className="w-full text-center min-h-[40px] py-1 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-medium text-muted-foreground block mb-1 text-center">{dict.quickResult.fours}</span>
                      <input
                        type="number"
                        min="0"
                        value={p.fours}
                        onChange={(e) =>
                          updatePerformerField(p.playerId, "fours", Number(e.target.value) || 0)
                        }
                        className="w-full text-center min-h-[40px] py-1 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-medium text-muted-foreground block mb-1 text-center">{dict.quickResult.sixes}</span>
                      <input
                        type="number"
                        min="0"
                        value={p.sixes}
                        onChange={(e) =>
                          updatePerformerField(p.playerId, "sixes", Number(e.target.value) || 0)
                        }
                        className="w-full text-center min-h-[40px] py-1 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  {/* Bowling & Fielding inputs */}
                  <div className="grid grid-cols-4 gap-1.5 sm:gap-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <span className="text-[10px] font-medium text-muted-foreground block mb-1 text-center">{dict.quickResult.oversBowled}</span>
                      <input
                        type="text"
                        value={p.oversBowled}
                        onChange={(e) =>
                          updatePerformerField(p.playerId, "oversBowled", e.target.value)
                        }
                        className="w-full text-center min-h-[40px] py-1 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-medium text-muted-foreground block mb-1 text-center">{dict.quickResult.runsConceded}</span>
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
                        className="w-full text-center min-h-[40px] py-1 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-medium text-muted-foreground block mb-1 text-center">{dict.quickResult.wicketsTaken}</span>
                      <input
                        type="number"
                        min="0"
                        value={p.wickets}
                        onChange={(e) =>
                          updatePerformerField(p.playerId, "wickets", Number(e.target.value) || 0)
                        }
                        className="w-full text-center min-h-[40px] py-1 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-medium text-muted-foreground block mb-1 text-center">{dict.quickResult.catches}</span>
                      <input
                        type="number"
                        min="0"
                        value={p.catches}
                        onChange={(e) =>
                          updatePerformerField(p.playerId, "catches", Number(e.target.value) || 0)
                        }
                        className="w-full text-center min-h-[40px] py-1 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 5: MoM */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
          <div className="flex items-center gap-1.5">
            <Trophy className="size-4 text-emerald-600" />
            <span className="text-xs sm:text-sm font-bold text-foreground">
              {dict.quickResult.momSectionTitle}
            </span>
            <InfoHint content={dict.quickResult.momAutoSuggestHint} label={dict.quickResult.momHintLabel} />
          </div>
          <Badge className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 text-[10px] flex items-center gap-1">
            <Sparkles className="size-3" />
            <span>{dict.quickResult.momAutoSuggestBadge}</span>
          </Badge>
        </div>

        {/* Top 3 Suggestion Chips */}
        {suggestedMoMs.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
            {suggestedMoMs.map((sug) => {
              const isSelected = selectedMomId === sug.playerId;
              return (
                <button
                  key={sug.playerId}
                  type="button"
                  onClick={() => setSelectedMomId(sug.playerId)}
                  className={`min-h-[48px] p-3 rounded-xl border text-left transition-all relative cursor-pointer ${
                    isSelected
                      ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 shadow-xs"
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-foreground truncate">
                      {sug.playerName}
                    </span>
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/50 shrink-0">
                      {formatDigits(sug.impactPoints, locale)} {dict.quickResult.pointsUnit}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1 truncate">
                    {sug.summaryBangla}
                  </p>
                  {isSelected && (
                    <div className="absolute top-2 right-2 size-4 bg-emerald-600 rounded-full flex items-center justify-center text-white">
                      <Check className="size-2.5" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="text-xs text-muted-foreground italic py-1">
            {dict.quickResult.momEmptyHint}
          </div>
        )}

        {/* Manual MoM Select Dropdown */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <label className="text-xs font-medium text-muted-foreground block mb-1.5">
            {dict.quickResult.momManualPrompt}
          </label>
          <select
            value={selectedMomId}
            onChange={(e) => setSelectedMomId(e.target.value)}
            className="w-full text-xs px-3 min-h-[44px] border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
          >
            <option value="">{dict.quickResult.momSelectPlaceholder}</option>
            {allSquadPlayers.map((player) => (
              <option key={player.id} value={player.id}>
                {player.name} ({player.teamName} - {player.khelaghorId})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tournament Policy Banner */}
      <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-1">
        <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
          <ShieldAlert className="size-4 text-emerald-600 shrink-0" />
          <span>{dict.quickResult.tournamentRulesTitle}</span>
        </div>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {dict.quickResult.squadLockedNotice}
        </p>
      </div>

      {/* ONE Solid Emerald Primary Submit Button */}
      <Button
        type="button"
        disabled={isSubmitting}
        onClick={handleSubmit}
        className="w-full min-h-[48px] h-12 text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-xs gap-2 cursor-pointer transition-colors"
      >
        <Trophy className="size-4" />
        <span>
          {isSubmitting
            ? dict.quickResult.saving
            : isCompleted
            ? dict.quickResult.updateResultBtn
            : dict.quickResult.saveResultBtn}
        </span>
      </Button>

      {/* Modal: Inline Match-Day Player Add */}
      {showInlineAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-md rounded-2xl shadow-xl p-5 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  {dict.quickResult.inlineAddTitle}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {dict.quickResult.inlineAddModalDesc}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowInlineAddModal(false)}
                className="h-9 w-9 p-0 rounded-full cursor-pointer"
              >
                ✕
              </Button>
            </div>

            {inlineError && (
              <div className="p-3 text-xs bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-xl flex items-start gap-2">
                <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{inlineError}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-foreground block mb-1.5">
                  {dict.quickResult.whichTeamLabel}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setInlineTeamId(teamAId)}
                    className={`min-h-[44px] py-2 px-3 text-xs font-semibold rounded-xl border text-center transition-all cursor-pointer ${
                      inlineTeamId === teamAId
                        ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-500 shadow-xs"
                        : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    {teamA.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInlineTeamId(teamBId)}
                    className={`min-h-[44px] py-2 px-3 text-xs font-semibold rounded-xl border text-center transition-all cursor-pointer ${
                      inlineTeamId === teamBId
                        ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-500 shadow-xs"
                        : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    {teamB.name}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-foreground block mb-1">
                  {dict.quickResult.playerNameStarLabel}
                </label>
                <input
                  type="text"
                  placeholder={dict.quickResult.inlinePlayerNamePlaceholder}
                  value={inlineName}
                  onChange={(e) => setInlineName(e.target.value)}
                  className="w-full text-xs px-3 min-h-[44px] border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">
                  {dict.quickResult.inlinePlayerAreaPlaceholder}
                </label>
                <input
                  type="text"
                  placeholder={dict.quickResult.inlinePlayerAreaPlaceholder}
                  value={inlineArea}
                  onChange={(e) => setInlineArea(e.target.value)}
                  className="w-full text-xs px-3 min-h-[44px] border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">
                  {dict.quickResult.inlinePlayerRoleLabel}
                </label>
                <select
                  value={inlineRole}
                  onChange={(e) => setInlineRole(e.target.value)}
                  className="w-full text-xs px-3 min-h-[44px] border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                >
                  <option value="ALL_ROUNDER">{dict.squad.roleAllRounder}</option>
                  <option value="BATTER">{dict.squad.roleBatter}</option>
                  <option value="BOWLER">{dict.squad.roleBowler}</option>
                  <option value="WICKET_KEEPER">{dict.squad.roleWicketKeeper}</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1 min-h-[44px]">
                <input
                  type="checkbox"
                  id="inlineMinor"
                  checked={inlineIsMinor}
                  onChange={(e) => setInlineIsMinor(e.target.checked)}
                  className="size-4 rounded text-emerald-600 cursor-pointer"
                />
                <label htmlFor="inlineMinor" className="text-xs text-foreground cursor-pointer">
                  {dict.squad.isMinor}
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowInlineAddModal(false)}
                className="text-xs min-h-[44px] px-4 rounded-xl cursor-pointer"
              >
                {dict.common.cancel}
              </Button>
              <Button
                disabled={isAddingPlayer}
                onClick={handleCreateInlinePlayer}
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs min-h-[44px] px-4 rounded-xl gap-1.5 cursor-pointer"
              >
                <UserPlus className="size-3.5" />
                <span>{isAddingPlayer ? dict.quickResult.addingPlayer : dict.quickResult.inlineAddBtn}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

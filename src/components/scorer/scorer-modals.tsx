"use client";

import React, { useMemo, useState } from "react";
import {
  X,
  UserPlus,
  AlertTriangle,
  Check,
  ShieldAlert,
} from "lucide-react";
import type { TournamentRules } from "@/lib/cricket/rules-schema";
import type {
  ExtraType,
  InningsState,
  LineupPlayer,
  RetiredReason,
  TossDecision,
  WicketType,
} from "@/lib/cricket/scoring-reducer";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { InfoHint } from "@/components/ui/info-hint";

interface InlineQuickAddBoxProps {
  tournamentId: string;
  teamId: string;
  teamName: string;
  isOnline: boolean;
  onPlayerAdded: (player: LineupPlayer) => Promise<void>;
}

function InlineQuickAddBox({
  tournamentId,
  teamId,
  teamName,
  isOnline,
  onPlayerAdded,
}: InlineQuickAddBoxProps) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!isOnline) return null;

  const handleAdd = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch(
        `/api/tournaments/${tournamentId}/teams/${teamId}/players/inline`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmed, playingRole: "ALL_ROUNDER" }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || bn.common.error);
      }
      const sm = data.squadMember;
      await onPlayerAdded({
        playerId: sm.player.id,
        teamId,
        playerName: sm.player.name,
        isPlayingXI: true,
      });
      setName("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : bn.common.error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-2.5 space-y-2">
      <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
        {teamName} — {bn.quickResult.inlineAddTitle}
      </div>
      <div className="flex gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={bn.scorer.quickAddPlayerPlaceholder}
          className="min-h-[48px] bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 rounded-xl"
        />
        <Button
          type="button"
          onClick={handleAdd}
          disabled={saving || !name.trim()}
          className="min-h-[48px] min-w-[84px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1 shrink-0 rounded-xl"
        >
          <UserPlus className="size-4" />
          <span>{bn.scorer.quickAddPlayerBtn}</span>
        </Button>
      </div>
      {err && <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{err}</p>}
    </div>
  );
}

// ============================================================================
// 1. Toss & Opening Lineup Modal (MATCH_START / INNINGS_START)
// ============================================================================

export interface OpeningLineupModalProps {
  mode: "MATCH_START" | "INNINGS_START" | "SUPER_OVER";
  inningsNo: number;
  tournamentId: string;
  teamAId: string;
  teamBId: string;
  teamAName: string;
  teamBName: string;
  defaultBattingTeamId?: string;
  defaultBowlingTeamId?: string;
  rules: TournamentRules;
  lineup: LineupPlayer[];
  isOnline: boolean;
  onPlayerAdded: (player: LineupPlayer) => Promise<void>;
  onConfirm: (payload: {
    tossWonByTeamId?: string;
    tossDecision?: TossDecision;
    battingTeamId: string;
    bowlingTeamId: string;
    allottedBalls: number;
    strikerId: string;
    nonStrikerId: string;
    bowlerId: string;
    isSuperOver: boolean;
  }) => Promise<void>;
  onClose: () => void;
}

export function OpeningLineupModal({
  mode,
  inningsNo,
  tournamentId,
  teamAId,
  teamBId,
  teamAName,
  teamBName,
  defaultBattingTeamId,
  defaultBowlingTeamId,
  rules,
  lineup,
  isOnline,
  onPlayerAdded,
  onConfirm,
  onClose,
}: OpeningLineupModalProps) {
  const [tossWonByTeamId, setTossWonByTeamId] = useState<string>(teamAId);
  const [tossDecision, setTossDecision] = useState<TossDecision>("BAT");
  const [allottedOvers, setAllottedOvers] = useState<string>(
    mode === "SUPER_OVER" ? "1" : String(rules.oversPerInnings)
  );

  const { battingTeamId, bowlingTeamId, battingTeamName, bowlingTeamName } =
    useMemo(() => {
      if (mode === "MATCH_START") {
        const batId =
          tossDecision === "BAT"
            ? tossWonByTeamId
            : tossWonByTeamId === teamAId
              ? teamBId
              : teamAId;
        const bowlId = batId === teamAId ? teamBId : teamAId;
        return {
          battingTeamId: batId,
          bowlingTeamId: bowlId,
          battingTeamName: batId === teamAId ? teamAName : teamBName,
          bowlingTeamName: bowlId === teamAId ? teamAName : teamBName,
        };
      }
      const batId = defaultBattingTeamId || teamAId;
      const bowlId = defaultBowlingTeamId || teamBId;
      return {
        battingTeamId: batId,
        bowlingTeamId: bowlId,
        battingTeamName: batId === teamAId ? teamAName : teamBName,
        bowlingTeamName: bowlId === teamAId ? teamAName : teamBName,
      };
    }, [
      mode,
      tossDecision,
      tossWonByTeamId,
      teamAId,
      teamBId,
      teamAName,
      teamBName,
      defaultBattingTeamId,
      defaultBowlingTeamId,
    ]);

  const battingPlayers = useMemo(
    () => lineup.filter((p) => p.teamId === battingTeamId),
    [lineup, battingTeamId]
  );
  const bowlingPlayers = useMemo(
    () => lineup.filter((p) => p.teamId === bowlingTeamId),
    [lineup, bowlingTeamId]
  );

  const [strikerId, setStrikerId] = useState<string>(
    battingPlayers[0]?.playerId ?? ""
  );
  const [nonStrikerId, setNonStrikerId] = useState<string>(
    battingPlayers[1]?.playerId ?? ""
  );
  const [bowlerId, setBowlerId] = useState<string>(
    bowlingPlayers[0]?.playerId ?? ""
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!strikerId || !nonStrikerId || !bowlerId) {
      setErrorMsg(bn.scorer.missingLineupSelection);
      return;
    }
    if (strikerId === nonStrikerId) {
      setErrorMsg(bn.scorer.sameBatterError);
      return;
    }

    const oversNum = Math.max(
      1,
      Math.min(rules.oversPerInnings, Number(allottedOvers) || rules.oversPerInnings)
    );
    const allottedBalls =
      mode === "SUPER_OVER" ? rules.ballsPerOver : oversNum * rules.ballsPerOver;

    setSubmitting(true);
    try {
      await onConfirm({
        tossWonByTeamId: mode === "MATCH_START" ? tossWonByTeamId : undefined,
        tossDecision: mode === "MATCH_START" ? tossDecision : undefined,
        battingTeamId,
        bowlingTeamId,
        allottedBalls,
        strikerId,
        nonStrikerId,
        bowlerId,
        isSuperOver: mode === "SUPER_OVER",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-full max-w-lg rounded-t-2xl sm:rounded-2xl border-t sm:border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            {mode === "MATCH_START"
              ? bn.scorer.tossModalTitle
              : mode === "SUPER_OVER"
                ? bn.scorer.superOverModalTitle
                : `${toBengaliDigits(inningsNo)} ${bn.scorer.inningsModalTitle}`}
          </h3>
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="min-h-[48px] min-w-[48px] p-0 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <X className="size-5" />
          </Button>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs font-bold text-rose-900 dark:text-rose-200 flex items-center gap-2">
            <AlertTriangle className="size-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "MATCH_START" && (
            <div className="space-y-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-3">
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                  {bn.scorer.tossWinnerLabel}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: teamAId, name: teamAName },
                    { id: teamBId, name: teamBName },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTossWonByTeamId(t.id);
                        setStrikerId("");
                        setNonStrikerId("");
                        setBowlerId("");
                      }}
                      className={`min-h-[48px] rounded-xl border px-3 py-2 text-xs font-extrabold transition-colors ${
                        tossWonByTeamId === t.id
                          ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                      }`}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                  {bn.scorer.tossDecisionLabel}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { key: "BAT", label: bn.scorer.decisionBat },
                      { key: "BOWL", label: bn.scorer.decisionBowl },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => {
                        setTossDecision(d.key);
                        setStrikerId("");
                        setNonStrikerId("");
                        setBowlerId("");
                      }}
                      className={`min-h-[48px] rounded-xl border px-3 py-2 text-xs font-extrabold transition-colors ${
                        tossDecision === d.key
                          ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {mode !== "SUPER_OVER" && (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                  {bn.scorer.allottedOversLabel}
                </label>
                <InfoHint
                  content="বৃষ্টি বিঘ্নিত বা সংক্ষিপ্ত ম্যাচের ক্ষেত্রে ইনিংসের সর্বোচ্চ ওভার পরিবর্তন করা যাবে।"
                  label="সংক্ষিপ্ত ম্যাচ সংক্রান্ত তথ্য"
                />
              </div>
              <Input
                type="number"
                min={1}
                max={rules.oversPerInnings}
                value={allottedOvers}
                onChange={(e) => setAllottedOvers(e.target.value)}
                className="min-h-[48px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-bold rounded-xl"
              />
            </div>
          )}

          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-3 space-y-3">
            <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
              {bn.scorer.battingLabel}: {battingTeamName}
            </div>

            {battingPlayers.length < 2 && (
              <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                {bn.scorer.noPlayersInTeamHint}
              </p>
            )}

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                {bn.scorer.openingStrikerLabel}
              </label>
              <select
                value={strikerId}
                onChange={(e) => setStrikerId(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="">{bn.scorer.choosePlayerPlaceholder}</option>
                {battingPlayers.map((p) => (
                  <option key={p.playerId} value={p.playerId}>
                    {p.playerName || p.playerId}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                {bn.scorer.openingNonStrikerLabel}
              </label>
              <select
                value={nonStrikerId}
                onChange={(e) => setNonStrikerId(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="">{bn.scorer.choosePlayerPlaceholder}</option>
                {battingPlayers
                  .filter((p) => p.playerId !== strikerId)
                  .map((p) => (
                    <option key={p.playerId} value={p.playerId}>
                      {p.playerName || p.playerId}
                    </option>
                  ))}
              </select>
            </div>

            <InlineQuickAddBox
              tournamentId={tournamentId}
              teamId={battingTeamId}
              teamName={battingTeamName}
              isOnline={isOnline}
              onPlayerAdded={onPlayerAdded}
            />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-3 space-y-3">
            <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
              {bn.scorer.bowlingLabel}: {bowlingTeamName}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                {bn.scorer.openingBowlerLabel}
              </label>
              <select
                value={bowlerId}
                onChange={(e) => setBowlerId(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="">{bn.scorer.choosePlayerPlaceholder}</option>
                {bowlingPlayers.map((p) => (
                  <option key={p.playerId} value={p.playerId}>
                    {p.playerName || p.playerId}
                  </option>
                ))}
              </select>
            </div>

            <InlineQuickAddBox
              tournamentId={tournamentId}
              teamId={bowlingTeamId}
              teamName={bowlingTeamName}
              isOnline={isOnline}
              onPlayerAdded={onPlayerAdded}
            />
          </div>

          <Button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold rounded-xl shadow-xs"
          >
            {submitting ? bn.common.loading : bn.scorer.startPlayBtn}
          </Button>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 2. Wicket Modal (+ optional BATTER_IN chaining)
// ============================================================================

const WICKET_LABELS: Record<WicketType, string> = {
  BOWLED: bn.scorer.wicketBowled,
  CAUGHT: bn.scorer.wicketCaught,
  RUN_OUT: bn.scorer.wicketRunOut,
  STUMPED: bn.scorer.wicketStumped,
  LBW: bn.scorer.wicketLbw,
  HIT_WICKET: bn.scorer.wicketHitWicket,
  OTHER: bn.scorer.wicketOther,
};

function getAllowedWicketTypes(extraType: ExtraType): WicketType[] {
  if (extraType === "WIDE") {
    return ["STUMPED", "RUN_OUT", "HIT_WICKET", "OTHER"];
  }
  if (extraType === "NO_BALL" || extraType === "BYE" || extraType === "LEG_BYE") {
    return ["RUN_OUT", "OTHER"];
  }
  return ["BOWLED", "CAUGHT", "RUN_OUT", "STUMPED", "LBW", "HIT_WICKET", "OTHER"];
}

export const STRIKER_ONLY_WICKETS: readonly WicketType[] = [
  "BOWLED",
  "LBW",
  "CAUGHT",
  "STUMPED",
  "HIT_WICKET",
];

export function isStrikerOnlyWicket(wt: WicketType): boolean {
  return (
    wt === "BOWLED" ||
    wt === "LBW" ||
    wt === "CAUGHT" ||
    wt === "STUMPED" ||
    wt === "HIT_WICKET"
  );
}

export interface WicketModalProps {
  innings: InningsState;
  rules: TournamentRules;
  lineup: LineupPlayer[];
  onConfirm: (payload: {
    extraType: ExtraType;
    wicketType: WicketType;
    outPlayerId: string;
    fielderId: string | null;
    runsRan: number;
    crossedOnWicket: boolean;
    nextBatterId: string | null;
  }) => Promise<void>;
  onClose: () => void;
}

export function WicketModal({
  innings,
  rules,
  lineup,
  onConfirm,
  onClose,
}: WicketModalProps) {
  const currentStrikerId = innings.currentStrikerId || "";
  const [extraType, setExtraType] = useState<ExtraType>("NONE");
  const allowedWickets = useMemo(() => getAllowedWicketTypes(extraType), [extraType]);
  const [wicketType, setWicketType] = useState<WicketType>("CAUGHT");
  const [dismissedBatterId, setDismissedBatterId] = useState<string>(currentStrikerId);
  const [fielderId, setFielderId] = useState<string>("");
  const [runsRan, setRunsRan] = useState<number>(0);
  const [crossedOnWicket, setCrossedOnWicket] = useState<boolean>(false);
  const [nextBatterId, setNextBatterId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const canPickOutPlayer =
    !isStrikerOnlyWicket(wicketType) &&
    (wicketType === "RUN_OUT" || wicketType === "OTHER") &&
    Boolean(innings.currentNonStrikerId);

  // Automatically lock/reset to currentStrikerId for striker-only wickets or if batter changed
  const effectiveDismissedBatterId =
    isStrikerOnlyWicket(wicketType) || !canPickOutPlayer
      ? currentStrikerId
      : dismissedBatterId === currentStrikerId ||
          dismissedBatterId === innings.currentNonStrikerId
        ? dismissedBatterId
        : currentStrikerId;

  const handleExtraChange = (nextExtra: ExtraType) => {
    setExtraType(nextExtra);
    const allowed = getAllowedWicketTypes(nextExtra);
    let nextWt = wicketType;
    if (!allowed.includes(wicketType)) {
      nextWt = allowed[0];
      setWicketType(nextWt);
    }
    if (isStrikerOnlyWicket(nextWt)) {
      setDismissedBatterId(currentStrikerId);
    }
    if (nextExtra !== "NONE") {
      // Only RUN_OUT allows runsRan on extras safely without violating runsOffBat
      if (allowed[0] !== "RUN_OUT") setRunsRan(0);
    }
  };

  const handleWicketTypeChange = (nextWicket: WicketType) => {
    setWicketType(nextWicket);
    if (isStrikerOnlyWicket(nextWicket)) {
      setDismissedBatterId(currentStrikerId);
    }
  };

  const strikerBatter = innings.battingCard.find(
    (b) => b.playerId === innings.currentStrikerId
  );
  const nonStrikerBatter = innings.battingCard.find(
    (b) => b.playerId === innings.currentNonStrikerId
  );

  const bowlingPlayers = useMemo(
    () => lineup.filter((p) => p.teamId === innings.bowlingTeamId),
    [lineup, innings.bowlingTeamId]
  );

  const availableNextBatters = useMemo(() => {
    const outOrAtCreaseIds = new Set<string>();
    for (const b of innings.battingCard) {
      if (b.isOut || b.isAtCrease) {
        outOrAtCreaseIds.add(b.playerId);
      }
    }
    return lineup.filter(
      (p) => p.teamId === innings.battingTeamId && !outOrAtCreaseIds.has(p.playerId)
    );
  }, [lineup, innings]);

  // Determine whether next batter is needed after this wicket
  const dismissedCountAfter =
    innings.battingCard.filter((b) => b.isOut).length + 1;
  const retiredHurtWaiting = innings.battingCard.filter(
    (b) => b.isRetiredHurt && !b.isOut
  ).length;
  const willBeAllOut = innings.wickets + 1 >= innings.maxWickets;
  const willEnterLms =
    !innings.isSuperOver &&
    rules.lastManStands &&
    dismissedCountAfter === rules.playersPerTeam - 1 &&
    retiredHurtWaiting === 0;
  const needsNextBatterPicker =
    !willBeAllOut && !willEnterLms && !innings.isLastManStanding;

  const needsFielder =
    wicketType === "CAUGHT" || wicketType === "RUN_OUT" || wicketType === "STUMPED";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onConfirm({
        extraType,
        wicketType,
        outPlayerId: effectiveDismissedBatterId,
        fielderId: needsFielder && fielderId ? fielderId : null,
        runsRan,
        crossedOnWicket: wicketType === "RUN_OUT" ? crossedOnWicket : false,
        nextBatterId: needsNextBatterPicker && nextBatterId ? nextBatterId : null,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-full max-w-lg rounded-t-2xl sm:rounded-2xl border-t sm:border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            {bn.scorer.wicketModalTitle}
          </h3>
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="min-h-[48px] min-w-[48px] p-0 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <X className="size-5" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Delivery Type */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
              {bn.scorer.deliveryTypeLabel}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: "NONE", label: bn.scorer.deliveryNormal },
                  { key: "WIDE", label: bn.scorer.deliveryWide },
                  { key: "NO_BALL", label: bn.scorer.deliveryNoBall },
                  { key: "BYE", label: bn.scorer.deliveryBye },
                  { key: "LEG_BYE", label: bn.scorer.deliveryLegBye },
                ] as const
              ).map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => handleExtraChange(d.key)}
                  className={`min-h-[48px] rounded-xl border px-2 text-xs font-bold transition-colors ${
                    extraType === d.key
                      ? "border-amber-600 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Wicket Type */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
              {bn.scorer.wicketTypeLabel}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {allowedWickets.map((wt) => (
                <button
                  key={wt}
                  type="button"
                  onClick={() => handleWicketTypeChange(wt)}
                  className={`min-h-[48px] rounded-xl border px-2 text-xs font-extrabold transition-colors ${
                    wicketType === wt
                      ? "border-rose-600 bg-rose-600 text-white shadow-xs"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-slate-300"
                  }`}
                >
                  {WICKET_LABELS[wt]}
                </button>
              ))}
            </div>
          </div>

          {/* Out Player (for Run Out / Other) */}
          {canPickOutPlayer && (
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                {bn.scorer.outBatterLabel}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[strikerBatter, nonStrikerBatter]
                  .filter(Boolean)
                  .map((b) => (
                    <button
                      key={b!.playerId}
                      type="button"
                      onClick={() => setDismissedBatterId(b!.playerId)}
                      className={`min-h-[48px] rounded-xl border px-3 text-xs font-extrabold transition-colors ${
                        effectiveDismissedBatterId === b!.playerId
                          ? "border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                      }`}
                    >
                      {b!.playerName}
                      {b!.isOnStrike ? " *" : ""}
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* Fielder */}
          {needsFielder && (
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                {bn.scorer.fielderLabel}
              </label>
              <select
                value={fielderId}
                onChange={(e) => setFielderId(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="">{bn.scorer.choosePlayerPlaceholder}</option>
                {bowlingPlayers.map((p) => (
                  <option key={p.playerId} value={p.playerId}>
                    {p.playerName || p.playerId}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* runsRan (on Run Out) */}
          {wicketType === "RUN_OUT" && (
            <div className="space-y-2">
              <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                {bn.scorer.runsRanLabel}
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[0, 1, 2, 3].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRunsRan(r)}
                    className={`min-h-[48px] rounded-xl border text-sm font-extrabold transition-colors ${
                      runsRan === r
                        ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200"
                        : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                    }`}
                  >
                    {toBengaliDigits(r)}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between min-h-[48px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
                <label className="flex items-center gap-2.5 cursor-pointer flex-1 py-2">
                  <input
                    type="checkbox"
                    checked={crossedOnWicket}
                    onChange={(e) => setCrossedOnWicket(e.target.checked)}
                    className="size-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {bn.scorer.crossedOnWicketLabel}
                  </span>
                </label>
                <InfoHint
                  content="রান আউটের বল ডেলিভারির সময় বা থ্রো করার পূর্বে ব্যাটাররা ক্রিজে পরস্পরকে অতিক্রম (cross) করলে এটি নির্বাচন করুন।"
                  label="প্রান্ত বদল সংক্রান্ত তথ্য"
                />
              </div>
            </div>
          )}

          {/* Next Batter (BATTER_IN) */}
          {needsNextBatterPicker && (
            <div className="space-y-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-3">
              <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                {bn.scorer.nextBatterOptionalLabel}
              </label>
              <select
                value={nextBatterId}
                onChange={(e) => setNextBatterId(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="">{bn.scorer.skipNextBatter}</option>
                {availableNextBatters.map((p) => {
                  const isHurt = innings.battingCard.some(
                    (b) => b.playerId === p.playerId && b.isRetiredHurt
                  );
                  return (
                    <option key={p.playerId} value={p.playerId}>
                      {p.playerName || p.playerId}
                      {isHurt ? ` (${bn.scorer.retiredHurtReturnTag})` : ""}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <Button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold rounded-xl shadow-xs"
          >
            {submitting ? bn.common.loading : bn.scorer.confirmWicketBtn}
          </Button>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 3. Bowler Change Modal (BOWLER_CHANGE)
// ============================================================================

export function BowlerChangeModal({
  innings,
  rules,
  lineup,
  onSelectBowler,
  onClose,
}: {
  innings: InningsState;
  rules: TournamentRules;
  lineup: LineupPlayer[];
  onSelectBowler: (bowlerId: string) => Promise<void>;
  onClose: () => void;
}) {
  const maxBallsPerBowler =
    (innings.isSuperOver ? 1 : rules.maxOversPerBowler) * rules.ballsPerOver;
  const bowlingPlayers = useMemo(
    () => lineup.filter((p) => p.teamId === innings.bowlingTeamId),
    [lineup, innings.bowlingTeamId]
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-full max-w-lg rounded-t-2xl sm:rounded-2xl border-t sm:border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 max-h-[85vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            {bn.scorer.bowlerModalTitle}
          </h3>
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="min-h-[48px] min-w-[48px] p-0 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <X className="size-5" />
          </Button>
        </div>

        <div className="space-y-2">
          {bowlingPlayers.map((p) => {
            const stats = innings.bowlingCard.find(
              (bw) => bw.playerId === p.playerId
            );
            const ballsBowled = stats?.ballsBowled ?? 0;
            const quotaReached = ballsBowled >= maxBallsPerBowler;
            const consecutiveBlocked =
              innings.currentBallInOver === 0 &&
              innings.legalBalls > 0 &&
              innings.lastOverBowlerId === p.playerId &&
              innings.allottedBalls > rules.ballsPerOver;
            const disabled = quotaReached || consecutiveBlocked;

            return (
              <button
                key={p.playerId}
                type="button"
                disabled={disabled}
                onClick={() => onSelectBowler(p.playerId)}
                className={`w-full min-h-[52px] rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ${
                  disabled
                    ? "border-slate-100 dark:border-slate-800/40 bg-slate-100 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500 cursor-not-allowed"
                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 text-slate-900 dark:text-slate-100"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-extrabold truncate">
                    {p.playerName || p.playerId}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {toBengaliDigits(stats?.oversFormatted ?? "0.0")}{" "}
                    {bn.scorer.oversProgressSuffix} •{" "}
                    {toBengaliDigits(stats?.runsConceded ?? 0)}{" "}
                    {bn.scorer.runsWord} • {toBengaliDigits(stats?.wickets ?? 0)}{" "}
                    {bn.quickResult.wicketsTaken}
                  </div>
                </div>

                {quotaReached ? (
                  <Badge className="bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[10px] border-amber-200 dark:border-amber-800">
                    {bn.scorer.bowlerQuotaExceededTag}
                  </Badge>
                ) : consecutiveBlocked ? (
                  <Badge className="bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 text-[10px] border-rose-200 dark:border-rose-800">
                    {bn.scorer.consecutiveOverBlockedTag}
                  </Badge>
                ) : (
                  <Check className="size-4 text-emerald-600 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. Batter In Modal (BATTER_IN)
// ============================================================================

export function BatterInModal({
  innings,
  lineup,
  onSelectBatter,
  onClose,
}: {
  innings: InningsState;
  lineup: LineupPlayer[];
  onSelectBatter: (batterId: string) => Promise<void>;
  onClose: () => void;
}) {
  const available = useMemo(() => {
    const blockedIds = new Set<string>();
    for (const b of innings.battingCard) {
      if (b.isOut || b.isAtCrease) blockedIds.add(b.playerId);
    }
    return lineup.filter(
      (p) => p.teamId === innings.battingTeamId && !blockedIds.has(p.playerId)
    );
  }, [lineup, innings]);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-full max-w-lg rounded-t-2xl sm:rounded-2xl border-t sm:border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 max-h-[85vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            {bn.scorer.batterInModalTitle}
          </h3>
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="min-h-[48px] min-w-[48px] p-0 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <X className="size-5" />
          </Button>
        </div>

        <div className="space-y-2">
          {available.map((p) => {
            const existing = innings.battingCard.find(
              (b) => b.playerId === p.playerId
            );
            return (
              <button
                key={p.playerId}
                type="button"
                onClick={() => onSelectBatter(p.playerId)}
                className="w-full min-h-[52px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors"
              >
                <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  {p.playerName || p.playerId}
                </span>
                {existing?.isRetiredHurt && (
                  <Badge className="bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[10px] border-amber-200 dark:border-amber-800">
                    {bn.scorer.retiredHurtReturnTag}
                  </Badge>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 5. Retired Modal (RETIRED)
// ============================================================================

export function RetiredModal({
  innings,
  lineup,
  onConfirm,
  onClose,
}: {
  innings: InningsState;
  lineup: LineupPlayer[];
  onConfirm: (payload: {
    outgoingPlayerId: string;
    retiredReason: RetiredReason;
    incomingPlayerId: string | null;
  }) => Promise<void>;
  onClose: () => void;
}) {
  const creaseOrHurt = useMemo(() => {
    return innings.battingCard.filter(
      (b) => b.isAtCrease || (b.isRetiredHurt && !b.isOut)
    );
  }, [innings.battingCard]);

  const [outgoingPlayerId, setOutgoingPlayerId] = useState<string>(
    innings.currentStrikerId || creaseOrHurt[0]?.playerId || ""
  );
  const [retiredReason, setRetiredReason] = useState<RetiredReason>("HURT");
  const [incomingPlayerId, setIncomingPlayerId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const availableIncoming = useMemo(() => {
    const blocked = new Set<string>();
    for (const b of innings.battingCard) {
      if (b.isOut || b.isAtCrease) blocked.add(b.playerId);
    }
    return lineup.filter(
      (p) => p.teamId === innings.battingTeamId && !blocked.has(p.playerId)
    );
  }, [lineup, innings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outgoingPlayerId) return;
    setSubmitting(true);
    try {
      await onConfirm({
        outgoingPlayerId,
        retiredReason,
        incomingPlayerId: incomingPlayerId || null,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-full max-w-lg rounded-t-2xl sm:rounded-2xl border-t sm:border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 max-h-[85vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            {bn.scorer.retiredModalTitle}
          </h3>
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="min-h-[48px] min-w-[48px] p-0 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <X className="size-5" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
              {bn.scorer.retiredOutgoingLabel}
            </label>
            <div className="grid grid-cols-1 gap-2">
              {creaseOrHurt.map((b) => (
                <button
                  key={b.playerId}
                  type="button"
                  onClick={() => setOutgoingPlayerId(b.playerId)}
                  className={`min-h-[48px] rounded-xl border px-3 text-left text-xs font-extrabold flex items-center justify-between transition-colors ${
                    outgoingPlayerId === b.playerId
                      ? "border-amber-600 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  }`}
                >
                  <span>
                    {b.playerName}
                    {b.isOnStrike ? " *" : ""}
                  </span>
                  {b.isRetiredHurt && (
                    <Badge className="bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[10px]">
                      {bn.scorer.retiredHurtReturnTag}
                    </Badge>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                {bn.scorer.retiredReasonLabel}
              </label>
              <InfoHint
                content="আঘাতজনিত (Hurt) কারণে রিটায়ার করলে পরবর্তীতে পুনরায় ব্যাটিংয়ে নামা সম্ভব। স্বেচ্ছায় রিটায়ার্ড হলে আউট গণ্য হবে।"
                label="রিটায়ার্ড সংক্রান্ত নিয়ম"
              />
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => setRetiredReason("HURT")}
                className={`min-h-[48px] rounded-xl border px-3 text-left text-xs font-bold transition-colors ${
                  retiredReason === "HURT"
                    ? "border-amber-600 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200"
                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                }`}
              >
                {bn.scorer.retiredHurtLabel}
              </button>
              <button
                type="button"
                onClick={() => setRetiredReason("OUT")}
                className={`min-h-[48px] rounded-xl border px-3 text-left text-xs font-bold transition-colors ${
                  retiredReason === "OUT"
                    ? "border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-200"
                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                }`}
              >
                {bn.scorer.retiredOutLabel}
              </button>
            </div>
          </div>

          {availableIncoming.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                {bn.scorer.retiredIncomingLabel}
              </label>
              <select
                value={incomingPlayerId}
                onChange={(e) => setIncomingPlayerId(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                <option value="">{bn.scorer.skipNextBatter}</option>
                {availableIncoming.map((p) => (
                  <option key={p.playerId} value={p.playerId}>
                    {p.playerName || p.playerId}
                  </option>
                ))}
              </select>
            </div>
          )}

          <Button
            type="submit"
            disabled={submitting || !outgoingPlayerId}
            className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold rounded-xl shadow-xs"
          >
            {submitting ? bn.common.loading : bn.scorer.confirmRetiredBtn}
          </Button>
        </form>
      </div>
    </div>
  );
}

// ============================================================================
// 6. Extras Sheet (WIDE / NO_BALL / BYE / LEG_BYE)
// ============================================================================

export function ExtrasModal({
  initialKind,
  rules,
  onConfirm,
  onClose,
}: {
  initialKind: "WIDE" | "NO_BALL" | "BYE_OR_LEGBYE";
  rules: TournamentRules;
  onConfirm: (payload: {
    extraType: ExtraType;
    runsOffBat: number;
    runsRan: number;
    extraRuns: number;
  }) => Promise<void>;
  onClose: () => void;
}) {
  const [byeKind, setByeKind] = useState<"BYE" | "LEG_BYE">("BYE");
  const [runsOffBat, setRunsOffBat] = useState<number>(0);
  const [runsRan, setRunsRan] = useState<number>(
    initialKind === "BYE_OR_LEGBYE" ? 1 : 0
  );
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      if (initialKind === "WIDE") {
        await onConfirm({
          extraType: "WIDE",
          runsOffBat: 0,
          runsRan,
          extraRuns: rules.wideRuns + runsRan,
        });
      } else if (initialKind === "NO_BALL") {
        await onConfirm({
          extraType: "NO_BALL",
          runsOffBat,
          runsRan,
          extraRuns: rules.noBallRuns,
        });
      } else {
        await onConfirm({
          extraType: byeKind,
          runsOffBat: 0,
          runsRan,
          extraRuns: runsRan,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-full max-w-lg rounded-t-2xl sm:rounded-2xl border-t sm:border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              {initialKind === "WIDE"
                ? bn.scorer.wideModalTitle
                : initialKind === "NO_BALL"
                  ? bn.scorer.noBallModalTitle
                  : bn.scorer.byeLegByeModalTitle}
            </h3>
            <InfoHint
              content="ওয়াইড বা নো-বল হলে অতিরিক্ত রানের সাথে দৌড়ে নেওয়া রান যোগ করা যায়।"
              label="অতিরিক্ত রান নিয়ম"
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            className="min-h-[48px] min-w-[48px] p-0 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <X className="size-5" />
          </Button>
        </div>

        {initialKind === "BYE_OR_LEGBYE" && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setByeKind("BYE")}
              className={`min-h-[48px] rounded-xl border text-xs font-extrabold transition-colors ${
                byeKind === "BYE"
                  ? "border-amber-600 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
              }`}
            >
              {bn.scorer.extraTypeToggleBye}
            </button>
            <button
              type="button"
              onClick={() => setByeKind("LEG_BYE")}
              className={`min-h-[48px] rounded-xl border text-xs font-extrabold transition-colors ${
                byeKind === "LEG_BYE"
                  ? "border-amber-600 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
              }`}
            >
              {bn.scorer.extraTypeToggleLegBye}
            </button>
          </div>
        )}

        {initialKind === "NO_BALL" && (
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
              {bn.scorer.runsOffBatLabel}
            </label>
            <div className="grid grid-cols-6 gap-2">
              {[0, 1, 2, 3, 4, 6].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRunsOffBat(r);
                    setRunsRan(r <= 3 ? r : 0);
                  }}
                  className={`min-h-[48px] rounded-xl border text-sm font-extrabold transition-colors ${
                    runsOffBat === r
                      ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  }`}
                >
                  {toBengaliDigits(r)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
            {bn.scorer.extraRunsRanLabel}
          </label>
          <div className="grid grid-cols-5 gap-2">
            {(initialKind === "BYE_OR_LEGBYE" ? [1, 2, 3, 4] : [0, 1, 2, 3, 4]).map(
              (r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRunsRan(r)}
                  className={`min-h-[48px] rounded-xl border text-sm font-extrabold transition-colors ${
                    runsRan === r
                      ? "border-amber-600 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200"
                      : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  }`}
                >
                  {toBengaliDigits(r)}
                </button>
              )
            )}
          </div>
        </div>

        <Button
          type="button"
          disabled={submitting}
          onClick={handleConfirm}
          className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold rounded-xl shadow-xs"
        >
          {submitting ? bn.common.loading : bn.scorer.confirmExtraBtn}
        </Button>
      </div>
    </div>
  );
}

// ============================================================================
// 7. Takeover Confirm Modal (scorerEpoch++)
// ============================================================================

export function TakeoverConfirmModal({
  submitting,
  errorMsg,
  onConfirm,
  onClose,
}: {
  submitting: boolean;
  errorMsg: string | null;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="size-11 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-200 dark:border-amber-800">
            <ShieldAlert className="size-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              {bn.scorer.takeoverConfirmTitle}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {bn.scorer.takeoverConfirmDesc}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-bold text-rose-800 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={onClose}
            className="min-h-[48px] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold rounded-xl"
          >
            {bn.common.cancel}
          </Button>
          <Button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl shadow-xs"
          >
            {submitting ? bn.common.loading : bn.scorer.takeoverConfirmBtn}
          </Button>
        </div>
      </div>
    </div>
  );
}

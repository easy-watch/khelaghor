"use client";

import React, { useState } from "react";
import { ShareCardModal, CardType } from "./share-card-modal";
import { FixtureCardData, ResultCardData } from "@/lib/cards/canvas-card";
import { useDict } from "@/components/i18n/locale-provider";
import { Sparkles, Image as ImageIcon } from "lucide-react";

export interface MatchCardButtonProps {
  tournament: {
    id: string;
    slug: string;
    name: string;
    venue?: string | null;
  };
  match: {
    id: string;
    matchNo: number;
    roundName: string;
    groundName?: string | null;
    formattedDateTime?: string | null;
    status: string;
    teamA?: { name: string } | null;
    teamB?: { name: string } | null;
    winnerTeam?: { name: string } | null;
    resultText?: string | null;
    momPlayer?: {
      name: string;
      khelaghorId?: string | null;
      photoUrl?: string | null;
    } | null;
  };
  teamAScore?: string | null;
  teamBScore?: string | null;
  momStatsSummary?: string | null;
  isStaff?: boolean;
  variant?: "default" | "outline" | "compact";
  className?: string;
}

export function MatchCardButton({
  tournament,
  match,
  teamAScore,
  teamBScore,
  momStatsSummary,
  isStaff = false,
  variant = "default",
  className = "",
}: MatchCardButtonProps) {
  const dict = useDict();
  const [isOpen, setIsOpen] = useState(false);

  const isCompleted = match.status === "COMPLETED";
  const defaultType: CardType = isCompleted ? "RESULT" : "FIXTURE";

  const fixtureData: FixtureCardData = {
    tournamentName: tournament.name,
    roundName: match.roundName,
    matchNo: match.matchNo,
    matchTime: match.formattedDateTime || dict.cards.scheduledTimeFallback,
    groundName: match.groundName || tournament.venue || dict.cards.groundFallback,
    teamAName: match.teamA?.name || dict.cards.team1Fallback,
    teamBName: match.teamB?.name || dict.cards.team2Fallback,
  };

  const resultData: ResultCardData | undefined = isCompleted
    ? {
        tournamentName: tournament.name,
        roundName: match.roundName,
        matchNo: match.matchNo,
        matchTime: match.formattedDateTime || dict.cards.matchCompletedFallback,
        groundName: match.groundName || tournament.venue || dict.cards.groundFallback,
        teamAName: match.teamA?.name || dict.cards.team1Fallback,
        teamAScore: teamAScore || "—",
        teamBName: match.teamB?.name || dict.cards.team2Fallback,
        teamBScore: teamBScore || "—",
        resultText: match.resultText || dict.cards.matchCompletedFallback,
        winnerTeamName: match.winnerTeam?.name,
        momPlayer: match.momPlayer
          ? {
              name: match.momPlayer.name,
              khelaghorId: match.momPlayer.khelaghorId,
              photoUrl: match.momPlayer.photoUrl,
              statsSummary: momStatsSummary || dict.cards.momDefaultSummary,
            }
          : null,
      }
    : undefined;

  return (
    <>
      {variant === "compact" ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className={`inline-flex items-center justify-center gap-1.5 text-xs font-bold px-3 py-2 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 shadow-2xs transition-colors ${className}`}
          title={dict.cards.openCard}
        >
          <ImageIcon className="size-4 text-emerald-600 dark:text-emerald-400" />
          <span>{dict.cards.openCard}</span>
        </button>
      ) : variant === "outline" ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 min-h-[44px] rounded-xl border border-emerald-600/30 hover:border-emerald-600/50 bg-white dark:bg-slate-900 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 font-bold text-xs sm:text-sm shadow-2xs transition-colors ${className}`}
        >
          <Sparkles className="size-4 text-emerald-600 dark:text-emerald-400" />
          <span>{isCompleted ? dict.cards.resultCardBtn : dict.cards.fixtureCardBtn}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-xs transition-colors active:scale-[0.99] ${className}`}
        >
          <Sparkles className="size-4" />
          <span>{isCompleted ? dict.cards.resultCardBtn : dict.cards.fixtureCardBtn}</span>
        </button>
      )}

      {isOpen && (
        <ShareCardModal
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          defaultType={defaultType}
          tournamentId={tournament.id}
          tournamentSlug={tournament.slug}
          matchId={match.id}
          isStaff={isStaff}
          fixtureData={fixtureData}
          resultData={resultData}
        />
      )}
    </>
  );
}

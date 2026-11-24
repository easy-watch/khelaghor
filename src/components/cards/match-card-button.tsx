"use client";

import React, { useState } from "react";
import { ShareCardModal, CardType } from "./share-card-modal";
import { FixtureCardData, ResultCardData } from "@/lib/cards/canvas-card";
import { bn } from "@/lib/i18n/bn";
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
      isMinor?: boolean;
      hidePhotoPublicly?: boolean;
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
  const [isOpen, setIsOpen] = useState(false);

  const isCompleted = match.status === "COMPLETED";
  const defaultType: CardType = isCompleted ? "RESULT" : "FIXTURE";

  const fixtureData: FixtureCardData = {
    tournamentName: tournament.name,
    roundName: match.roundName,
    matchNo: match.matchNo,
    matchTime: match.formattedDateTime || "নির্ধারিত সময়",
    groundName: match.groundName || tournament.venue || "খেলার মাঠ",
    teamAName: match.teamA?.name || "দল ১",
    teamBName: match.teamB?.name || "দল ২",
  };

  const resultData: ResultCardData | undefined = isCompleted
    ? {
        tournamentName: tournament.name,
        roundName: match.roundName,
        matchNo: match.matchNo,
        matchTime: match.formattedDateTime || "ম্যাচ সমাপ্ত",
        groundName: match.groundName || tournament.venue || "খেলার মাঠ",
        teamAName: match.teamA?.name || "দল ১",
        teamAScore: teamAScore || "—",
        teamBName: match.teamB?.name || "দল ২",
        teamBScore: teamBScore || "—",
        resultText: match.resultText || "ম্যাচ সমাপ্ত",
        winnerTeamName: match.winnerTeam?.name,
        momPlayer: match.momPlayer
          ? {
              name: match.momPlayer.name,
              khelaghorId: match.momPlayer.khelaghorId,
              photoUrl: match.momPlayer.photoUrl,
              isMinor: match.momPlayer.isMinor,
              hidePhotoPublicly: match.momPlayer.hidePhotoPublicly,
              statsSummary: momStatsSummary || "ম্যাচজয়ী অলরাউন্ড পারফরম্যান্স",
            }
          : null,
      }
    : undefined;

  return (
    <>
      {variant === "compact" ? (
        <button
          onClick={() => setIsOpen(true)}
          className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-colors ${className}`}
          title={bn.cards.openCard}
        >
          <ImageIcon className="size-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>{bn.cards.openCard}</span>
        </button>
      ) : variant === "outline" ? (
        <button
          onClick={() => setIsOpen(true)}
          className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-600/40 hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold text-xs transition-colors ${className}`}
        >
          <Sparkles className="size-4 text-emerald-600 dark:text-emerald-400" />
          <span>{isCompleted ? bn.cards.resultCardBtn : bn.cards.fixtureCardBtn}</span>
        </button>
      ) : (
        <button
          onClick={() => setIsOpen(true)}
          className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold text-xs sm:text-sm shadow-xs transition-colors ${className}`}
        >
          <Sparkles className="size-4 text-amber-300" />
          <span>{isCompleted ? bn.cards.resultCardBtn : bn.cards.fixtureCardBtn}</span>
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

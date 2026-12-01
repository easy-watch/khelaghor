"use client";

import React, { useState } from "react";
import { ShareCardModal } from "./share-card-modal";
import { ChampionCardData } from "@/lib/cards/canvas-card";
import { useDict } from "@/components/i18n/locale-provider";
import { Trophy, Sparkles } from "lucide-react";

export interface ChampionCardButtonProps {
  tournament: {
    id: string;
    slug: string;
    name: string;
    venue?: string | null;
    district?: string | null;
  };
  championTeamName: string;
  runnerUpTeamName?: string | null;
  finalMatchResult?: string | null;
  totalTeams?: number;
  momOrMvpPlayer?: {
    name: string;
    awardTitle?: string;
    photoUrl?: string | null;
    statsSummary?: string;
  } | null;
  isStaff?: boolean;
  variant?: "banner" | "button" | "compact";
  className?: string;
}

export function ChampionCardButton({
  tournament,
  championTeamName,
  runnerUpTeamName,
  finalMatchResult,
  totalTeams = 24,
  momOrMvpPlayer,
  isStaff = false,
  variant = "banner",
  className = "",
}: ChampionCardButtonProps) {
  const dict = useDict();
  const [isOpen, setIsOpen] = useState(false);

  const championData: ChampionCardData = {
    tournamentName: tournament.name,
    championTeamName,
    runnerUpTeamName,
    venue: tournament.venue,
    district: tournament.district,
    totalTeams,
    finalMatchResult,
    momOrMvpPlayer,
  };

  return (
    <>
      {variant === "banner" ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => setIsOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setIsOpen(true);
            }
          }}
          className={`cursor-pointer group relative overflow-hidden rounded-2xl bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-500 p-4 sm:p-5 text-white shadow-md hover:shadow-lg transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${className}`}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 sm:gap-4">
              <div className="size-12 sm:size-14 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center text-amber-100 shadow-inner shrink-0">
                <Trophy className="size-7 sm:size-8" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/20 text-yellow-100">
                    {dict.cards.championCardTitle}
                  </span>
                </div>
                <h3 className="text-lg sm:text-2xl font-black tracking-tight text-white drop-shadow-xs">
                  {championTeamName}
                </h3>
                {runnerUpTeamName && (
                  <p className="text-xs text-amber-100 font-semibold">
                    {dict.cards.runnerUpLabel}: {runnerUpTeamName}
                  </p>
                )}
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-xs font-bold text-xs transition-colors">
              <Sparkles className="size-4" />
              <span className="hidden sm:inline">{dict.cards.championCardBtn}</span>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs sm:text-sm shadow-xs transition-colors active:scale-[0.99] ${className}`}
        >
          <Trophy className="size-4" />
          <span>{dict.cards.championCardBtn}</span>
        </button>
      )}

      {isOpen && (
        <ShareCardModal
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          defaultType="CHAMPION"
          tournamentId={tournament.id}
          tournamentSlug={tournament.slug}
          isStaff={isStaff}
          championData={championData}
        />
      )}
    </>
  );
}

"use client";

import React from "react";
import Link from "next/link";
import { Calendar, MapPin, Users } from "lucide-react";
import { TournamentFormat } from "@prisma/client";
import type { Dictionary } from "@/lib/i18n/bn";
import { formatDigits, formatLocalizedDate } from "@/lib/i18n/config";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import type { PublicOngoingTournamentItem } from "@/lib/public/public-hub-service";

function getFormatBadgeLabel(format: TournamentFormat, dict: Dictionary): string {
  switch (format) {
    case TournamentFormat.GROUP_KNOCKOUT:
      return dict.tournamentsDirectory.formatGroupKnockoutBadge;
    case TournamentFormat.SINGLE_LEAGUE:
      return dict.tournamentsDirectory.formatSingleLeagueBadge;
    case TournamentFormat.KNOCKOUT:
    default:
      return dict.tournamentsDirectory.formatKnockoutBadge;
  }
}

function formatLocationLabel(
  upazila: string | null,
  district: string | null
): string | null {
  const cleanUpazila = upazila?.trim() || "";
  const cleanDistrict = district?.trim() || "";

  if (cleanUpazila && cleanDistrict) {
    if (cleanUpazila.toLowerCase() === cleanDistrict.toLowerCase()) {
      return cleanDistrict;
    }
    return `${cleanUpazila}, ${cleanDistrict}`;
  }

  return cleanDistrict || cleanUpazila || null;
}

export function TournamentDirectoryCard({
  tournament,
}: {
  tournament: PublicOngoingTournamentItem;
}) {
  const locale = useLocale();
  const dict = useDict();

  const locationLabel = formatLocationLabel(
    tournament.upazila,
    tournament.district
  );
  const formattedStartDate = tournament.startDate
    ? formatLocalizedDate(tournament.startDate, locale)
    : null;

  return (
    <Link
      href={`/t/${tournament.slug}`}
      className="group flex flex-col justify-between min-h-[44px] bg-white border border-slate-200 rounded-2xl p-5 shadow-xs hover:border-emerald-300 transition min-w-0"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
            {getFormatBadgeLabel(tournament.format, dict)}
          </span>

          {tournament.liveMatchCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              <span
                aria-hidden="true"
                className="size-2 rounded-full bg-emerald-500 animate-pulse"
              />
              {dict.tournamentsDirectory.liveNow}
            </span>
          )}
        </div>

        <h3 className="text-base font-bold text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug break-words">
          {tournament.name}
        </h3>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
        {locationLabel && (
          <span className="inline-flex items-center gap-1 min-w-0">
            <MapPin className="size-3.5 text-slate-400 shrink-0" />
            <span className="truncate">{locationLabel}</span>
          </span>
        )}

        {formattedStartDate && (
          <span className="inline-flex items-center gap-1">
            <Calendar className="size-3.5 text-slate-400 shrink-0" />
            <span>{formattedStartDate}</span>
          </span>
        )}

        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
          <Users className="size-3.5 text-emerald-600 shrink-0" />
          <span>
            {formatDigits(tournament.teamCount, locale)}{" "}
            {dict.tournamentsDirectory.teamsUnit}
          </span>
        </span>
      </div>
    </Link>
  );
}

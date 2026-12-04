"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import type { Dictionary } from "@/lib/i18n/bn";
import { formatDigits } from "@/lib/i18n/config";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import {
  PublicTournamentHubData,
  PublicMatchItem,
  PublicTeamWithSquad,
} from "@/lib/public/public-hub-service";
import { LeaderboardView } from "@/components/leaderboard/leaderboard-view";
import { ShareButton } from "./share-button";
import { HeaderCricketBackdrop } from "@/components/public/header-cricket-backdrop";
import { ChampionCardButton } from "@/components/cards/champion-card-button";
import {
  Trophy,
  Calendar,
  MapPin,
  Clock,
  ChevronRight,
  Sparkles,
  Users,
  BarChart3,
  Flame,
  Table2,
  X,
} from "lucide-react";
import { PointsTableView } from "@/components/points-table/points-table-view";

function getLocalizedRole(role: string, dict: Dictionary): string {
  switch (role) {
    case "BATTER":
      return dict.squad.roleBatter;
    case "BOWLER":
      return dict.squad.roleBowler;
    case "WICKET_KEEPER":
      return dict.squad.roleWicketKeeper;
    case "ALL_ROUNDER":
    default:
      return dict.squad.roleAllRounder;
  }
}

interface PublicHubViewProps {
  data: PublicTournamentHubData;
}

export function PublicHubView({ data }: PublicHubViewProps) {
  const locale = useLocale();
  const dict = useDict();
  const { tournament, teams, rounds, todayMatches, leaderboards, pointsTable } = data;

  const hasPointsTable = Boolean(
    pointsTable &&
      pointsTable.length > 0 &&
      pointsTable.some((g) => g.standings.length > 0)
  );

  const [mainTab, setMainTab] = useState<
    "SCHEDULE" | "POINTS_TABLE" | "LEADERBOARDS" | "TEAMS"
  >(
    hasPointsTable &&
      (tournament.format === "GROUP_KNOCKOUT" ||
        tournament.format === "SINGLE_LEAGUE")
      ? "POINTS_TABLE"
      : "SCHEDULE"
  );

  // Default active round is the latest round with matches or round 1
  const [activeRoundNumber, setActiveRoundNumber] = useState<number>(
    rounds.length > 0 ? rounds[0].roundNumber : 1
  );

  const [selectedTeam, setSelectedTeam] = useState<PublicTeamWithSquad | null>(null);

  useEffect(() => {
    if (!selectedTeam) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedTeam(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedTeam]);

  const activeRound =
    rounds.find((r) => r.roundNumber === activeRoundNumber) ?? rounds[0];

  const finalMatch = rounds
    .flatMap((r) => r.matches)
    .find(
      (m) =>
        m.roundName.includes("ফাইনাল") &&
        !m.roundName.includes("সেমি") &&
        !m.roundName.includes("কোয়ার্টার") &&
        m.winnerTeam != null
    );

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* 1. Tournament Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 p-5 sm:p-7 text-white shadow-lg space-y-4">
        <HeaderCricketBackdrop />
        <div className="relative z-10 space-y-4 [&_h1]:text-white [&_p]:text-emerald-100/90">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-500/20">
              <Sparkles className="size-3" />
              <span>
                {tournament.format === "GROUP_KNOCKOUT"
                  ? dict.tournament.formatGroupKnockout
                  : tournament.format === "SINGLE_LEAGUE"
                  ? dict.tournament.formatSingleLeague
                  : dict.tournament.formatKnockout}
              </span>
            </span>

            {tournament.formattedStartDate && (
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Calendar className="size-3.5 text-muted-foreground" />
                <span>{tournament.formattedStartDate}</span>
              </span>
            )}
          </div>

          {/* Prominent Share Button (Subtle outline action) */}
          <ShareButton
            title={tournament.name}
            text={`${tournament.name} — ${dict.app.name}`}
            variant="outline"
            tournamentId={tournament.id}
            className="border-slate-200 dark:border-slate-800 text-foreground hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] px-3.5 text-xs font-semibold"
          />
        </div>

        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            {tournament.name}
          </h1>
          {(tournament.venue || tournament.district) && (
            <p className="flex items-center gap-1.5 text-xs sm:text-sm text-muted-foreground mt-1.5">
              <MapPin className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                {[tournament.venue, tournament.upazila, tournament.district]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </p>
          )}
        </div>

        {/* Breathable metadata line without badge overcrowding */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground pt-1 border-t border-slate-100 dark:border-slate-800">
          <span>
            {formatDigits(tournament.playersPerTeam, locale)} {dict.publicHub.playersFormat}
          </span>
          <span className="text-muted-foreground/40">•</span>
          <span>
            {formatDigits(tournament.oversPerInnings, locale)} {dict.publicHub.oversFormat}
          </span>
          <span className="text-muted-foreground/40">•</span>
          <span>
            {formatDigits(teams.length, locale)} {dict.fixtures.tabTeams}
          </span>
        </div>
        </div>
      </div>

      {/* Champion Banner if tournament has concluded with a final winner */}
      {finalMatch && finalMatch.winnerTeam && (
        <ChampionCardButton
          tournament={tournament}
          championTeamName={finalMatch.winnerTeam.name}
          runnerUpTeamName={
            finalMatch.winnerTeam.id === finalMatch.teamA?.id
              ? finalMatch.teamB?.name
              : finalMatch.teamA?.name
          }
          finalMatchResult={finalMatch.resultText}
          totalTeams={teams.length}
          variant="banner"
        />
      )}

      {/* 2. Main Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-1 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setMainTab("SCHEDULE")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shrink-0 min-h-[44px] ${
            mainTab === "SCHEDULE"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold"
          }`}
        >
          <Calendar className="size-4" />
          <span>{dict.publicHub.tabSchedule}</span>
        </button>

        {hasPointsTable && (
          <button
            type="button"
            onClick={() => setMainTab("POINTS_TABLE")}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shrink-0 min-h-[44px] ${
              mainTab === "POINTS_TABLE"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold"
            }`}
          >
            <Table2 className="size-4" />
            <span>{dict.pointsTable.tabPointsTable}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setMainTab("LEADERBOARDS")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shrink-0 min-h-[44px] ${
            mainTab === "LEADERBOARDS"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold"
          }`}
        >
          <BarChart3 className="size-4" />
          <span>{dict.publicHub.tabLeaderboards}</span>
        </button>

        <button
          type="button"
          onClick={() => setMainTab("TEAMS")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shrink-0 min-h-[44px] ${
            mainTab === "TEAMS"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold"
          }`}
        >
          <Users className="size-4" />
          <span>{dict.publicHub.tabTeams}</span>
          <span
            className={`text-xs px-1.5 py-0.2 rounded-full ${
              mainTab === "TEAMS"
                ? "bg-emerald-700 text-white"
                : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
            }`}
          >
            {formatDigits(teams.length, locale)}
          </span>
        </button>
      </div>

      {/* 3. Tab Panels */}
      {mainTab === "SCHEDULE" && (
        <div className="space-y-6">
          {/* Today's Matches Highlight (if any) */}
          {todayMatches.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Flame className="size-4 text-rose-500 animate-pulse" />
                <h2 className="text-base font-bold text-foreground">
                  {dict.publicHub.todayMatches}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {todayMatches.map((m) => (
                  <MatchCard key={m.id} match={m} highlightToday />
                ))}
              </div>
            </div>
          )}

          {/* Round-Wise Tabs */}
          {rounds.length === 0 ? (
            <div className="bg-card border border-border rounded-xl p-8 text-center text-muted-foreground text-sm">
              {dict.publicHub.noMatchesInRound}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {rounds.map((r) => (
                  <button
                    key={r.roundNumber}
                    type="button"
                    onClick={() => setActiveRoundNumber(r.roundNumber)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-all ${
                      activeRoundNumber === r.roundNumber
                        ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs"
                        : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                    }`}
                  >
                    <span>{r.roundName}</span>
                    <span className="ml-1.5 text-[10px] opacity-80">
                      ({formatDigits(r.matches.length, locale)})
                    </span>
                  </button>
                ))}
              </div>

              {/* Active Round Matches List */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeRound?.matches.map((m) => (
                  <MatchCard key={m.id} match={m} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {mainTab === "LEADERBOARDS" && (
        <div className="space-y-4">
          <LeaderboardView
            leaderboards={leaderboards}
            tournamentName={tournament.name}
          />
        </div>
      )}

      {mainTab === "TEAMS" && (
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-foreground">
            {dict.publicHub.participatingTeams} ({formatDigits(teams.length, locale)})
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {teams.map((t, idx) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTeam(t)}
                className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 hover:bg-slate-50 dark:hover:bg-slate-800/50 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-2xl p-3.5 flex items-center gap-3 text-left w-full transition-all cursor-pointer min-h-[52px] shadow-xs"
              >
                <div
                  className="size-9 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-xs"
                  style={{ backgroundColor: t.themeColor || "#16a34a" }}
                >
                  {formatDigits(idx + 1, locale)}
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="font-bold text-sm text-foreground truncate group-hover:text-emerald-600 transition-colors">
                    {t.name}
                  </h4>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-muted-foreground font-mono">
                      {t.shortName}
                    </span>
                    <span className="text-muted-foreground/40">•</span>
                    <span className="text-[11px] text-muted-foreground">
                      {t.squad && t.squad.length > 0
                        ? dict.publicHub.squadCountBadge(formatDigits(t.squad.length, locale))
                        : dict.publicHub.noSquadBadge}
                    </span>
                  </div>
                </div>
                <ChevronRight className="size-4 text-muted-foreground/50 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all shrink-0 ml-1" />
              </button>
            ))}
          </div>
        </div>
      )}

      {mainTab === "POINTS_TABLE" && pointsTable && (
        <PointsTableView groups={pointsTable} showKnockoutIndicator={true} />
      )}

      {/* Footer Share Prompt */}
      <div className="pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Trophy className="size-4 text-emerald-600" />
          <span>{tournament.name} • {dict.app.name}</span>
        </div>
        <ShareButton
          title={tournament.name}
          text={dict.publicHub.shareTournamentText(tournament.name)}
          variant="outline"
          tournamentId={tournament.id}
          className="w-full sm:w-auto"
        />
      </div>

      <div className="text-center text-[11px] text-muted-foreground pt-1 pb-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        <Link
          href="/privacy"
          className="hover:text-foreground hover:underline transition-colors"
        >
          {dict.common.privacy}
        </Link>
        <span className="text-muted-foreground/60">•</span>
        <Link
          href="/terms"
          className="hover:text-foreground hover:underline transition-colors"
        >
          {dict.common.terms}
        </Link>
      </div>
      {/* Squad Modal / Bottom Sheet */}
      {selectedTeam && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
          onClick={() => setSelectedTeam(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="squad-modal-title"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col max-h-[85vh] overflow-hidden animate-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile drag handle */}
            <div className="w-12 h-1.5 bg-muted-foreground/20 rounded-full mx-auto sm:hidden mt-2.5 mb-1" />

            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="size-9 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-xs"
                  style={{ backgroundColor: selectedTeam.themeColor || "#16a34a" }}
                >
                  {selectedTeam.shortName.slice(0, 3)}
                </div>
                <div className="min-w-0">
                  <h3
                    id="squad-modal-title"
                    className="font-bold text-base text-foreground truncate"
                  >
                    {selectedTeam.name}
                  </h3>
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                    <span>{dict.publicHub.squadModalTitle}</span>
                    <span>•</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {selectedTeam.squad && selectedTeam.squad.length > 0
                        ? dict.publicHub.squadCountBadge(formatDigits(selectedTeam.squad.length, locale))
                        : dict.publicHub.noSquadBadge}
                    </span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTeam(null)}
                aria-label={dict.publicHub.closeModal}
                className="size-11 min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Modal Body / Players List */}
            <div className="p-3 sm:p-4 overflow-y-auto space-y-2 flex-1">
              {!selectedTeam.squad || selectedTeam.squad.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-3">
                  <div className="size-12 rounded-full bg-muted flex items-center justify-center mx-auto text-muted-foreground">
                    <Users className="size-6 opacity-60" />
                  </div>
                  <p className="text-sm text-muted-foreground font-medium max-w-xs mx-auto">
                    {dict.publicHub.noSquadMembers}
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {selectedTeam.squad.map((player) => {
                    const isClickable = Boolean(player.isPublic && player.khelaghorId);
                    const Content = (
                      <>
                        {/* Avatar / Initials */}
                        {player.photoUrl ? (
                          <Image
                            src={player.photoUrl}
                            alt={player.name}
                            width={40}
                            height={40}
                            unoptimized
                            className="size-10 rounded-full object-cover shrink-0 border border-border"
                          />
                        ) : (
                          <div className="size-10 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold text-sm flex items-center justify-center shrink-0 border border-emerald-200 dark:border-emerald-800">
                            {player.name.trim().charAt(0) || dict.publicHub.playerInitialFallback}
                          </div>
                        )}

                        {/* Player Name & Role */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm text-foreground group-hover:text-emerald-600 transition-colors truncate">
                              {player.name}
                            </span>
                            {player.isCaptain && (
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border border-amber-300/40 shrink-0">
                                {dict.publicHub.captainBadge}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                            <span>{getLocalizedRole(player.role, dict)}</span>
                            {player.jerseyNo !== null && (
                              <>
                                <span className="text-muted-foreground/40">•</span>
                                <span className="font-mono">
                                  {dict.publicHub.jerseyPrefix}
                                  {formatDigits(player.jerseyNo, locale)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Passport Link Indicator */}
                        {isClickable && (
                          <div className="flex items-center text-xs text-muted-foreground/60 group-hover:text-emerald-600 transition-colors shrink-0 pl-1">
                            <ChevronRight className="size-4 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        )}
                      </>
                    );

                    return isClickable ? (
                      <Link
                        key={player.id}
                        href={`/p/${player.khelaghorId}`}
                        title={`${player.name} - ${dict.publicHub.viewPlayerPassport}`}
                        className="group flex items-center gap-3 p-2.5 rounded-xl border border-transparent hover:border-emerald-500/30 hover:bg-muted/50 transition-all min-h-[48px]"
                      >
                        {Content}
                      </Link>
                    ) : (
                      <div
                        key={player.id}
                        className="flex items-center gap-3 p-2.5 rounded-xl border border-transparent min-h-[48px]"
                      >
                        {Content}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Subcomponent: Match Card for Public Views
function MatchCard({
  match,
  highlightToday = false,
}: {
  match: PublicMatchItem;
  highlightToday?: boolean;
}) {
  const locale = useLocale();
  const dict = useDict();
  const isLive = match.status === "LIVE";
  const isWalkover = match.status === "WALKOVER";

  return (
    <Link
      href={`/m/${match.id}`}
      className={`block bg-white dark:bg-slate-900 border rounded-2xl p-4 transition-all hover:border-emerald-500/50 hover:shadow-xs ${
        highlightToday
          ? "border-rose-400/40 bg-gradient-to-br from-rose-500/5 to-transparent"
          : "border-slate-200 dark:border-slate-800"
      }`}
    >
      {/* Header: Round, Match No, Ground & Time */}
      <div className="flex items-center justify-between text-xs text-muted-foreground pb-2.5 border-b border-border/60">
        <div className="flex items-center gap-1.5 font-medium">
          <span className="font-bold text-foreground">
            {dict.publicHub.matchNoPrefix} {formatDigits(match.formattedMatchNo, locale)}
          </span>
          <span>•</span>
          <span>{match.roundName}</span>
        </div>

        <div className="flex items-center gap-1">
          {match.groundName && (
            <span className="truncate max-w-[120px]">{match.groundName}</span>
          )}
          {match.formattedTime && (
            <>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Clock className="size-3" />
                <span>{formatDigits(match.formattedTime, locale)}</span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Teams & Scores */}
      <div className="py-3 space-y-2">
        {/* Team A */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="size-2.5 rounded-full shrink-0"
              style={{ backgroundColor: match.teamA?.themeColor || "#94a3b8" }}
            />
            <span
              className={`text-sm truncate ${
                match.winnerTeam?.id === match.teamA?.id
                  ? "font-extrabold text-foreground"
                  : "text-foreground font-medium"
              }`}
            >
              {match.teamA?.name ?? match.teamASource ?? (locale === "en" ? "TBD" : "অনির্ধারিত")}
            </span>
            {match.teamASource === "লাকি লুজার" && (
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 font-semibold shrink-0">
                {dict.publicHub.luckyLoserBadge}
              </span>
            )}
          </div>
          {match.innings[0] && (
            <span className="text-sm font-extrabold text-foreground shrink-0 pl-2">
              {formatDigits(match.innings[0].formattedScore, locale)}
            </span>
          )}
        </div>

        {/* Team B */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="size-2.5 rounded-full shrink-0"
              style={{ backgroundColor: match.teamB?.themeColor || "#94a3b8" }}
            />
            <span
              className={`text-sm truncate ${
                match.winnerTeam?.id === match.teamB?.id
                  ? "font-extrabold text-foreground"
                  : "text-foreground font-medium"
              }`}
            >
              {match.teamB?.name ?? match.teamBSource ?? (locale === "en" ? "TBD" : "অনির্ধারিত")}
            </span>
            {match.teamBSource === "লাকি লুজার" && (
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 font-semibold shrink-0">
                {dict.publicHub.luckyLoserBadge}
              </span>
            )}
          </div>
          {match.innings[1] && (
            <span className="text-sm font-extrabold text-foreground shrink-0 pl-2">
              {formatDigits(match.innings[1].formattedScore, locale)}
            </span>
          )}
        </div>
      </div>

      {/* Footer: Result Banner or Status */}
      <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs">
        <div>
          {match.resultText ? (
            <span className="font-bold text-emerald-700 dark:text-emerald-400">
              {match.resultText}
            </span>
          ) : isLive ? (
            <span className="inline-flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400">
              <span className="size-2 rounded-full bg-rose-500 animate-ping" />
              <span>{dict.publicHub.matchLive}</span>
            </span>
          ) : isWalkover ? (
            <span className="font-semibold text-amber-600">
              {dict.publicHub.matchWalkover}
            </span>
          ) : (
            <span className="text-muted-foreground">
              {dict.publicHub.matchScheduled}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
          <span>{dict.publicHub.viewScorecard}</span>
          <ChevronRight className="size-3.5" />
        </div>
      </div>
    </Link>
  );
}

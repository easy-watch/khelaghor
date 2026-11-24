"use client";

import React, { useState } from "react";
import Link from "next/link";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
import {
  PublicTournamentHubData,
  PublicMatchItem,
} from "@/lib/public/public-hub-service";
import { LeaderboardView } from "@/components/leaderboard/leaderboard-view";
import { ShareButton } from "./share-button";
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
} from "lucide-react";
import { PointsTableView } from "@/components/points-table/points-table-view";

interface PublicHubViewProps {
  data: PublicTournamentHubData;
}

export function PublicHubView({ data }: PublicHubViewProps) {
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
      <div className="bg-gradient-to-br from-emerald-900 via-emerald-800 to-slate-900 text-white rounded-2xl p-5 sm:p-7 shadow-md relative overflow-hidden">
        <div className="relative z-10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
              <Sparkles className="size-3" />
              <span>
                {tournament.format === "GROUP_KNOCKOUT"
                  ? bn.tournament.formatGroupKnockout
                  : tournament.format === "SINGLE_LEAGUE"
                  ? bn.tournament.formatSingleLeague
                  : bn.tournament.formatKnockout}
              </span>
            </span>

            {/* Prominent Share Button */}
            <ShareButton
              title={tournament.name}
              text={`${tournament.name} — খেলাঘর লাইভ স্কোরবোর্ড ও ফলাফল`}
              variant="compact"
              tournamentId={tournament.id}
              className="bg-white/10 hover:bg-white/20 text-white border border-white/20"
            />
          </div>

          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {tournament.name}
            </h1>
            {(tournament.venue || tournament.district) && (
              <p className="flex items-center gap-1.5 text-xs sm:text-sm text-emerald-100/80 mt-1.5">
                <MapPin className="size-3.5 text-emerald-400 shrink-0" />
                <span>
                  {[tournament.venue, tournament.upazila, tournament.district]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              </p>
            )}
          </div>

          {/* Format Badges & Date */}
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            {tournament.formattedStartDate && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 text-white/90">
                <Calendar className="size-3 text-emerald-400" />
                <span>{tournament.formattedStartDate}</span>
              </span>
            )}
            <span className="px-2.5 py-1 rounded-md bg-white/10 text-white/90">
              {toBengaliDigits(tournament.playersPerTeam)} {bn.publicHub.playersFormat}
            </span>
            <span className="px-2.5 py-1 rounded-md bg-white/10 text-white/90">
              {toBengaliDigits(tournament.oversPerInnings)} {bn.publicHub.oversFormat}
            </span>
            <span className="px-2.5 py-1 rounded-md bg-white/10 text-white/90">
              {toBengaliDigits(teams.length)} {bn.fixtures.tabTeams}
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
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shrink-0 ${
            mainTab === "SCHEDULE"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-muted text-muted-foreground hover:text-foreground"
          }`}
        >
          <Calendar className="size-4" />
          <span>{bn.publicHub.tabSchedule}</span>
        </button>

        {hasPointsTable && (
          <button
            type="button"
            onClick={() => setMainTab("POINTS_TABLE")}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shrink-0 ${
              mainTab === "POINTS_TABLE"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            <Table2 className="size-4" />
            <span>{bn.pointsTable.tabPointsTable}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setMainTab("LEADERBOARDS")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shrink-0 ${
            mainTab === "LEADERBOARDS"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-muted text-muted-foreground hover:text-foreground"
          }`}
        >
          <BarChart3 className="size-4" />
          <span>{bn.publicHub.tabLeaderboards}</span>
        </button>

        <button
          type="button"
          onClick={() => setMainTab("TEAMS")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shrink-0 ${
            mainTab === "TEAMS"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-muted text-muted-foreground hover:text-foreground"
          }`}
        >
          <Users className="size-4" />
          <span>{bn.publicHub.tabTeams}</span>
          <span
            className={`text-xs px-1.5 py-0.2 rounded-full ${
              mainTab === "TEAMS"
                ? "bg-emerald-700 text-white"
                : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            }`}
          >
            {toBengaliDigits(teams.length)}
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
                  {bn.publicHub.todayMatches}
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
              {bn.publicHub.noMatchesInRound}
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
                      ({toBengaliDigits(r.matches.length)})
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
            {bn.publicHub.participatingTeams} ({toBengaliDigits(teams.length)})
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {teams.map((t, idx) => (
              <div
                key={t.id}
                className="bg-card border border-border rounded-xl p-3.5 flex items-center gap-3"
              >
                <div
                  className="size-8 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0"
                  style={{ backgroundColor: t.themeColor || "#16a34a" }}
                >
                  {toBengaliDigits(idx + 1)}
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-sm text-foreground truncate">
                    {t.name}
                  </h4>
                  <p className="text-xs text-muted-foreground font-mono">
                    {t.shortName}
                  </p>
                </div>
              </div>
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
          <span>{tournament.name} • {bn.app.name}</span>
        </div>
        <ShareButton
          title={tournament.name}
          text={`${tournament.name} টুর্নামেন্টের ফলাফল ও লিডারবোর্ড দেখুন`}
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
          গোপনীয়তা নীতি (Privacy)
        </Link>
        <span className="text-muted-foreground/60">•</span>
        <Link
          href="/terms"
          className="hover:text-foreground hover:underline transition-colors"
        >
          শর্তাবলী (Terms)
        </Link>
      </div>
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
  const isLive = match.status === "LIVE";
  const isWalkover = match.status === "WALKOVER";

  return (
    <Link
      href={`/m/${match.id}`}
      className={`block bg-card border rounded-xl p-4 transition-all hover:border-emerald-500/50 hover:shadow-xs ${
        highlightToday
          ? "border-rose-400/40 bg-gradient-to-br from-rose-500/5 to-transparent"
          : "border-border"
      }`}
    >
      {/* Header: Round, Match No, Ground & Time */}
      <div className="flex items-center justify-between text-xs text-muted-foreground pb-2.5 border-b border-border/60">
        <div className="flex items-center gap-1.5 font-medium">
          <span className="font-bold text-foreground">
            {bn.publicHub.matchNoPrefix} {match.formattedMatchNo}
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
                <span>{match.formattedTime}</span>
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
              {match.teamA?.name ?? match.teamASource ?? "অনির্ধারিত"}
            </span>
            {match.teamASource === "লাকি লুজার" && (
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 font-semibold shrink-0">
                {bn.publicHub.luckyLoserBadge}
              </span>
            )}
          </div>
          {match.innings[0] && (
            <span className="text-sm font-extrabold text-foreground shrink-0 pl-2">
              {match.innings[0].formattedScore}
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
              {match.teamB?.name ?? match.teamBSource ?? "অনির্ধারিত"}
            </span>
            {match.teamBSource === "লাকি লুজার" && (
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 font-semibold shrink-0">
                {bn.publicHub.luckyLoserBadge}
              </span>
            )}
          </div>
          {match.innings[1] && (
            <span className="text-sm font-extrabold text-foreground shrink-0 pl-2">
              {match.innings[1].formattedScore}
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
              <span>{bn.publicHub.matchLive}</span>
            </span>
          ) : isWalkover ? (
            <span className="font-semibold text-amber-600">
              {bn.publicHub.matchWalkover}
            </span>
          ) : (
            <span className="text-muted-foreground">
              {bn.publicHub.matchScheduled}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
          <span>{bn.publicHub.viewScorecard}</span>
          <ChevronRight className="size-3.5" />
        </div>
      </div>
    </Link>
  );
}

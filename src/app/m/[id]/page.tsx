import React, { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { getPublicMatchScorecard } from "@/lib/public/public-hub-service";
import { ShareButton } from "@/components/public/share-button";
import { MatchCardButton } from "@/components/cards/match-card-button";
import { ChampionCardButton } from "@/components/cards/champion-card-button";
import { bn } from "@/lib/i18n/bn";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ChevronLeft,
  MapPin,
  Clock,
  Award,
  Printer,
} from "lucide-react";

interface MatchPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: MatchPageProps): Promise<Metadata> {
  const { id } = await params;
  const data = await getPublicMatchScorecard(id);

  if (!data) {
    return {
      title: `ম্যাচ পাওয়া যায়নি | ${bn.app.name}`,
      robots: { index: false, follow: false },
    };
  }

  const { match, tournament } = data;
  const teamAName = match.teamA?.name ?? "দল ১";
  const teamBName = match.teamB?.name ?? "দল ২";
  const title = `${teamAName} বনাম ${teamBName} (${match.roundName}) | ${tournament.name}`;
  const desc = match.resultText
    ? `${match.resultText} — সম্পূর্ণ লাইভ স্কোরকার্ড ও ম্যাচের বিস্তারিত দেখুন খেলাঘরে।`
    : `${match.roundName} — ${teamAName} বনাম ${teamBName} লাইভ স্কোরকার্ড খেলাঘরে।`;

  const ogImage = match.ogImageUrl || "/og-fallback.webp";

  return {
    title,
    description: desc,
    openGraph: {
      title,
      description: desc,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: desc,
      images: [ogImage],
    },
  };
}

async function MatchScorecardContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getPublicMatchScorecard(id);

  if (!data) {
    notFound();
  }

  const { tournament, match, innings1, innings2 } = data;

  const teamAName = match.teamA?.name ?? "দল ১";
  const teamBName = match.teamB?.name ?? "দল ২";

  const teamAScore =
    innings1?.battingTeam?.id === match.teamA?.id
      ? innings1?.summary?.formattedScore
      : innings2?.battingTeam?.id === match.teamA?.id
      ? innings2?.summary?.formattedScore
      : null;

  const teamBScore =
    innings1?.battingTeam?.id === match.teamB?.id
      ? innings1?.summary?.formattedScore
      : innings2?.battingTeam?.id === match.teamB?.id
      ? innings2?.summary?.formattedScore
      : null;

  const session = await auth();
  const isStaff = session?.user?.id
    ? (
        await checkStaffAuthority({
          tournamentId: tournament.id,
          userId: session.user.id,
          requiredRole: "SCORER",
        })
      ).authorized
    : false;

  let momStatsSummary: string | null = null;
  if (match.momPlayer) {
    const momBatter = [...(innings1?.batters || []), ...(innings2?.batters || [])].find(
      (b) => b.playerId === match.momPlayer?.id
    );
    const momBowler = [...(innings1?.bowlers || []), ...(innings2?.bowlers || [])].find(
      (b) => b.playerId === match.momPlayer?.id
    );
    const parts: string[] = [];
    if (momBatter && momBatter.runs > 0) {
      parts.push(
        `${momBatter.formattedBallsFaced} বলে ${momBatter.formattedRuns}${!momBatter.isOut ? "*" : ""} রান`
      );
    }
    if (momBowler && momBowler.ballsBowled > 0) {
      parts.push(
        `${momBowler.formattedOvers} ওভারে ${momBowler.formattedWickets}/${momBowler.formattedRunsConceded}`
      );
    }
    momStatsSummary =
      parts.length > 0 ? parts.join(" এবং ") : "ম্যাচজয়ী অলরাউন্ড পারফরম্যান্স";
  }

  const isFinalMatch =
    match.roundName.includes("ফাইনাল") &&
    !match.roundName.includes("সেমি") &&
    !match.roundName.includes("কোয়ার্টার");

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      {/* 1. Back Bar & Share */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/t/${tournament.slug}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
        >
          <ChevronLeft className="size-4" />
          <span>{tournament.name}</span>
        </Link>

        <div className="flex items-center gap-2">
          {isStaff && (
            <Link
              href={`/organizer/tournaments/${tournament.id}/print-sheet?matchId=${match.id}`}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "h-8 text-xs font-semibold gap-1.5 border-slate-300 text-slate-700 hover:bg-slate-100"
              )}
            >
              <Printer className="size-3.5" />
              <span className="hidden sm:inline">স্কোরশিট</span>
            </Link>
          )}
          <MatchCardButton
            tournament={tournament}
            match={match}
            teamAScore={teamAScore}
            teamBScore={teamBScore}
            momStatsSummary={momStatsSummary}
            isStaff={isStaff}
            variant="compact"
          />
          <ShareButton
            title={`${teamAName} বনাম ${teamBName} (${match.roundName})`}
            text={match.resultText ?? `${teamAName} বনাম ${teamBName} ম্যাচের স্কোরকার্ড`}
            variant="compact"
            tournamentId={tournament.id}
            matchId={match.id}
          />
        </div>
      </div>

      {/* Champion Banner if final match is completed with a winner */}
      {isFinalMatch && match.winnerTeam && (
        <ChampionCardButton
          tournament={tournament}
          championTeamName={match.winnerTeam.name}
          runnerUpTeamName={
            match.winnerTeam.id === match.teamA?.id
              ? match.teamB?.name
              : match.teamA?.name
          }
          finalMatchResult={match.resultText}
          isStaff={isStaff}
        />
      )}

      {/* 2. Match Header Hero */}
      <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        {/* Match Round & Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground pb-3 border-b border-border/80">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-foreground">
              {bn.publicHub.matchNoPrefix} {match.formattedMatchNo}
            </span>
            <span>•</span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              {match.roundName}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {match.groundName && (
              <span className="flex items-center gap-1">
                <MapPin className="size-3 text-muted-foreground" />
                <span>{match.groundName}</span>
              </span>
            )}
            {match.formattedDateTime && (
              <span className="flex items-center gap-1">
                <Clock className="size-3 text-muted-foreground" />
                <span>{match.formattedDateTime}</span>
              </span>
            )}
          </div>
        </div>

        {/* Team Matchup Banner */}
        <div className="grid grid-cols-2 gap-4 items-center py-2">
          {/* Team A */}
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className="size-3 rounded-full shrink-0"
                style={{ backgroundColor: match.teamA?.themeColor || "#16a34a" }}
              />
              <h2
                className={`text-base sm:text-lg truncate ${
                  match.winnerTeam?.id === match.teamA?.id
                    ? "font-extrabold text-foreground"
                    : "font-semibold text-muted-foreground"
                }`}
              >
                {teamAName}
              </h2>
            </div>
            {teamAScore && (
              <div className="text-xl sm:text-2xl font-black text-foreground">
                {teamAScore}
              </div>
            )}
          </div>

          {/* Team B */}
          <div className="space-y-1 text-right">
            <div className="flex items-center justify-end gap-2">
              <h2
                className={`text-base sm:text-lg truncate ${
                  match.winnerTeam?.id === match.teamB?.id
                    ? "font-extrabold text-foreground"
                    : "font-semibold text-muted-foreground"
                }`}
              >
                {teamBName}
              </h2>
              <span
                className="size-3 rounded-full shrink-0"
                style={{ backgroundColor: match.teamB?.themeColor || "#2563eb" }}
              />
            </div>
            {teamBScore && (
              <div className="text-xl sm:text-2xl font-black text-foreground">
                {teamBScore}
              </div>
            )}
          </div>
        </div>

        {/* Result Highlight */}
        {match.resultText && (
          <div className="pt-3 border-t border-border/80 text-center">
            <div className="inline-block px-4 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-extrabold text-sm border border-emerald-500/20">
              {match.resultText}
            </div>
          </div>
        )}
      </div>

      {/* 3. Man of the Match Spotlight (if awarded) */}
      {match.momPlayer && (
        <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/30 rounded-2xl p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-full bg-amber-500 text-white font-bold flex items-center justify-center text-xl shadow-xs">
              <Award className="size-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300">
                  {bn.publicHub.momAward}
                </span>
                <span className="text-xs text-muted-foreground font-mono">
                  {match.momPlayer.khelaghorId}
                </span>
              </div>
              <h3 className="text-base font-bold text-foreground mt-0.5">
                {match.momPlayer.name}
              </h3>
            </div>
          </div>
        </div>
      )}

      {/* 4. Innings 1 Breakdown */}
      {innings1 && (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs space-y-4 p-5">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <span className="text-xs font-semibold text-muted-foreground">
                {bn.publicHub.innings1}
              </span>
              <h3 className="font-extrabold text-base text-foreground">
                {innings1.battingTeam?.name}
              </h3>
            </div>
            <div className="text-right">
              <span className="text-lg font-black text-foreground">
                {innings1.summary?.formattedScore}
              </span>
            </div>
          </div>

          {/* Batting Card */}
          {innings1.batters.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                {bn.publicHub.battingCard}
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3">{bn.leaderboard.player}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.runs}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.ballsFaced}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.fours}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.sixes}</th>
                      <th className="py-2 px-3 text-right">{bn.leaderboard.strikeRate}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {innings1.batters.map((b) => (
                      <tr key={b.playerId} className="hover:bg-muted/30">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-foreground">
                            {b.playerName} {!b.isOut && "*"}
                          </div>
                          {b.dismissalText && (
                            <div className="text-[10px] text-muted-foreground">
                              {b.dismissalText}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-foreground text-sm">
                          {b.formattedRuns}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedBallsFaced}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedFours}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedSixes}
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground font-mono">
                          {b.formattedStrikeRate}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Bowling Card */}
          {innings1.bowlers.length > 0 && (
            <div className="space-y-2 pt-2">
              <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                {bn.publicHub.bowlingCard}
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3">{bn.leaderboard.player}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.overs}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.maidens}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.runsConceded}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.wickets}</th>
                      <th className="py-2 px-3 text-right">{bn.leaderboard.economy}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {innings1.bowlers.map((b) => (
                      <tr key={b.playerId} className="hover:bg-muted/30">
                        <td className="py-2.5 px-3 font-bold text-foreground">
                          {b.playerName}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedOvers}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedMaidens}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedRunsConceded}
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-foreground text-sm">
                          {b.formattedWickets}
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground font-mono">
                          {b.formattedEconomy}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Innings 2 Breakdown */}
      {innings2 && (
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs space-y-4 p-5">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <span className="text-xs font-semibold text-muted-foreground">
                {bn.publicHub.innings2}
              </span>
              <h3 className="font-extrabold text-base text-foreground">
                {innings2.battingTeam?.name}
              </h3>
            </div>
            <div className="text-right">
              <span className="text-lg font-black text-foreground">
                {innings2.summary?.formattedScore}
              </span>
            </div>
          </div>

          {/* Batting Card */}
          {innings2.batters.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                {bn.publicHub.battingCard}
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3">{bn.leaderboard.player}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.runs}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.ballsFaced}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.fours}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.sixes}</th>
                      <th className="py-2 px-3 text-right">{bn.leaderboard.strikeRate}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {innings2.batters.map((b) => (
                      <tr key={b.playerId} className="hover:bg-muted/30">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-foreground">
                            {b.playerName} {!b.isOut && "*"}
                          </div>
                          {b.dismissalText && (
                            <div className="text-[10px] text-muted-foreground">
                              {b.dismissalText}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-foreground text-sm">
                          {b.formattedRuns}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedBallsFaced}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedFours}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedSixes}
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground font-mono">
                          {b.formattedStrikeRate}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Bowling Card */}
          {innings2.bowlers.length > 0 && (
            <div className="space-y-2 pt-2">
              <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                {bn.publicHub.bowlingCard}
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="py-2 px-3">{bn.leaderboard.player}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.overs}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.maidens}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.runsConceded}</th>
                      <th className="py-2 px-2 text-right">{bn.leaderboard.wickets}</th>
                      <th className="py-2 px-3 text-right">{bn.leaderboard.economy}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {innings2.bowlers.map((b) => (
                      <tr key={b.playerId} className="hover:bg-muted/30">
                        <td className="py-2.5 px-3 font-bold text-foreground">
                          {b.playerName}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedOvers}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedMaidens}
                        </td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {b.formattedRunsConceded}
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-foreground text-sm">
                          {b.formattedWickets}
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground font-mono">
                          {b.formattedEconomy}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 6. Footer Return and Share Prompt */}
      <div className="pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4">
        <Link
          href={`/t/${tournament.slug}`}
          className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
        >
          <ChevronLeft className="size-4" />
          <span>{bn.publicHub.backToTournament}</span>
        </Link>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <MatchCardButton
            tournament={tournament}
            match={match}
            teamAScore={teamAScore}
            teamBScore={teamBScore}
            momStatsSummary={momStatsSummary}
            isStaff={isStaff}
            variant="outline"
            className="flex-1 sm:flex-none"
          />
          <ShareButton
            title={`${teamAName} বনাম ${teamBName} (${match.roundName})`}
            text={match.resultText ?? `${teamAName} বনাম ${teamBName} স্কোরকার্ড`}
            variant="outline"
            tournamentId={tournament.id}
            matchId={match.id}
            className="flex-1 sm:flex-none"
          />
        </div>
      </div>
    </div>
  );
}

export default function MatchScorecardPage({ params }: MatchPageProps) {
  return (
    <main className="min-h-screen bg-background py-6 px-4 sm:px-6">
      <Suspense
        fallback={
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="h-8 w-40 rounded-lg bg-muted animate-pulse" />
            <div className="h-44 rounded-2xl bg-muted animate-pulse" />
            <div className="h-64 rounded-2xl bg-muted animate-pulse" />
          </div>
        }
      >
        <MatchScorecardContent params={params} />
      </Suspense>
    </main>
  );
}

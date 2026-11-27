import React, { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { getTournamentTeams } from "@/lib/team/team-service";
import { getTournamentFixtures } from "@/lib/fixture/fixture-service";
import { getTournamentLeaderboards } from "@/lib/leaderboard/leaderboard-service";
import { getTournamentGroupsAndPointsTable } from "@/lib/group/group-service";
import { TeamItem } from "./teams-dashboard";
import { TournamentManagementTabs } from "./tournament-management-tabs";
import { RoundGroup } from "./fixtures-dashboard";
import { bn } from "@/lib/i18n/bn";
import {
  formatLocalizedDate,
  getDictionary,
} from "@/lib/i18n/config";
import { getServerLocale } from "@/lib/i18n/server";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ExternalLink,
  Calendar,
  MapPin,
  Share2,
  Printer,
} from "lucide-react";

export const metadata: Metadata = {
  title: `${bn.organizerHeader.manageTournamentTitle} | ${bn.app.name}`,
  robots: {
    index: false,
    follow: false,
  },
};

interface OrganizerTournamentPageProps {
  params: Promise<{ id: string }>;
}

async function TournamentDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [session, locale] = await Promise.all([auth(), getServerLocale()]);
  const dict = getDictionary(locale);

  if (!session?.user?.id) {
    redirect("/organizer");
  }

  const { id: tournamentId } = await params;

  // 1. Check authority
  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId: session.user.id,
    requiredRole: "SCORER",
  });

  if (!authCheck.authorized) {
    if (authCheck.error?.status === 404) {
      notFound();
    }
    return (
      <div className="p-8 text-center space-y-4">
        <h2 className="text-lg font-bold text-rose-600">
          {authCheck.error?.message || dict.auth.unauthorizedStaff}
        </h2>
        <Link
          href="/organizer"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          {dict.common.back}
        </Link>
      </div>
    );
  }

  // 2. Fetch tournament info
  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId },
    select: {
      id: true,
      name: true,
      slug: true,
      venue: true,
      district: true,
      upazila: true,
      startDate: true,
      pitchType: true,
      format: true,
      status: true,
      publicRegistrationOpen: true,
      rulesJson: true,
      deletedAt: true,
    },
  });

  if (!tournament || tournament.deletedAt) {
    notFound();
  }

  // 3. Fetch teams
  const rawTeams = await getTournamentTeams(tournamentId, session.user.id);
  const teams: TeamItem[] = rawTeams as unknown as TeamItem[];

  // 4. Fetch fixtures & progression state
  const fixturesData = await getTournamentFixtures({ tournamentId });
  const approvedTeams = teams
    .filter((t) => t.approvalStatus === "APPROVED")
    .map((t) => ({
      id: t.id,
      name: t.name,
      shortName: t.shortName,
      registrationOrder: t.registrationOrder,
      groupName: t.groupName,
    }));

  // 5. Fetch tournament leaderboards
  const leaderboards = await getTournamentLeaderboards(tournamentId);

  // 6. Fetch groups & points table
  const groupsData = await getTournamentGroupsAndPointsTable(tournamentId);

  const rules = tournament.rulesJson as { playersPerTeam?: number } | null;
  const playersPerTeam = rules?.playersPerTeam ?? 9;

  const tournamentSummaryCard = (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={tournament.status === "ONGOING" ? "default" : "outline"}
              className={
                tournament.status === "ONGOING"
                  ? "bg-emerald-600 text-white text-xs"
                  : "text-slate-600 border-slate-300 dark:text-slate-400 dark:border-slate-700 text-xs"
              }
            >
              {tournament.status === "ONGOING"
                ? dict.tournament.ongoing
                : dict.tournament.draft}
            </Badge>

            <Badge
              variant="outline"
              className="border-emerald-200 text-emerald-800 dark:border-emerald-800 dark:text-emerald-300 text-xs"
            >
              {tournament.format === "GROUP_KNOCKOUT"
                ? dict.tournament.formatGroupKnockout
                : tournament.format === "SINGLE_LEAGUE"
                ? dict.tournament.formatSingleLeague
                : dict.tournament.formatKnockout}
            </Badge>

            <Badge variant="secondary" className="text-xs">
              {tournament.pitchType === "SHORT_PITCH"
                ? dict.tournament.shortPitchDefault
                : tournament.pitchType === "FULL_PITCH"
                ? dict.tournament.fullPitchDefault
                : dict.tournament.customPitch}
            </Badge>

            {tournament.publicRegistrationOpen && (
              <Badge className="bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 text-[10px]">
                {dict.tournament.publicRegistration}
              </Badge>
            )}
          </div>

          <h1 className="text-xl sm:text-2xl font-extrabold text-foreground tracking-tight break-words">
            {tournament.name}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            {tournament.venue && (
              <span className="flex items-center gap-1">
                <MapPin className="size-3 text-emerald-600 shrink-0" />
                <span>
                  {tournament.venue}
                  {tournament.upazila ? `, ${tournament.upazila}` : ""}
                  {tournament.district ? `, ${tournament.district}` : ""}
                </span>
              </span>
            )}

            {tournament.startDate && (
              <span className="flex items-center gap-1">
                <Calendar className="size-3 text-emerald-600 shrink-0" />
                <span>{formatLocalizedDate(tournament.startDate, locale)}</span>
              </span>
            )}
          </div>
        </div>

        {/* Relocated Tournament Quick Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0 md:justify-end">
          {tournament.publicRegistrationOpen && (
            <Link
              href={`/register/${tournament.slug}`}
              target="_blank"
              rel="noreferrer"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "min-h-[44px] rounded-xl text-xs gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/30 font-medium px-3.5"
              )}
            >
              <Share2 className="size-3.5 text-emerald-600 shrink-0" />
              <span>{dict.organizerHeader.registrationForm}</span>
            </Link>
          )}

          <Link
            href={`/organizer/tournaments/${tournament.id}/print-sheet`}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "min-h-[44px] rounded-xl text-xs gap-1.5 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium px-3.5"
            )}
          >
            <Printer className="size-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
            <span>{dict.organizerHeader.printScoresheet}</span>
          </Link>

          <Link
            href={`/t/${tournament.slug}`}
            target="_blank"
            rel="noreferrer"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "min-h-[44px] rounded-xl text-xs gap-1.5 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium px-3.5"
            )}
          >
            <span>{dict.organizerHeader.publicHub}</span>
            <ExternalLink className="size-3.5 shrink-0" />
          </Link>
        </div>
      </div>
    </div>
  );

  return (
    <TournamentManagementTabs
      tournamentId={tournament.id}
      tournamentName={tournament.name}
      tournamentFormat={tournament.format}
      playersPerTeam={playersPerTeam}
      isOwner={authCheck.staff?.role === "OWNER"}
      organizerUser={{
        name: session.user.name,
        email: session.user.email,
        image: session.user.image,
      }}
      tournamentSummary={tournamentSummaryCard}
      tournamentSettings={{
        id: tournament.id,
        name: tournament.name,
        venue: tournament.venue,
        district: tournament.district,
        upazila: tournament.upazila,
        startDate: tournament.startDate ? tournament.startDate.toISOString() : null,
        status: tournament.status,
        publicRegistrationOpen: tournament.publicRegistrationOpen,
      }}
      teams={teams}
      initialRounds={fixturesData.rounds as unknown as RoundGroup[]}
      advancingTeams={fixturesData.advancingTeams}
      eliminatedTeams={fixturesData.eliminatedTeams}
      approvedTeams={approvedTeams}
      leaderboards={leaderboards}
      groupsData={groupsData}
    />
  );
}

export default function OrganizerTournamentPage({
  params,
}: OrganizerTournamentPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-muted-foreground">
          {bn.common.loading}
        </div>
      }
    >
      <TournamentDetail params={params} />
    </Suspense>
  );
}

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
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ExternalLink,
  ChevronLeft,
  Calendar,
  MapPin,
  Share2,
  Printer,
} from "lucide-react";
import { formatBanglaDate } from "@/lib/format/bangla";

export const metadata: Metadata = {
  title: `টুর্নামেন্ট পরিচালনা | ${bn.app.name}`,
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
  const session = await auth();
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
          {authCheck.error?.message || bn.auth.unauthorizedStaff}
        </h2>
        <Link
          href="/organizer"
          className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
        >
          {bn.common.back}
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

  return (
    <div className="space-y-6">
      {/* Breadcrumb / Back Bar */}
      <div className="flex items-center justify-between">
        <Link
          href="/organizer"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <ChevronLeft className="size-4" />
          <span>{bn.tournament.myTournaments}</span>
        </Link>

        <div className="flex items-center gap-2">
          {tournament.publicRegistrationOpen && (
            <Link
              href={`/register/${tournament.slug}`}
              target="_blank"
              rel="noreferrer"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "text-xs gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
              )}
            >
              <Share2 className="size-3 text-emerald-600" />
              পাবলিক নিবন্ধন ফর্ম
            </Link>
          )}

          <Link
            href={`/organizer/tournaments/${tournament.id}/print-sheet`}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "text-xs gap-1.5 border-slate-300 text-slate-800 hover:bg-slate-100"
            )}
          >
            <Printer className="size-3 text-slate-700" />
            <span>স্কোরশিট প্রিন্ট</span>
          </Link>

          <Link
            href={`/t/${tournament.slug}`}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-xs gap-1.5")}
          >
            <span>পাবলিক হাব</span>
            <ExternalLink className="size-3" />
          </Link>
        </div>
      </div>

      {/* Tournament Header Card */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={tournament.status === "ONGOING" ? "default" : "outline"}
            className={
              tournament.status === "ONGOING"
                ? "bg-emerald-600 text-white text-xs"
                : "text-slate-600 border-slate-300 text-xs"
            }
          >
            {tournament.status === "ONGOING"
              ? bn.tournament.ongoing
              : bn.tournament.draft}
          </Badge>

          <Badge
            variant="outline"
            className="border-emerald-200 text-emerald-800 text-xs"
          >
            {tournament.format === "GROUP_KNOCKOUT"
              ? bn.tournament.formatGroupKnockout
              : tournament.format === "SINGLE_LEAGUE"
              ? bn.tournament.formatSingleLeague
              : bn.tournament.formatKnockout}
          </Badge>

          <Badge variant="secondary" className="text-xs">
            {tournament.pitchType === "SHORT_PITCH"
              ? "শর্ট-পিচ (৯ জন / ৮ ওভার)"
              : tournament.pitchType === "FULL_PITCH"
              ? "ফুল-পিচ (১১ জন / ১২ ওভার)"
              : "কাস্টম প্রিসেট"}
          </Badge>

          {tournament.publicRegistrationOpen && (
            <Badge className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px]">
              উন্মুক্ত ফেসবুক নিবন্ধন চালু
            </Badge>
          )}
        </div>

        <h1 className="text-xl sm:text-2xl font-extrabold text-foreground tracking-tight">
          {tournament.name}
        </h1>

        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          {tournament.venue && (
            <span className="flex items-center gap-1">
              <MapPin className="size-3 text-emerald-600" />
              {tournament.venue}
              {tournament.upazila ? `, ${tournament.upazila}` : ""}
              {tournament.district ? `, ${tournament.district}` : ""}
            </span>
          )}

          {tournament.startDate && (
            <span className="flex items-center gap-1">
              <Calendar className="size-3 text-emerald-600" />
              {formatBanglaDate(tournament.startDate)}
            </span>
          )}
        </div>
      </div>

      {/* Tournament Management Tabs (Fixtures, Groups, Teams & Leaderboards) */}
      <TournamentManagementTabs
        tournamentId={tournament.id}
        tournamentName={tournament.name}
        tournamentFormat={tournament.format}
        playersPerTeam={playersPerTeam}
        isOwner={authCheck.staff?.role === "OWNER"}
        teams={teams}
        initialRounds={fixturesData.rounds as unknown as RoundGroup[]}
        advancingTeams={fixturesData.advancingTeams}
        eliminatedTeams={fixturesData.eliminatedTeams}
        approvedTeams={approvedTeams}
        leaderboards={leaderboards}
        groupsData={groupsData}
      />
    </div>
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

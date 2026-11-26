"use client";

import React, { useState } from "react";
import Link from "next/link";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
import { TeamsDashboard, TeamItem } from "./teams-dashboard";
import {
  FixturesDashboard,
  RoundGroup,
} from "./fixtures-dashboard";
import { LeaderboardView } from "@/components/leaderboard/leaderboard-view";
import { TournamentLeaderboards } from "@/lib/leaderboard/leaderboard-service";
import {
  OrganizerProfileMenu,
  OrganizerProfileUser,
} from "@/components/organizer/organizer-profile-menu";
import {
  Trophy,
  Users,
  Award,
  Table2,
  Settings,
  Radio,
  ChevronLeft,
} from "lucide-react";
import { LiveMatchCenterPanel } from "./live-match-center-panel";
import {
  GroupsDashboard,
  GroupsDashboardData,
  ApprovedTeamItem,
} from "./groups-dashboard";
import {
  TournamentSettingsPanel,
  TournamentSettingsInitialData,
} from "./tournament-settings-panel";

type TabKey =
  | "LIVE"
  | "FIXTURES"
  | "POINTS_TABLE"
  | "TEAMS"
  | "LEADERBOARDS"
  | "SETTINGS";

interface TournamentManagementTabsProps {
  tournamentId: string;
  tournamentName: string;
  tournamentFormat: string;
  playersPerTeam: number;
  isOwner?: boolean;
  organizerUser: OrganizerProfileUser;
  tournamentSummary?: React.ReactNode;
  tournamentSettings?: TournamentSettingsInitialData;
  teams: TeamItem[];
  initialRounds: RoundGroup[];
  advancingTeams: { id: string; name: string; shortName: string }[];
  eliminatedTeams: { id: string; name: string; shortName: string }[];
  approvedTeams: {
    id: string;
    name: string;
    shortName: string;
    registrationOrder?: number | null;
    groupName?: string | null;
  }[];
  leaderboards: TournamentLeaderboards;
  groupsData?: GroupsDashboardData;
}

export function TournamentManagementTabs({
  tournamentId,
  tournamentName,
  tournamentFormat,
  playersPerTeam,
  isOwner = false,
  organizerUser,
  tournamentSummary,
  tournamentSettings,
  teams,
  initialRounds,
  advancingTeams,
  eliminatedTeams,
  approvedTeams,
  leaderboards,
  groupsData,
}: TournamentManagementTabsProps) {
  const isGroupFormat =
    tournamentFormat === "GROUP_KNOCKOUT" ||
    tournamentFormat === "SINGLE_LEAGUE" ||
    (groupsData && groupsData.groups.length > 0);

  const [activeTab, setActiveTab] = useState<TabKey>(
    isGroupFormat && groupsData && groupsData.groups.length > 0
      ? "POINTS_TABLE"
      : initialRounds.length > 0
      ? "FIXTURES"
      : "TEAMS"
  );

  const allMatches = initialRounds.flatMap((r) => r.matches);
  const totalMatches = allMatches.length;
  const liveMatchCount = allMatches.filter(
    (m) => m.status === "LIVE" && !m.isBye && m.teamA && m.teamB
  ).length;

  const renderTabButtons = (variant: "desktop" | "mobile") => {
    const isDesktop = variant === "desktop";
    const baseBtn = isDesktop
      ? "min-h-[40px] shrink-0 inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-lg text-xs xl:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
      : "min-h-[44px] shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer";

    const activeCls = "bg-emerald-600 text-white font-bold shadow-xs";
    const inactiveCls =
      "text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800";

    const badgeCls = (isActive: boolean) =>
      `text-[11px] px-1.5 py-0.5 rounded-full font-bold leading-none ${
        isActive
          ? "bg-emerald-700 text-white"
          : "bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
      }`;

    return (
      <>
        <button
          type="button"
          onClick={() => setActiveTab("FIXTURES")}
          className={`${baseBtn} ${
            activeTab === "FIXTURES" ? activeCls : inactiveCls
          }`}
        >
          <Trophy className="size-3.5 shrink-0" />
          <span>{bn.organizerHeader.tabFixtures}</span>
          <span className={badgeCls(activeTab === "FIXTURES")}>
            {toBengaliDigits(totalMatches)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("LIVE")}
          className={`${baseBtn} ${
            activeTab === "LIVE" ? activeCls : inactiveCls
          }`}
        >
          <Radio className="size-3.5 shrink-0" />
          <span>{bn.liveCenter.tabTitle}</span>
          {liveMatchCount > 0 && (
            <span
              className={`inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-full font-bold leading-none ${
                activeTab === "LIVE"
                  ? "bg-emerald-700 text-white"
                  : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
              }`}
            >
              <span className="relative flex h-2 w-2">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    activeTab === "LIVE" ? "bg-white" : "bg-emerald-500"
                  }`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    activeTab === "LIVE" ? "bg-white" : "bg-emerald-600"
                  }`}
                />
              </span>
              {toBengaliDigits(liveMatchCount)}
            </span>
          )}
        </button>

        {isGroupFormat && (
          <button
            type="button"
            onClick={() => setActiveTab("POINTS_TABLE")}
            className={`${baseBtn} ${
              activeTab === "POINTS_TABLE" ? activeCls : inactiveCls
            }`}
          >
            <Table2 className="size-3.5 shrink-0" />
            <span>{bn.pointsTable.tabPointsTable}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab("TEAMS")}
          className={`${baseBtn} ${
            activeTab === "TEAMS" ? activeCls : inactiveCls
          }`}
        >
          <Users className="size-3.5 shrink-0" />
          <span>{bn.organizerHeader.tabTeams}</span>
          <span className={badgeCls(activeTab === "TEAMS")}>
            {toBengaliDigits(approvedTeams.length)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("LEADERBOARDS")}
          className={`${baseBtn} ${
            activeTab === "LEADERBOARDS" ? activeCls : inactiveCls
          }`}
        >
          <Award className="size-3.5 shrink-0" />
          <span>{bn.leaderboard.tabLeaderboard}</span>
        </button>

        {isOwner && tournamentSettings && (
          <button
            type="button"
            onClick={() => setActiveTab("SETTINGS")}
            className={`${baseBtn} ${
              activeTab === "SETTINGS" ? activeCls : inactiveCls
            }`}
          >
            <Settings className="size-3.5 shrink-0" />
            <span>{bn.organizerHeader.tabSettings}</span>
          </button>
        )}
      </>
    );
  };

  return (
    <div className="min-h-screen">
      {/* Unified Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="container mx-auto px-4">
          {/* Desktop (lg+): Single crisp row */}
          <div className="hidden lg:flex items-center justify-between gap-3 h-16">
            {/* Left: Brand Mark + Back Link */}
            <div className="flex items-center gap-2.5 shrink-0">
              <Link
                href="/organizer"
                className="min-h-[44px] inline-flex items-center gap-2 text-sm font-extrabold text-emerald-700 dark:text-emerald-400 tracking-tight"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
                  <Trophy className="size-3.5" />
                </span>
                <span>{bn.app.name}</span>
              </Link>
              <span
                className="h-4 w-px bg-slate-200 dark:bg-slate-700"
                aria-hidden="true"
              />
              <Link
                href="/organizer"
                className="min-h-[44px] inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <ChevronLeft className="size-3.5" />
                <span>{bn.organizerHeader.backToTournaments}</span>
              </Link>
            </div>

            {/* Center: 6 Navigation Tabs */}
            <nav
              aria-label={bn.tournament.title}
              className="flex items-center justify-center gap-1 min-w-0"
            >
              {renderTabButtons("desktop")}
            </nav>

            {/* Right: Organizer Profile Menu */}
            <OrganizerProfileMenu user={organizerUser} />
          </div>

          {/* Mobile (< lg, including 360px): Two clean stacked tiers */}
          <div className="lg:hidden">
            {/* Tier 1: Brand + Back + Profile */}
            <div className="h-14 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Link
                  href="/organizer"
                  className="min-h-[44px] inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white shrink-0 pr-1"
                  aria-label={bn.organizerHeader.backToTournaments}
                >
                  <ChevronLeft className="size-4 shrink-0" />
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-600 text-white shrink-0">
                    <Trophy className="size-3" />
                  </span>
                  <span className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 tracking-tight">
                    {bn.app.name}
                  </span>
                </Link>
              </div>

              <OrganizerProfileMenu user={organizerUser} />
            </div>

            {/* Tier 2: Horizontally scrollable tab strip */}
            <nav
              aria-label={bn.tournament.title}
              className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-2.5"
            >
              {renderTabButtons("mobile")}
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content Area: Summary Card + Active Tab Panel */}
      <div className="container mx-auto px-4 py-6 space-y-6">
        {tournamentSummary}

        {/* Tab Panels */}
        {activeTab === "LIVE" ? (
          <LiveMatchCenterPanel
            tournamentId={tournamentId}
            tournamentName={tournamentName}
            isOwner={isOwner}
            isActive={activeTab === "LIVE"}
            matches={allMatches}
            onSwitchToFixtures={() => setActiveTab("FIXTURES")}
          />
        ) : activeTab === "FIXTURES" ? (
          <FixturesDashboard
            tournamentId={tournamentId}
            tournamentName={tournamentName}
            isOwner={isOwner}
            initialRounds={initialRounds}
            advancingTeams={advancingTeams}
            eliminatedTeams={eliminatedTeams}
            approvedTeams={approvedTeams}
          />
        ) : activeTab === "POINTS_TABLE" && groupsData ? (
          <GroupsDashboard
            tournamentId={tournamentId}
            tournamentName={tournamentName}
            initialData={groupsData}
            approvedTeams={approvedTeams as unknown as ApprovedTeamItem[]}
          />
        ) : activeTab === "TEAMS" ? (
          <TeamsDashboard
            tournamentId={tournamentId}
            tournamentName={tournamentName}
            playersPerTeam={playersPerTeam}
            initialTeams={teams}
          />
        ) : activeTab === "SETTINGS" && tournamentSettings ? (
          <TournamentSettingsPanel
            tournament={tournamentSettings}
            isOwner={isOwner}
          />
        ) : (
          <LeaderboardView
            leaderboards={leaderboards}
            tournamentName={tournamentName}
          />
        )}
      </div>
    </div>
  );
}

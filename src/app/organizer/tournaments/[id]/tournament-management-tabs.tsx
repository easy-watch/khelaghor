"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { formatDigits } from "@/lib/i18n/config";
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
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { HeaderCricketBackdrop } from "@/components/public/header-cricket-backdrop";
import {
  Trophy,
  Users,
  Award,
  Table2,
  Settings,
  Radio,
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
  const dict = useDict();
  const locale = useLocale();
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
          <span>{dict.organizerHeader.tabFixtures}</span>
          <span className={badgeCls(activeTab === "FIXTURES")}>
            {formatDigits(totalMatches, locale)}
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
          <span>{dict.liveCenter.tabTitle}</span>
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
              {formatDigits(liveMatchCount, locale)}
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
            <span>{dict.pointsTable.tabPointsTable}</span>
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
          <span>{dict.organizerHeader.tabTeams}</span>
          <span className={badgeCls(activeTab === "TEAMS")}>
            {formatDigits(approvedTeams.length, locale)}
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
          <span>{dict.leaderboard.tabLeaderboard}</span>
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
            <span>{dict.organizerHeader.tabSettings}</span>
          </button>
        )}
      </>
    );
  };

  return (
    <div className="min-h-screen">
      {/* Unified Sticky Top Header */}
      <header className="sticky top-0 z-30 relative bg-emerald-950 text-white border-b border-emerald-800/60 shadow-sm">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <HeaderCricketBackdrop />
        </div>
        <div className="relative z-10 container mx-auto px-4">
          {/* Desktop (lg+): Single crisp row */}
          <div className="hidden lg:flex items-center justify-between gap-3 h-16">
            {/* Left: Brand Mark */}
            <Link
              href="/organizer"
              aria-label={dict.organizerHeader.myTournaments}
              className="min-h-[44px] inline-flex items-center gap-2 text-sm font-extrabold text-white hover:text-amber-300 tracking-tight shrink-0"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <Trophy className="size-3.5" />
              </span>
              <span>{dict.app.name}</span>
            </Link>

            {/* Center: 6 Navigation Tabs */}
            <nav
              aria-label={dict.tournament.title}
              className="flex items-center justify-center gap-1 min-w-0"
            >
              {renderTabButtons("desktop")}
            </nav>

            {/* Right: Language Toggle & Organizer Profile Menu */}
            <div className="flex items-center gap-2 shrink-0">
              <LanguageToggle />
              <OrganizerProfileMenu user={organizerUser} />
            </div>
          </div>

          {/* Mobile (< lg, including 360px): Two clean stacked tiers */}
          <div className="lg:hidden">
            {/* Tier 1: Brand + Language Toggle + Profile */}
            <div className="h-14 flex items-center justify-between gap-2">
              <Link
                href="/organizer"
                aria-label={dict.organizerHeader.myTournaments}
                className="min-h-[44px] inline-flex items-center gap-2 text-sm font-extrabold text-white hover:text-amber-300 tracking-tight shrink-0"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-600 text-white shrink-0">
                  <Trophy className="size-3" />
                </span>
                <span>{dict.app.name}</span>
              </Link>

              <div className="flex items-center gap-1.5 shrink-0">
                <LanguageToggle />
                <OrganizerProfileMenu user={organizerUser} />
              </div>
            </div>

            {/* Tier 2: Horizontally scrollable tab strip */}
            <nav
              aria-label={dict.tournament.title}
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

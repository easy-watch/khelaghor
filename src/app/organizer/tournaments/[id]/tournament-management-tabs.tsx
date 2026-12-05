"use client";

import React, { useState } from "react";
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

  const renderTabButtons = () => {
    const baseBtn =
      "min-h-[44px] shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer";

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
      <nav
        aria-label={dict.tournament.title}
        className="sticky top-14 z-20 border-b border-border bg-background/95 shadow-xs backdrop-blur"
      >
        <div className="container mx-auto flex min-h-14 items-center gap-1 overflow-x-auto px-4 scrollbar-none">
          {renderTabButtons()}
        </div>
      </nav>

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

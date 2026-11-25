"use client";

import React, { useState } from "react";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
import { TeamsDashboard, TeamItem } from "./teams-dashboard";
import {
  FixturesDashboard,
  RoundGroup,
  FixtureMatch,
} from "./fixtures-dashboard";
import { LeaderboardView } from "@/components/leaderboard/leaderboard-view";
import { TournamentLeaderboards } from "@/lib/leaderboard/leaderboard-service";
import { Trophy, Users, Award, Table2, Settings } from "lucide-react";
import {
  GroupsDashboard,
  GroupsDashboardData,
  ApprovedTeamItem,
} from "./groups-dashboard";
import {
  TournamentSettingsPanel,
  TournamentSettingsInitialData,
} from "./tournament-settings-panel";

interface TournamentManagementTabsProps {
  tournamentId: string;
  tournamentName: string;
  tournamentFormat: string;
  playersPerTeam: number;
  isOwner?: boolean;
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

  // If there are matches already created, default to fixtures tab, else teams
  const [activeTab, setActiveTab] = useState<
    "FIXTURES" | "POINTS_TABLE" | "TEAMS" | "LEADERBOARDS" | "SETTINGS"
  >(
    isGroupFormat && groupsData && groupsData.groups.length > 0
      ? "POINTS_TABLE"
      : initialRounds.length > 0
      ? "FIXTURES"
      : "TEAMS"
  );

  const totalMatches = initialRounds.reduce(
    (acc: number, r: { matches: FixtureMatch[] }) => acc + r.matches.length,
    0
  );

  return (
    <div className="space-y-6">
      {/* Top Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveTab("FIXTURES")}
          className={`min-h-[44px] shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === "FIXTURES"
              ? "bg-emerald-600 text-white font-bold shadow-xs"
              : "bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          }`}
        >
          <Trophy className="size-4" />
          <span>{bn.fixtures.tabFixtures}</span>
          <span
            className={`text-xs px-2 py-0.5 rounded-full font-bold ${
              activeTab === "FIXTURES"
                ? "bg-emerald-700 text-white"
                : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
            }`}
          >
            {toBengaliDigits(totalMatches)}
          </span>
        </button>

        {isGroupFormat && (
          <button
            type="button"
            onClick={() => setActiveTab("POINTS_TABLE")}
            className={`min-h-[44px] shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === "POINTS_TABLE"
                ? "bg-emerald-600 text-white font-bold shadow-xs"
                : "bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            <Table2 className="size-4" />
            <span>{bn.pointsTable.tabPointsTable}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab("TEAMS")}
          className={`min-h-[44px] shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === "TEAMS"
              ? "bg-emerald-600 text-white font-bold shadow-xs"
              : "bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          }`}
        >
          <Users className="size-4" />
          <span>{bn.fixtures.tabTeams}</span>
          <span
            className={`text-xs px-2 py-0.5 rounded-full font-bold ${
              activeTab === "TEAMS"
                ? "bg-emerald-700 text-white"
                : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
            }`}
          >
            {toBengaliDigits(approvedTeams.length)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("LEADERBOARDS")}
          className={`min-h-[44px] shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === "LEADERBOARDS"
              ? "bg-emerald-600 text-white font-bold shadow-xs"
              : "bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          }`}
        >
          <Award className="size-4" />
          <span>{bn.leaderboard.tabLeaderboard}</span>
        </button>

        {isOwner && tournamentSettings && (
          <button
            type="button"
            onClick={() => setActiveTab("SETTINGS")}
            className={`min-h-[44px] shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === "SETTINGS"
                ? "bg-emerald-600 text-white font-bold shadow-xs"
                : "bg-slate-100 text-slate-700 hover:text-slate-900 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            }`}
          >
            <Settings className="size-4" />
            <span>সেটিংস</span>
          </button>
        )}
      </div>

      {/* Tab Panels */}
      {activeTab === "FIXTURES" ? (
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
  );
}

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
import { Trophy, Users, Award, Table2 } from "lucide-react";
import {
  GroupsDashboard,
  GroupsDashboardData,
  ApprovedTeamItem,
} from "./groups-dashboard";

interface TournamentManagementTabsProps {
  tournamentId: string;
  tournamentName: string;
  tournamentFormat: string;
  playersPerTeam: number;
  isOwner?: boolean;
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
    "FIXTURES" | "POINTS_TABLE" | "TEAMS" | "LEADERBOARDS"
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
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("FIXTURES")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
            activeTab === "FIXTURES"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80"
          }`}
        >
          <Trophy className="size-4" />
          <span>{bn.fixtures.tabFixtures}</span>
          <span
            className={`text-xs px-1.5 py-0.2 rounded-full ${
              activeTab === "FIXTURES"
                ? "bg-emerald-700 text-white"
                : "bg-slate-200 text-slate-700"
            }`}
          >
            {toBengaliDigits(totalMatches)}
          </span>
        </button>

        {isGroupFormat && (
          <button
            type="button"
            onClick={() => setActiveTab("POINTS_TABLE")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
              activeTab === "POINTS_TABLE"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80"
            }`}
          >
            <Table2 className="size-4" />
            <span>{bn.pointsTable.tabPointsTable}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab("TEAMS")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
            activeTab === "TEAMS"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80"
          }`}
        >
          <Users className="size-4" />
          <span>{bn.fixtures.tabTeams}</span>
          <span
            className={`text-xs px-1.5 py-0.2 rounded-full ${
              activeTab === "TEAMS"
                ? "bg-emerald-700 text-white"
                : "bg-slate-200 text-slate-700"
            }`}
          >
            {toBengaliDigits(approvedTeams.length)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("LEADERBOARDS")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-colors ${
            activeTab === "LEADERBOARDS"
              ? "bg-emerald-600 text-white shadow-xs"
              : "bg-muted text-muted-foreground hover:text-foreground hover:bg-muted/80"
          }`}
        >
          <Award className="size-4" />
          <span>{bn.leaderboard.tabLeaderboard}</span>
        </button>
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
      ) : (
        <LeaderboardView
          leaderboards={leaderboards}
          tournamentName={tournamentName}
        />
      )}
    </div>
  );
}

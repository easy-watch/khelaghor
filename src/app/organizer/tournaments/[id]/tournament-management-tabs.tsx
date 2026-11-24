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
import { Trophy, Users, Award } from "lucide-react";

interface TournamentManagementTabsProps {
  tournamentId: string;
  tournamentName: string;
  playersPerTeam: number;
  teams: TeamItem[];
  initialRounds: RoundGroup[];
  advancingTeams: { id: string; name: string; shortName: string }[];
  eliminatedTeams: { id: string; name: string; shortName: string }[];
  approvedTeams: {
    id: string;
    name: string;
    shortName: string;
    registrationOrder?: number | null;
  }[];
  leaderboards: TournamentLeaderboards;
}

export function TournamentManagementTabs({
  tournamentId,
  tournamentName,
  playersPerTeam,
  teams,
  initialRounds,
  advancingTeams,
  eliminatedTeams,
  approvedTeams,
  leaderboards,
}: TournamentManagementTabsProps) {
  // If there are matches already created, default to fixtures tab, else teams
  const [activeTab, setActiveTab] = useState<"FIXTURES" | "TEAMS" | "LEADERBOARDS">(
    initialRounds.length > 0 ? "FIXTURES" : "TEAMS"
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
          initialRounds={initialRounds}
          advancingTeams={advancingTeams}
          eliminatedTeams={eliminatedTeams}
          approvedTeams={approvedTeams}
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

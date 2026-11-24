"use client";

import React, { useState } from "react";
import { bn } from "@/lib/i18n/bn";
import { GroupPointsTable, TeamStanding } from "@/lib/cricket/points-table";
import { toBengaliDigits } from "@/lib/format/bangla";
import { Trophy, Info, Sparkles } from "lucide-react";
import { ShareCardModal } from "@/components/cards/share-card-modal";

interface PointsTableViewProps {
  groups: GroupPointsTable[];
  tournamentName?: string;
  showKnockoutIndicator?: boolean;
}

export function PointsTableView({
  groups,
  tournamentName,
  showKnockoutIndicator = true,
}: PointsTableViewProps) {
  // If multiple groups, allow filtering or viewing all
  const [selectedGroup, setSelectedGroup] = useState<string>("ALL");
  const [cardModalGroup, setCardModalGroup] = useState<GroupPointsTable | null>(null);

  if (!groups || groups.length === 0) {
    return (
      <div className="bg-card border border-border rounded-xl p-8 text-center space-y-3">
        <div className="size-12 rounded-full bg-muted flex items-center justify-center mx-auto text-muted-foreground">
          <Trophy className="size-6" />
        </div>
        <h3 className="font-bold text-base text-foreground">
          {bn.pointsTable.title}
        </h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          এখনও কোনো দল গ্রুপে যুক্ত হয়নি বা পয়েন্ট টেবিল তৈরি হয়নি।
        </p>
      </div>
    );
  }

  const hasMultipleGroups = groups.length > 1;
  const displayedGroups =
    selectedGroup === "ALL"
      ? groups
      : groups.filter((g) => g.groupName === selectedGroup);

  return (
    <div className="space-y-6">
      {/* Group Selector Tabs if more than 1 group */}
      {hasMultipleGroups && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedGroup("ALL")}
            className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all shrink-0 ${
              selectedGroup === "ALL"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted/70 text-muted-foreground hover:bg-muted"
            }`}
          >
            সকল গ্রুপ
          </button>
          {groups.map((group) => (
            <button
              key={group.groupName}
              type="button"
              onClick={() => setSelectedGroup(group.groupName)}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all shrink-0 ${
                selectedGroup === group.groupName
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-muted/70 text-muted-foreground hover:bg-muted"
              }`}
            >
              {group.formattedGroupName}
            </button>
          ))}
        </div>
      )}

      {/* Groups Display */}
      {displayedGroups.map((group) => (
        <div
          key={group.groupName}
          className="bg-card border border-border rounded-xl overflow-hidden shadow-xs"
        >
          {/* Group Header */}
          <div className="px-4 py-3 bg-muted/40 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-emerald-500" />
              <h3 className="font-bold text-sm sm:text-base text-foreground">
                {group.formattedGroupName}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCardModalGroup(group)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 transition-colors"
                title="পয়েন্টস টেবিল কার্ড ডাউনলোড বা শেয়ার করুন"
              >
                <Sparkles className="size-3 text-emerald-600 dark:text-emerald-400" />
                <span>{bn.pointsTable.pointsCardBtn || "পয়েন্টস কার্ড"}</span>
              </button>
              {showKnockoutIndicator && group.standings.length >= 2 && (
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full hidden sm:inline-block">
                  শীর্ষ ২ দল সেমিফাইনালে
                </span>
              )}
            </div>
          </div>

          {/* Table Container */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-muted/20 text-muted-foreground text-[11px] uppercase tracking-wider border-b border-border font-semibold">
                <tr>
                  <th className="py-2.5 pl-3 pr-1 w-8 text-center">
                    {bn.pointsTable.position}
                  </th>
                  <th className="py-2.5 px-2">{bn.pointsTable.team}</th>
                  <th className="py-2.5 px-2 text-center" title="ম্যাচ">
                    ম্যাচ
                  </th>
                  <th className="py-2.5 px-2 text-center" title="জয়">
                    জয়
                  </th>
                  <th className="py-2.5 px-2 text-center" title="হার">
                    হার
                  </th>
                  <th
                    className="py-2.5 px-2 text-center hidden xs:table-cell"
                    title="টাই / পরিত্যক্ত"
                  >
                    টাই/প
                  </th>
                  <th
                    className="py-2.5 px-2 text-center font-bold text-foreground"
                    title="পয়েন্ট"
                  >
                    পয়েন্ট
                  </th>
                  <th className="py-2.5 pr-3 pl-2 text-right font-bold" title="Net Run Rate">
                    NRR
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {group.standings.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-6 text-center text-xs text-muted-foreground"
                    >
                      এই গ্রুপে এখনো কোনো দল নেই
                    </td>
                  </tr>
                ) : (
                  group.standings.map((team, idx) => {
                    const isQualified = showKnockoutIndicator && idx < 2;
                    return (
                      <StandingRow
                        key={team.teamId}
                        team={team}
                        index={idx}
                        isQualified={isQualified}
                      />
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Group Footer Note */}
          <div className="px-4 py-2.5 bg-muted/10 border-t border-border flex flex-wrap items-center justify-between text-[11px] text-muted-foreground gap-2">
            <div className="flex items-center gap-1.5">
              <Info className="size-3.5 text-muted-foreground shrink-0" />
              <span>{bn.pointsTable.allOutRuleNotice}</span>
            </div>
            {showKnockoutIndicator && (
              <div className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500 inline-block" />
                <span>উত্তীর্ণ জোন (শীর্ষ ২ দল)</span>
              </div>
            )}
          </div>
        </div>
      ))}

      {/* Share Card Modal for Points Table */}
      {cardModalGroup && (
        <ShareCardModal
          isOpen={Boolean(cardModalGroup)}
          onClose={() => setCardModalGroup(null)}
          defaultType="POINTS_TABLE"
          tournamentSlug={tournamentName}
          pointsTableData={{
            tournamentName: tournamentName || "টুর্নামেন্ট",
            groupName: cardModalGroup.formattedGroupName,
            standings: cardModalGroup.standings.map((s, idx) => ({
              rank: idx + 1,
              teamName: s.teamName,
              played: s.played,
              won: s.won,
              lost: s.lost,
              points: s.points,
              nrr: s.formattedNrr,
            })),
          }}
        />
      )}
    </div>
  );
}

function StandingRow({
  team,
  index,
  isQualified,
}: {
  team: TeamStanding;
  index: number;
  isQualified: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const position = toBengaliDigits(index + 1);

  return (
    <>
      <tr
        onClick={() => setExpanded(!expanded)}
        className={`hover:bg-muted/40 cursor-pointer transition-colors ${
          isQualified ? "bg-emerald-500/[0.03]" : ""
        }`}
      >
        {/* Position / Rank */}
        <td className="py-3 pl-3 pr-1 text-center font-semibold">
          <div className="flex items-center justify-center gap-1">
            {isQualified && (
              <span className="w-1 h-3.5 rounded-full bg-emerald-500 -ml-1.5 shrink-0" />
            )}
            <span
              className={
                isQualified
                  ? "text-emerald-600 dark:text-emerald-400 font-bold"
                  : "text-muted-foreground"
              }
            >
              {position}
            </span>
          </div>
        </td>

        {/* Team Name */}
        <td className="py-3 px-2">
          <div className="flex items-center gap-2 min-w-0">
            {team.themeColor && (
              <span
                className="size-2.5 rounded-full shrink-0"
                style={{ backgroundColor: team.themeColor }}
              />
            )}
            <div className="min-w-0">
              <div className="font-bold text-foreground truncate max-w-[120px] sm:max-w-[200px]">
                {team.teamName}
              </div>
              <div className="text-[10px] text-muted-foreground">
                {team.shortName}
              </div>
            </div>
          </div>
        </td>

        {/* Matches Played */}
        <td className="py-3 px-2 text-center text-muted-foreground font-medium">
          {toBengaliDigits(team.played)}
        </td>

        {/* Won */}
        <td className="py-3 px-2 text-center text-emerald-600 dark:text-emerald-400 font-semibold">
          {toBengaliDigits(team.won)}
        </td>

        {/* Lost */}
        <td className="py-3 px-2 text-center text-rose-600 dark:text-rose-400 font-medium">
          {toBengaliDigits(team.lost)}
        </td>

        {/* Tied / NR */}
        <td className="py-3 px-2 text-center text-muted-foreground hidden xs:table-cell">
          {toBengaliDigits(team.tied + team.noResult)}
        </td>

        {/* Total Points */}
        <td className="py-3 px-2 text-center font-extrabold text-foreground text-sm">
          {toBengaliDigits(team.points)}
        </td>

        {/* NRR */}
        <td className="py-3 pr-3 pl-2 text-right font-mono text-[11px] sm:text-xs">
          <span
            className={`font-semibold ${
              team.nrr > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : team.nrr < 0
                ? "text-rose-600 dark:text-rose-400"
                : "text-muted-foreground"
            }`}
          >
            {team.formattedNrr}
          </span>
        </td>
      </tr>

      {/* Expandable NRR Breakdown Row */}
      {expanded && (
        <tr className="bg-muted/30 text-[11px] text-muted-foreground">
          <td colSpan={8} className="px-4 py-2 border-b border-border/50">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              <div>
                <span className="font-semibold text-foreground">পক্ষ: </span>
                <span>
                  {toBengaliDigits(team.runsFor)} রান /{" "}
                  {toBengaliDigits(team.oversForFormatted)} ওভার (রান রেট:{" "}
                  {toBengaliDigits(team.runRateFor.toFixed(2))})
                </span>
              </div>
              <div>
                <span className="font-semibold text-foreground">বিপক্ষ: </span>
                <span>
                  {toBengaliDigits(team.runsAgainst)} রান /{" "}
                  {toBengaliDigits(team.oversAgainstFormatted)} ওভার (রান রেট:{" "}
                  {toBengaliDigits(team.runRateAgainst.toFixed(2))})
                </span>
              </div>
              {team.pointsAdjustment !== 0 && (
                <div>
                  <span className="font-semibold text-foreground">পয়েন্ট সমন্বয়: </span>
                  <span>{toBengaliDigits(team.pointsAdjustment ?? 0)}</span>
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

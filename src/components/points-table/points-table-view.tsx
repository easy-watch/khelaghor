"use client";

import React, { useState } from "react";
import { GroupPointsTable, TeamStanding } from "@/lib/cricket/points-table";
import { formatDigits } from "@/lib/i18n/config";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { Trophy, Sparkles } from "lucide-react";
import { ShareCardModal } from "@/components/cards/share-card-modal";
import { InfoHint } from "@/components/ui/info-hint";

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
  const dict = useDict();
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
          {dict.pointsTable.title}
        </h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          {dict.common.empty}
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
            className={`px-3.5 py-2 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 ${
              selectedGroup === "ALL"
                ? "bg-emerald-600 text-white shadow-xs font-bold"
                : "bg-slate-100 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            সকল গ্রুপ
          </button>
          {groups.map((group) => (
            <button
              key={group.groupName}
              type="button"
              onClick={() => setSelectedGroup(group.groupName)}
              className={`px-3.5 py-2 min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition-all shrink-0 ${
                selectedGroup === group.groupName
                  ? "bg-emerald-600 text-white shadow-xs font-bold"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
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
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs"
        >
          {/* Group Header */}
          <div className="px-4 py-3.5 bg-slate-50/70 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
              <h3 className="font-bold text-sm sm:text-base text-foreground truncate">
                {group.formattedGroupName}
              </h3>
              <InfoHint
                label="এনআরআর ও টাইব্রেকার নিয়ম"
                content={
                  <div className="space-y-1.5 text-xs">
                    <p className="font-semibold text-emerald-400">টাইব্রেকার ও নিয়মাবলী:</p>
                    <p>• {dict.pointsTable.allOutRuleNotice}</p>
                    <p>• সমান পয়েন্টে নেট রান রেট (NRR) অনুযায়ী অবস্থান নির্ধারিত হবে।</p>
                    {showKnockoutIndicator && (
                      <p>• প্রতিটি গ্রুপ থেকে শীর্ষ ২ দল পরবর্তী পর্বে উন্নীত হবে।</p>
                    )}
                  </div>
                }
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCardModalGroup(group)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-500/20 hover:bg-emerald-100 transition-colors min-h-[36px]"
                title="পয়েন্টস টেবিল কার্ড ডাউনলোড বা শেয়ার করুন"
              >
                <Sparkles className="size-3 text-emerald-600 dark:text-emerald-400" />
                <span>{dict.pointsTable.pointsCardBtn || "পয়েন্টস কার্ড"}</span>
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
              <thead className="bg-slate-50/50 dark:bg-slate-800/40 text-muted-foreground text-[11px] uppercase tracking-wider border-b border-slate-200 dark:border-slate-800 font-semibold">
                <tr>
                  <th className="py-2.5 pl-3 pr-1 w-8 text-center">
                    {dict.pointsTable.position}
                  </th>
                  <th className="py-2.5 px-2">{dict.pointsTable.team}</th>
                  <th className="py-2.5 px-2 text-center" title={dict.pointsTable.played}>
                    {dict.pointsTable.played}
                  </th>
                  <th className="py-2.5 px-2 text-center" title={dict.pointsTable.won}>
                    {dict.pointsTable.won}
                  </th>
                  <th className="py-2.5 px-2 text-center" title={dict.pointsTable.lost}>
                    {dict.pointsTable.lost}
                  </th>
                  <th
                    className="py-2.5 px-2 text-center hidden xs:table-cell"
                    title={`${dict.pointsTable.tied} / ${dict.pointsTable.noResult}`}
                  >
                    {dict.pointsTable.tied}
                  </th>
                  <th
                    className="py-2.5 px-2 text-center font-bold text-foreground"
                    title={dict.pointsTable.points}
                  >
                    {dict.pointsTable.points}
                  </th>
                  <th className="py-2.5 pr-3 pl-2 text-right font-bold" title={dict.pointsTable.nrr}>
                    {dict.pointsTable.nrr}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
          {showKnockoutIndicator && group.standings.length >= 2 && (
            <div className="px-4 py-2 bg-slate-50/50 dark:bg-slate-900/30 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end text-[11px] text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500 inline-block" />
                <span>উত্তীর্ণ জোন (শীর্ষ ২ দল)</span>
              </div>
            </div>
          )}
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
  const locale = useLocale();
  const dict = useDict();
  const [expanded, setExpanded] = useState(false);
  const position = formatDigits(index + 1, locale);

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
          {formatDigits(team.played, locale)}
        </td>

        {/* Won */}
        <td className="py-3 px-2 text-center text-emerald-600 dark:text-emerald-400 font-semibold">
          {formatDigits(team.won, locale)}
        </td>

        {/* Lost */}
        <td className="py-3 px-2 text-center text-rose-600 dark:text-rose-400 font-medium">
          {formatDigits(team.lost, locale)}
        </td>

        {/* Tied / NR */}
        <td className="py-3 px-2 text-center text-muted-foreground hidden xs:table-cell">
          {formatDigits(team.tied + team.noResult, locale)}
        </td>

        {/* Total Points */}
        <td className="py-3 px-2 text-center font-extrabold text-foreground text-sm">
          {formatDigits(team.points, locale)}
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
            {formatDigits(team.formattedNrr, locale)}
          </span>
        </td>
      </tr>

      {/* Expandable NRR Breakdown Row */}
      {expanded && (
        <tr className="bg-muted/30 text-[11px] text-muted-foreground">
          <td colSpan={8} className="px-4 py-2 border-b border-border/50">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              <div>
                <span className="font-semibold text-foreground">
                  {dict.pointsTable.runRateFor}:{" "}
                </span>
                <span>
                  {formatDigits(team.runsFor, locale)} {dict.match.runsUnit} /{" "}
                  {formatDigits(team.oversForFormatted, locale)} {dict.match.oversUnit} (
                  {formatDigits(team.runRateFor.toFixed(2), locale)})
                </span>
              </div>
              <div>
                <span className="font-semibold text-foreground">
                  {dict.pointsTable.runRateAgainst}:{" "}
                </span>
                <span>
                  {formatDigits(team.runsAgainst, locale)} {dict.match.runsUnit} /{" "}
                  {formatDigits(team.oversAgainstFormatted, locale)} {dict.match.oversUnit} (
                  {formatDigits(team.runRateAgainst.toFixed(2), locale)})
                </span>
              </div>
              {team.pointsAdjustment !== 0 && (
                <div>
                  <span className="font-semibold text-foreground">
                    {dict.pointsTable.points}:{" "}
                  </span>
                  <span>{formatDigits(team.pointsAdjustment ?? 0, locale)}</span>
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

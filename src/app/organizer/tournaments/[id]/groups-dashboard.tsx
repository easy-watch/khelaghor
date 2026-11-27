"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { formatDigits } from "@/lib/i18n/config";
import { GroupPointsTable, PointsTableRules } from "@/lib/cricket/points-table";
import { PointsTableView } from "@/components/points-table/points-table-view";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { InfoHint } from "@/components/ui/info-hint";
import {
  Dices,
  CalendarPlus,
  ArrowRightCircle,
  AlertCircle,
  CheckCircle2,
  Settings2,
} from "lucide-react";

export interface GroupsDashboardData {
  rules: PointsTableRules;
  groups: GroupPointsTable[];
  totalApprovedTeams: number;
  totalGroupMatches: number;
  completedGroupMatches: number;
  hasKnockoutStarted: boolean;
  canAdvanceKnockout: boolean;
}

export interface ApprovedTeamItem {
  id: string;
  name: string;
  shortName: string;
  groupName?: string | null;
}

interface GroupsDashboardProps {
  tournamentId: string;
  tournamentName: string;
  initialData: GroupsDashboardData;
  approvedTeams: ApprovedTeamItem[];
}

export function GroupsDashboard({
  tournamentId,
  tournamentName,
  initialData,
  approvedTeams,
}: GroupsDashboardProps) {
  const router = useRouter();
  const dict = useDict();
  const locale = useLocale();
  const [data, setData] = useState<GroupsDashboardData>(initialData);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Auto-draw modal state
  const [showAutoDrawModal, setShowAutoDrawModal] = useState(false);
  const [autoDrawCount, setAutoDrawCount] = useState<number>(2);
  const [autoDrawMode, setAutoDrawMode] = useState<"BALANCED" | "RANDOM" | "REGISTRATION_ORDER">("BALANCED");

  // Manual assignment state
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualAssignments, setManualAssignments] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    approvedTeams.forEach((t) => {
      init[t.id] = t.groupName || "A";
    });
    return init;
  });

  const clearMessages = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const refreshData = async () => {
    try {
      const res = await fetch(`/api/tournaments/${tournamentId}/points-table`);
      const result = await res.json();
      if (res.ok && result.success) {
        setData({
          rules: result.rules,
          groups: result.groups,
          totalApprovedTeams: result.totalApprovedTeams,
          totalGroupMatches: result.totalGroupMatches,
          completedGroupMatches: result.completedGroupMatches,
          hasKnockoutStarted: result.hasKnockoutStarted,
          canAdvanceKnockout: result.canAdvanceKnockout,
        });
      }
    } catch (e) {
      console.error("Failed to refresh points table:", e);
    }
    router.refresh();
  };

  const handleAutoDraw = async () => {
    clearMessages();
    setLoading(true);
    try {
      const res = await fetch(`/api/tournaments/${tournamentId}/groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "AUTO_DRAW",
          groupCount: autoDrawCount,
          mode: autoDrawMode,
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || dict.common.error);
      }
      setSuccessMsg(result.message || dict.pointsTable.groupDrawSuccess);
      setShowAutoDrawModal(false);
      await refreshData();
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : dict.common.error);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveManualAssignments = async () => {
    clearMessages();
    setLoading(true);
    try {
      const assignments = Object.entries(manualAssignments).map(([teamId, groupName]) => ({
        teamId,
        groupName,
      }));
      const res = await fetch(`/api/tournaments/${tournamentId}/groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ASSIGN",
          assignments,
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || dict.common.error);
      }
      setSuccessMsg(dict.pointsTable.groupsSavedSuccess);
      setShowManualModal(false);
      await refreshData();
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : dict.common.error);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateFixtures = async () => {
    if (
      data.totalGroupMatches > 0 &&
      !confirm(dict.groups.replaceFixturesConfirm)
    ) {
      return;
    }

    clearMessages();
    setLoading(true);
    try {
      const res = await fetch(`/api/tournaments/${tournamentId}/groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "GENERATE_FIXTURES" }),
      });
      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || dict.common.error);
      }
      setSuccessMsg(result.message || dict.groups.fixturesCreatedToast);
      await refreshData();
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : dict.common.error);
    } finally {
      setLoading(false);
    }
  };

  const handleSeedKnockouts = async () => {
    if (!confirm(dict.groups.semifinalConfirm)) {
      return;
    }

    clearMessages();
    setLoading(true);
    try {
      const res = await fetch(`/api/tournaments/${tournamentId}/groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SEED_KNOCKOUT" }),
      });
      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || dict.common.error);
      }
      setSuccessMsg(result.message || dict.pointsTable.crossKnockoutSuccess);
      await refreshData();
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : dict.common.error);
    } finally {
      setLoading(false);
    }
  };

  const allGroupMatchesCompleted =
    data.totalGroupMatches > 0 &&
    data.completedGroupMatches === data.totalGroupMatches;

  return (
    <div className="space-y-6">
      {/* Alert Banners */}
      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-400">
          <AlertCircle className="size-4 shrink-0" />
          <span className="flex-1">{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="size-4 shrink-0" />
          <span className="flex-1">{successMsg}</span>
        </div>
      )}

      {/* Control Toolbar Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-base sm:text-lg text-slate-900 dark:text-white">
                {dict.groups.title}
              </h2>
              <InfoHint
                content={dict.groups.infoContent}
                label={dict.groups.infoLabel}
              />
              <Badge variant="outline" className="text-xs">
                {formatDigits(approvedTeams.length, locale)} {dict.groups.approvedTeamsBadge}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {data.totalGroupMatches === 0
                ? dict.pointsTable.groupDrawNotice
                : dict.groups.groupMatchesProgress(
                    formatDigits(data.completedGroupMatches, locale),
                    formatDigits(data.totalGroupMatches, locale)
                  )}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {!data.hasKnockoutStarted && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowAutoDrawModal(true)}
                  disabled={loading || approvedTeams.length < 4}
                  className="min-h-[44px] text-xs gap-1.5 rounded-xl border-slate-200 dark:border-slate-700"
                >
                  <Dices className="size-3.5 text-emerald-600" />
                  <span>{dict.pointsTable.autoGroupDraw}</span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowManualModal(true)}
                  disabled={loading || approvedTeams.length === 0}
                  className="min-h-[44px] text-xs gap-1.5 rounded-xl border-slate-200 dark:border-slate-700"
                >
                  <Settings2 className="size-3.5" />
                  <span>{dict.pointsTable.manualGroupAssignment}</span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleGenerateFixtures}
                  disabled={loading || approvedTeams.length < 4}
                  className="min-h-[44px] text-xs gap-1.5 rounded-xl border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400"
                >
                  <CalendarPlus className="size-3.5" />
                  <span>{dict.pointsTable.generateGroupFixtures}</span>
                </Button>
              </>
            )}

            {/* Cross Knockout Advance Button */}
            {data.canAdvanceKnockout && !data.hasKnockoutStarted && (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSeedKnockouts}
                  disabled={loading}
                  className="min-h-[44px] text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs rounded-xl px-4 font-medium"
                >
                  <ArrowRightCircle className="size-4" />
                  <span>{dict.pointsTable.advanceCrossKnockout}</span>
                </Button>
                <InfoHint
                  content={dict.groups.crossKnockoutContent}
                  label={dict.groups.crossKnockoutLabel}
                />
              </div>
            )}

            {data.hasKnockoutStarted && (
              <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs py-1.5 px-3 rounded-xl font-medium">
                {dict.groups.semifinalsScheduled}
              </Badge>
            )}
          </div>
        </div>

        {/* Status Tracker */}
        {data.totalGroupMatches > 0 && !data.hasKnockoutStarted && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-amber-500" />
              <span className="text-muted-foreground">
                {dict.groups.groupStageOngoing} (
                {allGroupMatchesCompleted
                  ? dict.groups.allMatchesDoneHint
                  : dict.groups.liveTableHint}
                )
              </span>
            </div>
            {allGroupMatchesCompleted && (
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {dict.groups.topTeamsIdentified}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Main Points Table View Component */}
      <PointsTableView
        groups={data.groups}
        tournamentName={tournamentName}
        showKnockoutIndicator={true}
      />

      {/* Auto-Draw Modal */}
      {showAutoDrawModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Dices className="size-5 text-emerald-600" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {dict.pointsTable.autoGroupDraw}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAutoDrawModal(false)}
                className="text-muted-foreground hover:text-foreground text-sm font-semibold p-2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 text-xs sm:text-sm">
              <div>
                <label className="font-semibold text-foreground block mb-1.5">
                  {dict.groups.selectGroupCount}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAutoDrawCount(2)}
                    className={`p-2.5 min-h-[44px] rounded-xl border text-center font-medium transition-all ${
                      autoDrawCount === 2
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : "bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-muted-foreground hover:bg-slate-100"
                    }`}
                  >
                    {dict.groups.twoGroups}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoDrawCount(4)}
                    disabled={approvedTeams.length < 8}
                    className={`p-2.5 min-h-[44px] rounded-xl border text-center font-medium transition-all ${
                      autoDrawCount === 4
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                        : "bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-muted-foreground hover:bg-slate-100"
                    } ${approvedTeams.length < 8 ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    {dict.groups.fourGroups}
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <label className="font-semibold text-foreground">
                    {dict.groups.drawMethodTitle}
                  </label>
                  <InfoHint
                    content={dict.groups.drawMethodContent}
                    label={dict.groups.drawMethodLabel}
                  />
                </div>
                <div className="space-y-2">
                  <label
                    onClick={() => setAutoDrawMode("BALANCED")}
                    className={`flex items-center gap-3 p-3 min-h-[44px] rounded-xl border cursor-pointer transition-colors ${
                      autoDrawMode === "BALANCED"
                        ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-600 text-foreground font-semibold"
                        : "bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-muted-foreground hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <input
                      type="radio"
                      name="drawMode"
                      checked={autoDrawMode === "BALANCED"}
                      onChange={() => setAutoDrawMode("BALANCED")}
                      className="accent-emerald-600 size-4"
                    />
                    <div>
                      <div className="text-xs sm:text-sm font-semibold">{dict.groups.snakeDraw}</div>
                      <div className="text-[11px] text-muted-foreground font-normal">
                        {dict.groups.snakeDrawDesc}
                      </div>
                    </div>
                  </label>

                  <label
                    onClick={() => setAutoDrawMode("RANDOM")}
                    className={`flex items-center gap-3 p-3 min-h-[44px] rounded-xl border cursor-pointer transition-colors ${
                      autoDrawMode === "RANDOM"
                        ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-600 text-foreground font-semibold"
                        : "bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-muted-foreground hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <input
                      type="radio"
                      name="drawMode"
                      checked={autoDrawMode === "RANDOM"}
                      onChange={() => setAutoDrawMode("RANDOM")}
                      className="accent-emerald-600 size-4"
                    />
                    <div>
                      <div className="text-xs sm:text-sm font-semibold">{dict.groups.lotteryDraw}</div>
                      <div className="text-[11px] text-muted-foreground font-normal">
                        {dict.groups.lotteryDrawDesc}
                      </div>
                    </div>
                  </label>

                  <label
                    onClick={() => setAutoDrawMode("REGISTRATION_ORDER")}
                    className={`flex items-center gap-3 p-3 min-h-[44px] rounded-xl border cursor-pointer transition-colors ${
                      autoDrawMode === "REGISTRATION_ORDER"
                        ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-600 text-foreground font-semibold"
                        : "bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-muted-foreground hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <input
                      type="radio"
                      name="drawMode"
                      checked={autoDrawMode === "REGISTRATION_ORDER"}
                      onChange={() => setAutoDrawMode("REGISTRATION_ORDER")}
                      className="accent-emerald-600 size-4"
                    />
                    <div>
                      <div className="text-xs sm:text-sm font-semibold">{dict.groups.regOrderDraw}</div>
                      <div className="text-[11px] text-muted-foreground font-normal">
                        {dict.groups.regOrderDrawDesc}
                      </div>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowAutoDrawModal(false)}
                disabled={loading}
                className="min-h-[44px] rounded-xl px-4 text-xs border-slate-200 dark:border-slate-700"
              >
                {dict.common.cancel}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleAutoDraw}
                disabled={loading}
                className="min-h-[44px] rounded-xl px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs shadow-xs"
              >
                {loading ? dict.groups.drawing : dict.groups.confirmDraw}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Assignment Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 w-full max-w-lg max-h-[85vh] flex flex-col shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <Settings2 className="size-5 text-emerald-600" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {dict.pointsTable.manualGroupAssignment}
                </h3>
                <InfoHint
                  content={dict.groups.manualContent}
                  label={dict.groups.infoLabel}
                />
              </div>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="text-muted-foreground hover:text-foreground text-sm font-semibold p-2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-muted-foreground shrink-0">
              {dict.groups.selectGroupPrompt}
            </p>

            <div className="overflow-y-auto space-y-2 pr-1 flex-1">
              {approvedTeams.map((team) => (
                <div
                  key={team.id}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs sm:text-sm text-foreground truncate">
                      {team.name}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      {team.shortName}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {["A", "B", "C", "D"].map((grp) => (
                      <button
                        key={grp}
                        type="button"
                        onClick={() =>
                          setManualAssignments((prev) => ({
                            ...prev,
                            [team.id]: grp,
                          }))
                        }
                        className={`min-w-[40px] min-h-[40px] rounded-lg text-xs font-bold transition-all flex items-center justify-center cursor-pointer ${
                          manualAssignments[team.id] === grp
                            ? "bg-emerald-600 text-white shadow-xs"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                        }`}
                      >
                        {grp}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowManualModal(false)}
                disabled={loading}
                className="min-h-[44px] rounded-xl px-4 text-xs border-slate-200 dark:border-slate-700"
              >
                {dict.common.cancel}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveManualAssignments}
                disabled={loading}
                className="min-h-[44px] rounded-xl px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs shadow-xs"
              >
                {loading ? dict.groups.saving : dict.tournamentSettings.saveBtn}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

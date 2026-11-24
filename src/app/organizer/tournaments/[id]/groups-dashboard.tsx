"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
import { GroupPointsTable, PointsTableRules } from "@/lib/cricket/points-table";
import { PointsTableView } from "@/components/points-table/points-table-view";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
        throw new Error(result.error || bn.common.error);
      }
      setSuccessMsg(result.message || bn.pointsTable.groupDrawSuccess);
      setShowAutoDrawModal(false);
      await refreshData();
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : bn.common.error);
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
        throw new Error(result.error || bn.common.error);
      }
      setSuccessMsg(bn.pointsTable.groupsSavedSuccess);
      setShowManualModal(false);
      await refreshData();
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : bn.common.error);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateFixtures = async () => {
    if (
      data.totalGroupMatches > 0 &&
      !confirm("পূর্ববর্তী অপ্রচলিত গ্রুপ ফিক্সচার প্রতিস্থাপিত হবে। আপনি কি নিশ্চিত?")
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
        throw new Error(result.error || bn.common.error);
      }
      setSuccessMsg(result.message || "গ্রুপ ফিক্সচার সফলভাবে তৈরি হয়েছে!");
      await refreshData();
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : bn.common.error);
    } finally {
      setLoading(false);
    }
  };

  const handleSeedKnockouts = async () => {
    if (
      !confirm(
        "গ্রুপ A এর ১ম vs গ্রুপ B এর ২য় এবং গ্রুপ B এর ১ম vs গ্রুপ A এর ২য়—এই ভিত্তিতে সেমিফাইনাল ফিক্সচার তৈরি হবে। আপনি কি এগিয়ে যেতে চান?"
      )
    ) {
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
        throw new Error(result.error || bn.common.error);
      }
      setSuccessMsg(result.message || bn.pointsTable.crossKnockoutSuccess);
      await refreshData();
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : bn.common.error);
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
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-400">
          <AlertCircle className="size-4 shrink-0" />
          <span className="flex-1">{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="size-4 shrink-0" />
          <span className="flex-1">{successMsg}</span>
        </div>
      )}

      {/* Control Toolbar Card */}
      <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-base sm:text-lg text-foreground">
                গ্রুপ ব্যবস্থাপনা ও ড্র
              </h2>
              <Badge variant="outline" className="text-xs">
                {toBengaliDigits(approvedTeams.length)} দল অনুমোদিত
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {data.totalGroupMatches === 0
                ? bn.pointsTable.groupDrawNotice
                : `গ্রুপ ম্যাচ সম্পন্ন: ${toBengaliDigits(data.completedGroupMatches)} / ${toBengaliDigits(data.totalGroupMatches)}`}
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
                  className="text-xs gap-1.5"
                >
                  <Dices className="size-3.5 text-primary" />
                  <span>{bn.pointsTable.autoGroupDraw}</span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setShowManualModal(true)}
                  disabled={loading || approvedTeams.length === 0}
                  className="text-xs gap-1.5"
                >
                  <Settings2 className="size-3.5" />
                  <span>{bn.pointsTable.manualGroupAssignment}</span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleGenerateFixtures}
                  disabled={loading || approvedTeams.length < 4}
                  className="text-xs gap-1.5"
                >
                  <CalendarPlus className="size-3.5 text-emerald-600" />
                  <span>{bn.pointsTable.generateGroupFixtures}</span>
                </Button>
              </>
            )}

            {/* Cross Knockout Advance Button */}
            {data.canAdvanceKnockout && !data.hasKnockoutStarted && (
              <Button
                type="button"
                size="sm"
                onClick={handleSeedKnockouts}
                disabled={loading}
                className="text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
              >
                <ArrowRightCircle className="size-3.5" />
                <span>{bn.pointsTable.advanceCrossKnockout}</span>
              </Button>
            )}

            {data.hasKnockoutStarted && (
              <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs py-1 px-3">
                সেমিফাইনাল নির্ধারিত
              </Badge>
            )}
          </div>
        </div>

        {/* Status Tracker */}
        {data.totalGroupMatches > 0 && !data.hasKnockoutStarted && (
          <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-amber-500" />
              <span className="text-muted-foreground">
                গ্রুপ পর্বের খেলা চলমান (
                {allGroupMatchesCompleted
                  ? "সব ম্যাচ শেষ, এখন সেমিফাইনালে দল পাঠাতে পারেন"
                  : "ম্যাচ চলাকালীন পয়েন্টস টেবিল লাইভ আপডেট হচ্ছে"}
                )
              </span>
            </div>
            {allGroupMatchesCompleted && (
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                শীর্ষ দলগুলো চিহ্নিত হয়েছে!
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
          <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 w-full max-w-md shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Dices className="size-5 text-emerald-600" />
                <h3 className="font-bold text-base text-foreground">
                  {bn.pointsTable.autoGroupDraw}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAutoDrawModal(false)}
                className="text-muted-foreground hover:text-foreground text-sm font-semibold p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 text-xs sm:text-sm">
              <div>
                <label className="font-semibold text-foreground block mb-1.5">
                  গ্রুপ সংখ্যা নির্বাচন করুন
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAutoDrawCount(2)}
                    className={`p-2.5 rounded-lg border text-center font-medium transition-all ${
                      autoDrawCount === 2
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-muted/40 border-border text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    ২টি গ্রুপ (Group A & B)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoDrawCount(4)}
                    disabled={approvedTeams.length < 8}
                    className={`p-2.5 rounded-lg border text-center font-medium transition-all ${
                      autoDrawCount === 4
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-muted/40 border-border text-muted-foreground hover:bg-muted"
                    } ${approvedTeams.length < 8 ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    ৪টি গ্রুপ (A, B, C, D)
                  </button>
                </div>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1.5">
                  ড্র পদ্ধতি
                </label>
                <div className="space-y-2">
                  <label
                    onClick={() => setAutoDrawMode("BALANCED")}
                    className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer ${
                      autoDrawMode === "BALANCED"
                        ? "bg-primary/10 border-primary text-foreground font-semibold"
                        : "bg-card border-border text-muted-foreground"
                    }`}
                  >
                    <input
                      type="radio"
                      name="drawMode"
                      checked={autoDrawMode === "BALANCED"}
                      onChange={() => setAutoDrawMode("BALANCED")}
                      className="accent-primary"
                    />
                    <div>
                      <div>স্নেক ড্র (Balanced Distribution)</div>
                      <div className="text-[11px] text-muted-foreground font-normal">
                        নিবন্ধন শক্তি বা ক্রম অনুযায়ী সমান শক্তিতে ভাগ হয়
                      </div>
                    </div>
                  </label>

                  <label
                    onClick={() => setAutoDrawMode("RANDOM")}
                    className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer ${
                      autoDrawMode === "RANDOM"
                        ? "bg-primary/10 border-primary text-foreground font-semibold"
                        : "bg-card border-border text-muted-foreground"
                    }`}
                  >
                    <input
                      type="radio"
                      name="drawMode"
                      checked={autoDrawMode === "RANDOM"}
                      onChange={() => setAutoDrawMode("RANDOM")}
                      className="accent-primary"
                    />
                    <div>
                      <div>লটারি ড্র (Random Shuffle)</div>
                      <div className="text-[11px] text-muted-foreground font-normal">
                        দলগুলোকে সম্পূর্ণ নিরপেক্ষভাবে লটারির মাধ্যমে ভাগ করে
                      </div>
                    </div>
                  </label>

                  <label
                    onClick={() => setAutoDrawMode("REGISTRATION_ORDER")}
                    className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer ${
                      autoDrawMode === "REGISTRATION_ORDER"
                        ? "bg-primary/10 border-primary text-foreground font-semibold"
                        : "bg-card border-border text-muted-foreground"
                    }`}
                  >
                    <input
                      type="radio"
                      name="drawMode"
                      checked={autoDrawMode === "REGISTRATION_ORDER"}
                      onChange={() => setAutoDrawMode("REGISTRATION_ORDER")}
                      className="accent-primary"
                    />
                    <div>
                      <div>নিবন্ধন ক্রম (Alternating)</div>
                      <div className="text-[11px] text-muted-foreground font-normal">
                        ১ম দল A, ২য় দল B, ৩য় দল A...
                      </div>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowAutoDrawModal(false)}
                disabled={loading}
              >
                বাতিল
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleAutoDraw}
                disabled={loading}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {loading ? "ড্র হচ্ছে..." : "ড্র নিশ্চিত করুন"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Assignment Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 w-full max-w-lg max-h-[85vh] flex flex-col shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <Settings2 className="size-5 text-emerald-600" />
                <h3 className="font-bold text-base text-foreground">
                  {bn.pointsTable.manualGroupAssignment}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="text-muted-foreground hover:text-foreground text-sm font-semibold p-1"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-muted-foreground shrink-0">
              প্রতিটি দলের জন্য উপযুক্ত গ্রুপ নির্বাচন করুন (A, B, C, D):
            </p>

            <div className="overflow-y-auto space-y-2 pr-1 flex-1">
              {approvedTeams.map((team) => (
                <div
                  key={team.id}
                  className="p-2.5 rounded-lg border border-border bg-muted/20 flex items-center justify-between gap-3"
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
                        className={`size-7 rounded-md text-xs font-bold transition-all ${
                          manualAssignments[team.id] === grp
                            ? "bg-primary text-primary-foreground shadow-xs"
                            : "bg-muted text-muted-foreground hover:bg-muted/80"
                        }`}
                      >
                        {grp}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowManualModal(false)}
                disabled={loading}
              >
                বাতিল
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveManualAssignments}
                disabled={loading}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {loading ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

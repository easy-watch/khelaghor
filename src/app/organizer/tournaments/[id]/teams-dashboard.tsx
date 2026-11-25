"use client";

import React, { useState } from "react";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Users,
  PlusCircle,
  Share2,
  Copy,
  Check,
  Lock,
  Unlock,
  CheckCircle,
  XCircle,
  Crown,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  ExternalLink,
  GitMerge,
  KeyRound,
} from "lucide-react";
import { PlayerMergeModal } from "@/components/player/player-merge-modal";

interface PlayerInfo {
  id: string;
  khelaghorId: string;
  name: string;
  area?: string | null;
  playingRole: string;
  isMinor: boolean;
  isClaimed?: boolean;
}

interface SquadMemberItem {
  id: string;
  jerseyNo?: number | null;
  isCaptain: boolean;
  isApproved: boolean;
  player: PlayerInfo;
}

export interface TeamItem {
  id: string;
  name: string;
  shortName: string;
  joinCode: string;
  approvalStatus: "APPROVED" | "PENDING" | "REJECTED";
  registrationOrder?: number | null;
  captainName?: string | null;
  groupName?: string | null;
  squadLocked: boolean;
  squad: SquadMemberItem[];
  _count: {
    squad: number;
    matchesAsTeamA: number;
    matchesAsTeamB: number;
  };
}

interface TeamsDashboardProps {
  tournamentId: string;
  tournamentName: string;
  playersPerTeam: number;
  initialTeams: TeamItem[];
}

export function TeamsDashboard({
  tournamentId,
  tournamentName,
  playersPerTeam,
  initialTeams,
}: TeamsDashboardProps) {
  const [teams, setTeams] = useState<TeamItem[]>(initialTeams);
  const [activeTab, setActiveTab] = useState<"APPROVED" | "PENDING" | "REJECTED">("APPROVED");
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergePreselectedId, setMergePreselectedId] = useState<string | null>(null);
  const [claimCodes, setClaimCodes] = useState<Record<string, string>>({});
  const [generatingClaimId, setGeneratingClaimId] = useState<string | null>(null);
  const [copiedClaimId, setCopiedClaimId] = useState<string | null>(null);

  // Group teams by status
  const approvedTeams = teams
    .filter((t) => t.approvalStatus === "APPROVED")
    .sort((a, b) => (a.registrationOrder ?? 999) - (b.registrationOrder ?? 999));
  const pendingTeams = teams.filter((t) => t.approvalStatus === "PENDING");
  const rejectedTeams = teams.filter((t) => t.approvalStatus === "REJECTED");

  const refreshTeams = async () => {
    try {
      const res = await fetch(`/api/tournaments/${tournamentId}/teams`);
      if (res.ok) {
        const data = await res.json();
        if (data.teams) {
          setTeams(data.teams);
        }
      }
    } catch {
      // Background refresh silent fail
    }
  };

  const handleBulkAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkText.trim()) return;

    setErrorMsg(null);
    setIsBulkSubmitting(true);
    try {
      const res = await fetch(`/api/tournaments/${tournamentId}/teams/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamNamesText: bulkText.trim() }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || bn.common.error);
      }

      setBulkText("");
      setShowBulkModal(false);
      await refreshTeams();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : bn.common.error;
      setErrorMsg(msg);
    } finally {
      setIsBulkSubmitting(false);
    }
  };

  const handleApproveOrReject = async (
    teamId: string,
    action: "APPROVE" | "REJECT"
  ) => {
    setActionInProgress(teamId);
    try {
      const res = await fetch(`/api/tournaments/${tournamentId}/teams/${teamId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || bn.common.error);
      }

      await refreshTeams();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : bn.common.error;
      alert(msg);
    } finally {
      setActionInProgress(null);
    }
  };

  const handleGenerateClaimCode = async (playerId: string) => {
    setGeneratingClaimId(playerId);
    try {
      const res = await fetch(
        `/api/tournaments/${tournamentId}/players/${playerId}/claim-code`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || bn.common.error);
      }
      if (data.claimCode) {
        setClaimCodes((prev) => ({ ...prev, [playerId]: data.claimCode }));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : bn.common.error;
      alert(msg);
    } finally {
      setGeneratingClaimId(null);
    }
  };

  const handleCopyClaimCode = async (playerId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedClaimId(playerId);
      setTimeout(() => {
        setCopiedClaimId((curr) => (curr === playerId ? null : curr));
      }, 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleToggleLock = async (teamId: string, currentLocked: boolean) => {
    setActionInProgress(teamId);
    try {
      const res = await fetch(`/api/tournaments/${tournamentId}/teams/${teamId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ squadLocked: !currentLocked }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || bn.common.error);
      }

      await refreshTeams();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : bn.common.error;
      alert(msg);
    } finally {
      setActionInProgress(null);
    }
  };

  const getSquadUrl = (joinCode: string) => {
    if (typeof window !== "undefined") {
      return `${window.location.origin}/squad/${joinCode}`;
    }
    return `/squad/${joinCode}`;
  };

  const handleCopySquadLink = (joinCode: string) => {
    const url = getSquadUrl(joinCode);
    navigator.clipboard.writeText(url);
    setCopiedCode(joinCode);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  const handleWhatsAppShare = (team: TeamItem) => {
    const url = getSquadUrl(team.joinCode);
    const message = bn.teams.whatsappShareTemplate(
      team.name,
      url,
      tournamentName
    );
    window.open(
      `https://wa.me/?text=${encodeURIComponent(message)}`,
      "_blank"
    );
  };

  const currentTabTeams =
    activeTab === "APPROVED"
      ? approvedTeams
      : activeTab === "PENDING"
      ? pendingTeams
      : rejectedTeams;

  return (
    <div className="space-y-4">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground">
            {bn.teams.teamsTitle}
          </h2>
          <p className="text-xs text-muted-foreground">
            মোট নিবন্ধিত দল: {toBengaliDigits(approvedTeams.length)} টি • প্রতি দলে {toBengaliDigits(playersPerTeam)} জন
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setMergePreselectedId(null);
              setShowMergeModal(true);
            }}
            className="border-emerald-300 text-emerald-800 hover:bg-emerald-50 gap-1.5 text-xs font-semibold cursor-pointer"
          >
            <GitMerge className="size-4 text-emerald-700" />
            <span>{bn.playerMerge.modalTitle}</span>
          </Button>

          <Button
            onClick={() => setShowBulkModal(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 text-xs font-semibold cursor-pointer"
          >
            <PlusCircle className="size-4" />
            {bn.teams.bulkAddTitle}
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border text-xs font-medium">
        <button
          onClick={() => setActiveTab("APPROVED")}
          className={`py-2 px-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === "APPROVED"
              ? "border-emerald-600 text-emerald-700 font-bold dark:text-emerald-400"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>{bn.teams.tabApproved}</span>
          <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[10px] dark:bg-slate-800">
            {toBengaliDigits(approvedTeams.length)}
          </span>
        </button>

        <button
          onClick={() => setActiveTab("PENDING")}
          className={`py-2 px-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === "PENDING"
              ? "border-amber-500 text-amber-700 font-bold dark:text-amber-400"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>{bn.teams.tabPending}</span>
          {pendingTeams.length > 0 && (
            <span className="rounded-full bg-amber-100 text-amber-800 px-1.5 py-0.2 text-[10px] font-bold">
              {toBengaliDigits(pendingTeams.length)}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab("REJECTED")}
          className={`py-2 px-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === "REJECTED"
              ? "border-rose-500 text-rose-700 font-bold dark:text-rose-400"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>{bn.teams.tabRejected}</span>
          <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[10px] dark:bg-slate-800">
            {toBengaliDigits(rejectedTeams.length)}
          </span>
        </button>
      </div>

      {/* Team Cards List */}
      {currentTabTeams.length === 0 ? (
        <Card className="border-dashed border-border py-8 text-center">
          <CardContent className="space-y-2">
            <Users className="mx-auto size-8 text-muted-foreground opacity-50" />
            <p className="text-xs text-muted-foreground">
              {activeTab === "APPROVED"
                ? bn.teams.noTeamsYet
                : activeTab === "PENDING"
                ? "অপেক্ষমাণ তালিকায় কোনো দল নেই।"
                : "বাতিলকৃত তালিকায় কোনো দল নেই।"}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {currentTabTeams.map((team) => {
            const isExpanded = expandedTeamId === team.id;
            const isBusy = actionInProgress === team.id;

            return (
              <Card
                key={team.id}
                className="border-border hover:border-slate-300 dark:hover:border-slate-700 transition-all shadow-xs"
              >
                <CardContent className="p-4 space-y-3">
                  {/* Top Row: Reg order, Name, Status, Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {team.registrationOrder && (
                        <Badge
                          variant="secondary"
                          className="font-mono text-xs bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200"
                        >
                          #{toBengaliDigits(team.registrationOrder)}
                        </Badge>
                      )}
                      <h3 className="font-bold text-base text-foreground">
                        {team.name}
                      </h3>
                      <span className="font-mono text-xs text-muted-foreground">
                        ({team.shortName})
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {team.squadLocked ? (
                        <Badge variant="destructive" className="text-[10px] gap-1">
                          <Lock className="size-2.5" />
                          {bn.teams.squadLockedBadge}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-[10px] gap-1 border-emerald-300 text-emerald-700 bg-emerald-50/50"
                        >
                          <Unlock className="size-2.5" />
                          {bn.teams.squadOpenBadge}
                        </Badge>
                      )}

                      <Badge
                        variant="secondary"
                        className="text-[10px] text-muted-foreground"
                      >
                        {toBengaliDigits(team.squad.length)} / {toBengaliDigits(playersPerTeam)} {bn.teams.playersEnrolled}
                      </Badge>
                    </div>
                  </div>

                  {/* Captain Info & Join Code */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground border-t border-border pt-2.5">
                    <div className="flex items-center gap-3">
                      {team.captainName && (
                        <span className="flex items-center gap-1 text-foreground">
                          <Crown className="size-3 text-amber-500" />
                          ক্যাপ্টেন: <strong>{team.captainName}</strong>
                        </span>
                      )}
                      <span className="font-mono text-[11px] text-slate-500">
                        কোড: {team.joinCode}
                      </span>
                    </div>

                    {/* Pending Controls */}
                    {team.approvalStatus === "PENDING" && (
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          disabled={isBusy}
                          onClick={() => handleApproveOrReject(team.id, "APPROVE")}
                          className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                        >
                          <CheckCircle className="size-3" />
                          {bn.teams.approve}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => handleApproveOrReject(team.id, "REJECT")}
                          className="h-7 text-xs text-rose-600 hover:bg-rose-50 border-rose-200 gap-1"
                        >
                          <XCircle className="size-3" />
                          {bn.teams.reject}
                        </Button>
                      </div>
                    )}

                    {/* Approved Action Buttons */}
                    {team.approvalStatus === "APPROVED" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {/* WhatsApp Share Button */}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleWhatsAppShare(team)}
                          className="h-7 text-xs gap-1 text-emerald-700 border-emerald-300 hover:bg-emerald-50 cursor-pointer"
                        >
                          <Share2 className="size-3 text-emerald-600" />
                          {bn.teams.sendWhatsAppLink}
                        </Button>

                        {/* Copy Link Button */}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleCopySquadLink(team.joinCode)}
                          className="h-7 text-xs gap-1 text-slate-600 hover:text-foreground cursor-pointer"
                        >
                          {copiedCode === team.joinCode ? (
                            <>
                              <Check className="size-3 text-emerald-600" />
                              <span className="text-emerald-700 font-semibold">{bn.common.copied}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="size-3" />
                              <span>{bn.teams.copyJoinLink}</span>
                            </>
                          )}
                        </Button>

                        {/* Squad Lock Toggle */}
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() => handleToggleLock(team.id, team.squadLocked)}
                          className={`h-7 text-xs gap-1 cursor-pointer ${
                            team.squadLocked
                              ? "text-amber-700 hover:text-amber-800 hover:bg-amber-50"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                          title={team.squadLocked ? bn.teams.unlockSquad : bn.teams.lockSquad}
                        >
                          {team.squadLocked ? (
                            <>
                              <Unlock className="size-3" />
                              <span>{bn.teams.unlockSquad}</span>
                            </>
                          ) : (
                            <>
                              <Lock className="size-3" />
                              <span>{bn.teams.lockSquad}</span>
                            </>
                          )}
                        </Button>

                        {/* View Squad Toggle */}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setExpandedTeamId(isExpanded ? null : team.id)}
                          className="h-7 text-xs gap-1 text-slate-500 hover:text-foreground cursor-pointer"
                        >
                          <span>{bn.teams.viewSquad}</span>
                          {isExpanded ? (
                            <ChevronUp className="size-3" />
                          ) : (
                            <ChevronDown className="size-3" />
                          )}
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Expanded Squad Members List */}
                  {isExpanded && (
                    <div className="border-t border-border pt-3 space-y-2">
                      <h4 className="text-xs font-semibold text-foreground flex items-center justify-between">
                        <span>{bn.squad.title}:</span>
                        <a
                          href={`/squad/${team.joinCode}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-emerald-600 hover:underline flex items-center gap-1 font-normal"
                        >
                          ক্যাপ্টেন ফর্ম প্রিভিউ
                          <ExternalLink className="size-2.5" />
                        </a>
                      </h4>

                      {team.squad.length === 0 ? (
                        <p className="text-xs text-muted-foreground italic">
                          এখনো কোনো খেলোয়াড় যুক্ত করা হয়নি। ক্যাপ্টেন লিঙ্ক শেয়ার করুন।
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                          {team.squad.map((member, idx) => (
                            <div
                              key={member.id}
                              className={`p-2 rounded-md border text-xs flex items-center justify-between gap-1.5 ${
                                member.isCaptain
                                  ? "border-amber-300 bg-amber-50/50 dark:bg-amber-950/20"
                                  : "border-border bg-slate-50/50 dark:bg-slate-900/40"
                              }`}
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1">
                                  <span className="font-semibold text-foreground">
                                    {toBengaliDigits(idx + 1)}. {member.player.name}
                                  </span>
                                  {member.isCaptain && (
                                    <Crown className="size-3 text-amber-500 fill-amber-500" />
                                  )}
                                </div>
                                <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                                  <span>
                                    {member.player.playingRole === "BATTER"
                                      ? bn.squad.roleBatter
                                      : member.player.playingRole === "BOWLER"
                                      ? bn.squad.roleBowler
                                      : member.player.playingRole === "WICKET_KEEPER"
                                      ? bn.squad.roleWicketKeeper
                                      : bn.squad.roleAllRounder}
                                  </span>
                                  {member.jerseyNo && (
                                    <span>• জার্সি #{toBengaliDigits(member.jerseyNo)}</span>
                                  )}
                                  {member.player.area && (
                                    <span>• {member.player.area}</span>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                                <span className="font-mono text-[10px] text-slate-400">
                                  {member.player.khelaghorId.startsWith("TEMP-")
                                    ? ""
                                    : member.player.khelaghorId}
                                </span>
                                {!member.player.isClaimed && !member.player.isMinor && (
                                  claimCodes[member.player.id] ? (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() =>
                                        handleCopyClaimCode(
                                          member.player.id,
                                          claimCodes[member.player.id]
                                        )
                                      }
                                      className="h-6 px-2 text-[10px] font-mono border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 cursor-pointer gap-1"
                                      title={bn.playerPassport.copyClaimCodeBtn}
                                    >
                                      {copiedClaimId === member.player.id ? (
                                        <>
                                          <Check className="size-2.5 text-emerald-600" />
                                          <span>{bn.playerPassport.claimCodeCopied}</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="size-2.5" />
                                          <span>{claimCodes[member.player.id]}</span>
                                        </>
                                      )}
                                    </Button>
                                  ) : (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      disabled={generatingClaimId === member.player.id}
                                      onClick={() =>
                                        handleGenerateClaimCode(member.player.id)
                                      }
                                      className="h-6 px-1.5 text-[10px] text-amber-700 hover:text-amber-900 hover:bg-amber-50 cursor-pointer gap-1"
                                      title={bn.playerPassport.generateClaimCodeBtn}
                                    >
                                      <KeyRound className="size-2.5 shrink-0" />
                                      <span>
                                        {generatingClaimId === member.player.id
                                          ? bn.playerPassport.generatingClaimCode
                                          : bn.playerPassport.generateClaimCodeBtn}
                                      </span>
                                    </Button>
                                  )
                                )}
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setMergePreselectedId(member.player.id);
                                    setShowMergeModal(true);
                                  }}
                                  className="h-5 px-1 text-[10px] text-muted-foreground hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                  title={bn.playerMerge.quickMergeBtn}
                                >
                                  <GitMerge className="size-2.5" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Bulk Add Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl border border-border bg-background p-6 shadow-xl space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-foreground">
                {bn.teams.bulkAddTitle}
              </h3>
              <p className="text-xs text-muted-foreground">
                {bn.teams.bulkAddDesc}
              </p>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 flex items-start gap-2">
                <AlertCircle className="size-4 shrink-0 text-rose-600 mt-0.5" />
                <p>{errorMsg}</p>
              </div>
            )}

            <form onSubmit={handleBulkAdd} className="space-y-3">
              <textarea
                rows={10}
                required
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={bn.teams.bulkAddPlaceholder}
                className="w-full p-3 rounded-md border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-emerald-500 font-sans"
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowBulkModal(false)}
                  disabled={isBulkSubmitting}
                  className="text-xs"
                >
                  {bn.common.cancel}
                </Button>
                <Button
                  type="submit"
                  disabled={isBulkSubmitting || !bulkText.trim()}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  {isBulkSubmitting ? bn.common.loading : bn.teams.bulkAddBtn}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Player Merge Modal */}
      <PlayerMergeModal
        tournamentId={tournamentId}
        isOpen={showMergeModal}
        onClose={() => {
          setShowMergeModal(false);
          setMergePreselectedId(null);
        }}
        onSuccess={refreshTeams}
        preSelectedPrimaryPlayerId={mergePreselectedId}
      />
    </div>
  );
}

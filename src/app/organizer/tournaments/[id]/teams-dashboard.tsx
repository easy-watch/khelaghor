"use client";

import React, { useState } from "react";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { formatDigits } from "@/lib/i18n/config";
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
import { InfoHint } from "@/components/ui/info-hint";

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
  const dict = useDict();
  const locale = useLocale();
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
        throw new Error(data.error || dict.common.error);
      }

      setBulkText("");
      setShowBulkModal(false);
      await refreshTeams();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : dict.common.error;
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
        throw new Error(data.error || dict.common.error);
      }

      await refreshTeams();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : dict.common.error;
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
        throw new Error(data.error || dict.common.error);
      }
      if (data.claimCode) {
        setClaimCodes((prev) => ({ ...prev, [playerId]: data.claimCode }));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : dict.common.error;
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
        throw new Error(data.error || dict.common.error);
      }

      await refreshTeams();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : dict.common.error;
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
    const message = dict.teams.whatsappShareTemplate(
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
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-bold text-foreground">
              {dict.teams.teamsTitle}
            </h2>
            <InfoHint content={dict.teams.shareJoinHint} />
          </div>
          <p className="text-xs text-muted-foreground">
            {dict.teams.totalRegisteredSummary(
              formatDigits(approvedTeams.length, locale),
              formatDigits(playersPerTeam, locale)
            )}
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
            className="min-h-[44px] rounded-xl border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/30 gap-1.5 text-xs font-semibold px-3.5 cursor-pointer"
          >
            <GitMerge className="size-4 text-emerald-700 dark:text-emerald-400" />
            <span>{dict.playerMerge.modalTitle}</span>
          </Button>

          <Button
            onClick={() => setShowBulkModal(true)}
            className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5 text-xs font-bold px-4 cursor-pointer shadow-xs"
          >
            <PlusCircle className="size-4" />
            {dict.teams.bulkAddTitle}
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 text-xs font-medium">
        <button
          onClick={() => setActiveTab("APPROVED")}
          className={`py-2 px-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === "APPROVED"
              ? "border-emerald-600 text-emerald-700 font-bold dark:text-emerald-400"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>{dict.teams.tabApproved}</span>
          <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[10px] dark:bg-slate-800">
            {formatDigits(approvedTeams.length, locale)}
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
          <span>{dict.teams.tabPending}</span>
          {pendingTeams.length > 0 && (
            <span className="rounded-full bg-amber-100 text-amber-800 px-1.5 py-0.2 text-[10px] font-bold">
              {formatDigits(pendingTeams.length, locale)}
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
          <span>{dict.teams.tabRejected}</span>
          <span className="rounded-full bg-slate-100 px-1.5 py-0.2 text-[10px] dark:bg-slate-800">
            {formatDigits(rejectedTeams.length, locale)}
          </span>
        </button>
      </div>

      {/* Team Cards List */}
      {currentTabTeams.length === 0 ? (
        <Card className="rounded-2xl border-dashed border-slate-200 dark:border-slate-800 py-8 text-center bg-white dark:bg-slate-900 shadow-xs">
          <CardContent className="space-y-2">
            <Users className="mx-auto size-8 text-muted-foreground opacity-50" />
            <p className="text-xs text-muted-foreground">
              {activeTab === "APPROVED"
                ? dict.teams.noTeamsYet
                : activeTab === "PENDING"
                ? dict.teams.emptyPending
                : dict.teams.emptyRejected}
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
                className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 transition-all shadow-xs bg-white dark:bg-slate-900"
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
                          #{formatDigits(team.registrationOrder, locale)}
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
                          {dict.teams.squadLockedBadge}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-[10px] gap-1 border-emerald-300 text-emerald-700 bg-emerald-50/50 dark:border-emerald-800 dark:text-emerald-300 dark:bg-emerald-950/30"
                        >
                          <Unlock className="size-2.5" />
                          {dict.teams.squadOpenBadge}
                        </Badge>
                      )}

                      <Badge
                        variant="secondary"
                        className="text-[10px] text-muted-foreground"
                      >
                        {formatDigits(team.squad.length, locale)} / {formatDigits(playersPerTeam, locale)} {dict.teams.playersEnrolled}
                      </Badge>
                    </div>
                  </div>

                  {/* Captain Info & Join Code */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground border-t border-slate-100 dark:border-slate-800 pt-2.5">
                    <div className="flex items-center gap-3">
                      {team.captainName && (
                        <span className="flex items-center gap-1 text-foreground">
                          <Crown className="size-3 text-amber-500" />
                          {dict.teams.captainLabel} <strong>{team.captainName}</strong>
                        </span>
                      )}
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {dict.teams.codeLabel} {team.joinCode}
                      </span>
                    </div>

                    {/* Pending Controls */}
                    {team.approvalStatus === "PENDING" && (
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          disabled={isBusy}
                          onClick={() => handleApproveOrReject(team.id, "APPROVE")}
                          className="min-h-[40px] rounded-xl text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-bold gap-1 px-3.5 shadow-xs"
                        >
                          <CheckCircle className="size-3.5" />
                          {dict.teams.approve}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => handleApproveOrReject(team.id, "REJECT")}
                          className="min-h-[40px] rounded-xl text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 border-rose-200 dark:border-rose-900 gap-1 px-3.5"
                        >
                          <XCircle className="size-3.5" />
                          {dict.teams.reject}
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
                          className="min-h-[40px] rounded-xl text-xs gap-1.5 text-emerald-700 border-emerald-300 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/30 font-medium px-3 cursor-pointer"
                        >
                          <Share2 className="size-3.5 text-emerald-600" />
                          {dict.teams.sendWhatsAppLink}
                        </Button>

                        {/* Copy Link Button */}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleCopySquadLink(team.joinCode)}
                          className="min-h-[40px] rounded-xl text-xs gap-1.5 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium px-3 cursor-pointer"
                        >
                          {copiedCode === team.joinCode ? (
                            <>
                              <Check className="size-3.5 text-emerald-600" />
                              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{dict.common.copied}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="size-3.5" />
                              <span>{dict.teams.copyJoinLink}</span>
                            </>
                          )}
                        </Button>

                        {/* Squad Lock Toggle */}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => handleToggleLock(team.id, team.squadLocked)}
                          className={`min-h-[40px] rounded-xl text-xs gap-1.5 font-medium px-3 cursor-pointer border-slate-200 dark:border-slate-800 ${
                            team.squadLocked
                              ? "text-amber-700 hover:text-amber-800 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/30"
                              : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                          }`}
                          title={team.squadLocked ? dict.teams.unlockSquad : dict.teams.lockSquad}
                        >
                          {team.squadLocked ? (
                            <>
                              <Unlock className="size-3.5" />
                              <span>{dict.teams.unlockSquad}</span>
                            </>
                          ) : (
                            <>
                              <Lock className="size-3.5" />
                              <span>{dict.teams.lockSquad}</span>
                            </>
                          )}
                        </Button>

                        {/* View Squad Toggle */}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setExpandedTeamId(isExpanded ? null : team.id)}
                          className="min-h-[40px] rounded-xl text-xs gap-1.5 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium px-3 cursor-pointer"
                        >
                          <span>{dict.teams.viewSquad}</span>
                          {isExpanded ? (
                            <ChevronUp className="size-3.5" />
                          ) : (
                            <ChevronDown className="size-3.5" />
                          )}
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Expanded Squad Members List */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <h4 className="text-xs font-semibold text-foreground">{dict.squad.title}:</h4>
                          <InfoHint content={dict.teams.claimCodeHint} />
                        </div>
                        <a
                          href={`/squad/${team.joinCode}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-emerald-600 hover:underline flex items-center gap-1 font-normal"
                        >
                          {dict.teams.captainFormPreview}
                          <ExternalLink className="size-2.5" />
                        </a>
                      </div>

                      {team.squad.length === 0 ? (
                        <p className="text-xs text-muted-foreground italic">
                          {dict.teams.noPlayersYet}
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                          {team.squad.map((member, idx) => (
                            <div
                              key={member.id}
                              className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-1.5 ${
                                member.isCaptain
                                  ? "border-amber-300 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/20"
                                  : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40"
                              }`}
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1">
                                  <span className="font-semibold text-foreground">
                                    {formatDigits(idx + 1, locale)}. {member.player.name}
                                  </span>
                                  {member.isCaptain && (
                                    <Crown className="size-3 text-amber-500 fill-amber-500" />
                                  )}
                                  {member.player.isMinor && (
                                    <Badge variant="outline" className="text-[9px] px-1 py-0 text-amber-700 border-amber-300 dark:border-amber-700 dark:text-amber-300">
                                      {dict.squad.isMinor}
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                                  <span>
                                    {member.player.playingRole === "BATTER"
                                      ? dict.squad.roleBatter
                                      : member.player.playingRole === "BOWLER"
                                      ? dict.squad.roleBowler
                                      : member.player.playingRole === "WICKET_KEEPER"
                                      ? dict.squad.roleWicketKeeper
                                      : dict.squad.roleAllRounder}
                                  </span>
                                  {member.jerseyNo && (
                                    <span>{dict.teams.jerseyPrefix}{formatDigits(member.jerseyNo, locale)}</span>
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
                                      className="min-h-[32px] px-2 text-[10px] font-mono border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800 cursor-pointer gap-1 rounded-lg"
                                      title={dict.playerPassport.copyClaimCodeBtn}
                                    >
                                      {copiedClaimId === member.player.id ? (
                                        <>
                                          <Check className="size-2.5 text-emerald-600" />
                                          <span>{dict.playerPassport.claimCodeCopied}</span>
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
                                      className="min-h-[32px] px-1.5 text-[10px] text-amber-700 hover:text-amber-900 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/30 cursor-pointer gap-1 rounded-lg"
                                      title={dict.playerPassport.generateClaimCodeBtn}
                                    >
                                      <KeyRound className="size-2.5 shrink-0" />
                                      <span>
                                        {generatingClaimId === member.player.id
                                          ? dict.playerPassport.generatingClaimCode
                                          : dict.playerPassport.generateClaimCodeBtn}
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
                                  className="min-h-[32px] px-2 text-[10px] text-muted-foreground hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer rounded-lg"
                                  title={dict.playerMerge.quickMergeBtn}
                                >
                                  <GitMerge className="size-3" />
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
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <h3 className="text-lg font-bold text-foreground">
                  {dict.teams.bulkAddTitle}
                </h3>
                <InfoHint content={dict.teams.bulkAddHint} />
              </div>
              <p className="text-xs text-muted-foreground">
                {dict.teams.bulkAddDesc}
              </p>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40 p-3 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2">
                <AlertCircle className="size-4 shrink-0 text-rose-600 mt-0.5" />
                <p className="font-semibold">{errorMsg}</p>
              </div>
            )}

            <form onSubmit={handleBulkAdd} className="space-y-3">
              <textarea
                rows={10}
                required
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={dict.teams.bulkAddPlaceholder}
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-emerald-500 font-sans"
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowBulkModal(false)}
                  disabled={isBulkSubmitting}
                  className="min-h-[44px] rounded-xl px-4 text-xs font-medium border-slate-200 dark:border-slate-700"
                >
                  {dict.common.cancel}
                </Button>
                <Button
                  type="submit"
                  disabled={isBulkSubmitting || !bulkText.trim()}
                  className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-5 shadow-xs"
                >
                  {isBulkSubmitting ? dict.common.loading : dict.teams.bulkAddBtn}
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

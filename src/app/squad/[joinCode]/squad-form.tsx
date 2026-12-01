"use client";

import React, { useState } from "react";
import { formatDigits } from "@/lib/i18n/config";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { InfoHint } from "@/components/ui/info-hint";
import {
  ShieldCheck,
  Lock,
  Plus,
  Trash2,
  Crown,
  CheckCircle2,
  AlertCircle,
  CreditCard,
} from "lucide-react";
import { PlayerOfficialCardData } from "@/lib/cards/canvas-card";
import { ShareCardModal } from "@/components/cards/share-card-modal";

interface InitialPlayer {
  id?: string;
  jerseyNo?: number | null;
  isCaptain: boolean;
  player: {
    id: string;
    khelaghorId: string;
    name: string;
    area?: string | null;
    playingRole: "BATTER" | "BOWLER" | "ALL_ROUNDER" | "WICKET_KEEPER";
    isMinor: boolean;
    photoUrl?: string | null;
    hidePhotoPublicly?: boolean;
    battingStyle?: string | null;
    bowlingStyle?: string | null;
  };
}

interface SquadFormProps {
  joinCode: string;
  team: {
    id: string;
    name: string;
    shortName: string;
    captainName?: string | null;
    approvalStatus: string;
  };
  tournament: {
    id: string;
    name: string;
    slug: string;
    pitchType: string;
    playersPerTeam: number;
  };
  initialSquad: InitialPlayer[];
  isLocked: boolean;
}

interface PlayerRowState {
  id?: string;
  name: string;
  khelaghorId: string;
  jerseyNo: string;
  playingRole: "BATTER" | "BOWLER" | "ALL_ROUNDER" | "WICKET_KEEPER";
  isCaptain: boolean;
  isMinor: boolean;
  area: string;
  photoUrl?: string | null;
  hidePhotoPublicly?: boolean;
  battingStyle?: string | null;
  bowlingStyle?: string | null;
}

export function SquadForm({
  joinCode,
  team,
  tournament,
  initialSquad,
  isLocked,
}: SquadFormProps) {
  const dict = useDict();
  const locale = useLocale();
  const maxPlayers = tournament.playersPerTeam || 9;

  // Initialize rows from initialSquad or default empty rows
  const [rows, setRows] = useState<PlayerRowState[]>(() => {
    if (initialSquad && initialSquad.length > 0) {
      return initialSquad.map((item) => ({
        id: item.player.id,
        name: item.player.name,
        khelaghorId: item.player.khelaghorId.startsWith("TEMP-")
          ? ""
          : item.player.khelaghorId,
        jerseyNo: item.jerseyNo !== null && item.jerseyNo !== undefined ? String(item.jerseyNo) : "",
        playingRole: item.player.playingRole,
        isCaptain: item.isCaptain,
        isMinor: item.player.isMinor,
        area: item.player.area || "",
        photoUrl: item.player.photoUrl,
        hidePhotoPublicly: item.player.hidePhotoPublicly,
        battingStyle: item.player.battingStyle,
        bowlingStyle: item.player.bowlingStyle,
      }));
    }
    // Default 5 initial empty rows (up to maxPlayers)
    const initialCount = Math.min(maxPlayers, 5);
    return Array.from({ length: initialCount }, (_, idx) => ({
      name: "",
      khelaghorId: "",
      jerseyNo: "",
      playingRole: "ALL_ROUNDER",
      isCaptain: idx === 0,
      isMinor: false,
      area: "",
    }));
  });

  const [selectedPlayerCard, setSelectedPlayerCard] =
    useState<PlayerOfficialCardData | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleRowChange = (
    index: number,
    field: keyof PlayerRowState,
    value: unknown
  ) => {
    if (isLocked) return;
    setRows((prev) => {
      const updated = [...prev];
      if (field === "isCaptain" && value === true) {
        // Only one captain allowed: reset others
        return updated.map((r, i) => ({
          ...r,
          isCaptain: i === index,
        }));
      }
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleAddPlayer = () => {
    if (isLocked || rows.length >= maxPlayers) return;
    setRows((prev) => [
      ...prev,
      {
        name: "",
        khelaghorId: "",
        jerseyNo: "",
        playingRole: "ALL_ROUNDER",
        isCaptain: prev.every((r) => !r.isCaptain),
        isMinor: false,
        area: "",
      },
    ]);
  };

  const handleRemovePlayer = (index: number) => {
    if (isLocked || rows.length <= 1) return;
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    // Validate that at least one player with a valid name is present
    const validPlayers = rows.filter((r) => r.name.trim().length > 0);
    if (validPlayers.length === 0) {
      setErrorMsg(dict.squad.enterPlayerName);
      return;
    }

    if (validPlayers.some((r) => r.name.trim().length < 2)) {
      setErrorMsg("প্রত্যেক খেলোয়াড়ের নাম কমপক্ষে ২ অক্ষরের হতে হবে");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        players: validPlayers.map((r) => ({
          id: r.id || undefined,
          name: r.name.trim(),
          khelaghorId: r.khelaghorId.trim() || undefined,
          jerseyNo: r.jerseyNo.trim() ? parseInt(r.jerseyNo, 10) : undefined,
          playingRole: r.playingRole,
          isCaptain: r.isCaptain,
          isMinor: r.isMinor,
          area: r.area.trim() || undefined,
        })),
      };

      const res = await fetch(`/api/squad/${encodeURIComponent(joinCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || dict.common.error);
      }

      setSuccessMsg(dict.squad.squadSubmitted);
      // Smooth scroll to top
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : dict.common.error;
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filledCount = rows.filter((r) => r.name.trim().length > 0).length;

  return (
    <div className="space-y-4 font-sans">
      {/* Team & Tournament Banner (Crisp white surface, minimal subtle borders) */}
      <Card className="border-border bg-card shadow-xs rounded-2xl overflow-hidden">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="border-emerald-200 text-emerald-800 dark:border-emerald-800 dark:text-emerald-300 text-xs">
                {tournament.pitchType === "SHORT_PITCH"
                  ? "শর্ট-পিচ"
                  : tournament.pitchType === "FULL_PITCH"
                  ? "ফুল-পিচ"
                  : "কাস্টম"}
              </Badge>

              {isLocked ? (
                <Badge variant="destructive" className="gap-1 text-xs">
                  <Lock className="size-3" />
                  {dict.squad.squadLocked}
                </Badge>
              ) : (
                <Badge variant="outline" className="gap-1 border-emerald-200 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300 text-xs">
                  <ShieldCheck className="size-3" />
                  {dict.teams.squadOpenBadge}
                </Badge>
              )}
            </div>

            <InfoHint
              content="পাসওয়ার্ড ছাড়াই এই লিঙ্কে স্কোয়াড তালিকা পরিবর্তন করা যাবে। টুর্নামেন্টে দলের প্রথম ম্যাচ শুরু হওয়া মাত্রই তালিকাটি স্বয়ংক্রিয়ভাবে লক হয়ে যাবে।"
              label="ক্যাপ্টেন স্কোয়াড সহায়িকা"
              side="bottom"
              align="end"
            />
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground border-t border-border pt-2.5">
            <span>
              {dict.squad.playersCount}{" "}
              <strong className="text-foreground font-semibold">
                {formatDigits(filledCount, locale)} / {formatDigits(maxPlayers, locale)} জন
              </strong>
            </span>
            <span className="font-mono text-slate-500">
              #{team.shortName}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Locked Alert (Safety Rule: Critical warning kept visible on-screen) */}
      {isLocked && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-4 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <Lock className="size-4 shrink-0 text-amber-700 dark:text-amber-400 mt-0.5" />
          <div>
            <h4 className="font-bold">{dict.squad.squadLocked}</h4>
            <p className="mt-0.5 leading-relaxed">{dict.squad.squadLockedDesc}</p>
          </div>
        </div>
      )}

      {/* Feedback Alerts (Validation & Errors kept clearly visible on-screen) */}
      {errorMsg && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-900 p-4 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2">
          <AlertCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
          <div>
            <h4 className="font-bold">{dict.common.error}</h4>
            <p className="mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      {successMsg && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800 p-4 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
          <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
          <div>
            <h4 className="font-bold">{successMsg}</h4>
            <p className="mt-0.5 text-emerald-800 dark:text-emerald-300">
              আপনার দেওয়া খেলোয়াড় তালিকা সুরক্ষিত করা হয়েছে।
            </p>
          </div>
        </div>
      )}

      {/* Squad Edit Form (Mobile-First 360px zero-overflow, >= 44px tap targets) */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="space-y-3">
          {rows.map((row, idx) => (
            <Card
              key={idx}
              className={`border rounded-2xl transition-all shadow-xs overflow-hidden ${
                row.isCaptain
                  ? "border-amber-300 dark:border-amber-700/60 bg-amber-50/15 dark:bg-amber-950/10"
                  : "border-border bg-card"
              }`}
            >
              <CardContent className="p-3.5 space-y-3">
                {/* Header: Index, Captain Toggle (>=44px), Card Preview, Delete */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {formatDigits(idx + 1, locale)}
                    </span>
                    <span className="text-xs font-bold text-foreground">
                      খেলোয়াড় {formatDigits(idx + 1, locale)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* Captain Toggle (>= 44px tap target) */}
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => handleRowChange(idx, "isCaptain", !row.isCaptain)}
                      className={`inline-flex items-center gap-1 px-3 min-h-[44px] rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed select-none ${
                        row.isCaptain
                          ? "bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-900/60 dark:text-amber-200 dark:border-amber-700"
                          : "text-muted-foreground hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <Crown
                        className={`size-3.5 ${
                          row.isCaptain ? "text-amber-600 fill-amber-500" : "text-slate-400"
                        }`}
                      />
                      <span>{dict.squad.isCaptain}</span>
                    </button>

                    {/* Card Preview Button (for named players) */}
                    {row.name.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPlayerCard({
                            playerName: row.name.trim(),
                            khelaghorId: row.khelaghorId || "KG-TEMP",
                            playingRole: row.playingRole,
                            battingStyle: row.battingStyle,
                            bowlingStyle: row.bowlingStyle,
                            jerseyNo: row.jerseyNo ? parseInt(row.jerseyNo, 10) : null,
                            teamName: team.name,
                            tournamentName: tournament.name,
                            photoUrl: row.photoUrl,
                            isMinor: row.isMinor,
                            hidePhotoPublicly: row.hidePhotoPublicly,
                            location: row.area,
                          });
                        }}
                        title={dict.playerCard.viewSquadCardBtn}
                        className="inline-flex items-center gap-1 px-2.5 min-h-[44px] rounded-xl text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 transition-colors cursor-pointer"
                      >
                        <CreditCard className="size-3.5" />
                        <span className="hidden xs:inline">কার্ড</span>
                      </button>
                    )}

                    {/* Delete Row Button (>= 44px tap target) */}
                    {!isLocked && rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePlayer(idx)}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 rounded-xl transition-colors cursor-pointer"
                        title={dict.squad.removePlayer}
                        aria-label={dict.squad.removePlayer}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Line 1: Player Name (Full width) */}
                <div>
                  <input
                    type="text"
                    disabled={isLocked}
                    placeholder={dict.squad.enterPlayerName}
                    value={row.name}
                    onChange={(e) => handleRowChange(idx, "name", e.target.value)}
                    required
                    className="w-full h-11 px-3 rounded-xl border border-input bg-background text-sm text-foreground font-medium placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-emerald-500 disabled:opacity-75 disabled:bg-slate-50 dark:disabled:bg-slate-800"
                  />
                </div>

                {/* Line 2: Playing Role & Jersey Number (2 Columns) */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <select
                      disabled={isLocked}
                      value={row.playingRole}
                      onChange={(e) =>
                        handleRowChange(
                          idx,
                          "playingRole",
                          e.target.value as PlayerRowState["playingRole"]
                        )
                      }
                      className="w-full h-11 px-2.5 rounded-xl border border-input bg-background text-xs sm:text-sm font-medium text-foreground focus:outline-hidden focus:ring-2 focus:ring-emerald-500 disabled:opacity-75"
                    >
                      <option value="ALL_ROUNDER">{dict.squad.roleAllRounder}</option>
                      <option value="BATTER">{dict.squad.roleBatter}</option>
                      <option value="BOWLER">{dict.squad.roleBowler}</option>
                      <option value="WICKET_KEEPER">{dict.squad.roleWicketKeeper}</option>
                    </select>
                  </div>

                  <div>
                    <input
                      type="number"
                      disabled={isLocked}
                      placeholder={dict.squad.jerseyNoPlaceholder}
                      value={row.jerseyNo}
                      onChange={(e) => handleRowChange(idx, "jerseyNo", e.target.value)}
                      min={0}
                      max={999}
                      className="w-full h-11 px-2.5 rounded-xl border border-input bg-background text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-emerald-500 disabled:opacity-75"
                    />
                  </div>
                </div>

                {/* Line 3: Area & Khelaghor ID with InfoHint (2 Columns) */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input
                      type="text"
                      disabled={isLocked}
                      placeholder={dict.squad.areaPlaceholder}
                      value={row.area}
                      onChange={(e) => handleRowChange(idx, "area", e.target.value)}
                      className="w-full h-11 px-2.5 rounded-xl border border-input bg-background text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-emerald-500 disabled:opacity-75"
                    />
                  </div>

                  <div className="relative flex items-center">
                    <input
                      type="text"
                      disabled={isLocked}
                      placeholder={dict.squad.khelaghorIdPlaceholder}
                      value={row.khelaghorId}
                      onChange={(e) => handleRowChange(idx, "khelaghorId", e.target.value.toUpperCase())}
                      className="w-full h-11 pl-2.5 pr-8 rounded-xl border border-input bg-background text-xs sm:text-sm font-mono uppercase text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-emerald-500 disabled:opacity-75"
                    />
                    <div className="absolute right-2 flex items-center">
                      <InfoHint
                        content="পূর্বে তৈরি খেলাঘর আইডি (যেমন: KG-1042K) থাকলে লিখুন। না থাকলে ফাঁকা রাখুন, নতুন আইডি স্বয়ংক্রিয়ভাবে তৈরি হবে।"
                        label="খেলাঘর আইডি সংক্রান্ত তথ্য"
                        side="top"
                      />
                    </div>
                  </div>
                </div>

                {/* Line 4: Minor Privacy Toggle (Safety Rule: Critical privacy guard kept visible on-screen) */}
                <label className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 cursor-pointer min-h-[44px] select-none">
                  <input
                    type="checkbox"
                    disabled={isLocked}
                    checked={row.isMinor}
                    onChange={(e) => handleRowChange(idx, "isMinor", e.target.checked)}
                    className="size-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <div className="text-xs">
                    <span className="font-semibold text-foreground">{dict.squad.isMinor}</span>
                    <span className="text-[11px] text-muted-foreground ml-1.5">(ছবি ও তথ্য সুরক্ষিত থাকবে)</span>
                  </div>
                </label>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Action Buttons: Subtle secondary outline + ONE solid emerald primary submit */}
        {!isLocked && (
          <div className="pt-2 flex flex-col sm:flex-row items-center gap-2">
            {rows.length < maxPlayers && (
              <Button
                type="button"
                variant="outline"
                onClick={handleAddPlayer}
                className="w-full sm:w-auto h-12 text-xs sm:text-sm font-semibold gap-1.5 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-50/50 text-slate-700 dark:text-slate-300 rounded-xl cursor-pointer"
              >
                <Plus className="size-4" />
                <span>{dict.squad.addPlayer}</span>
              </Button>
            )}

            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:flex-1 h-12 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-xs gap-2 cursor-pointer"
            >
              <span>{isSubmitting ? dict.squad.updating : dict.squad.submitSquad}</span>
            </Button>
          </div>
        )}
      </form>

      {/* Official Player Card Share Modal */}
      {selectedPlayerCard && (
        <ShareCardModal
          isOpen={Boolean(selectedPlayerCard)}
          onClose={() => setSelectedPlayerCard(null)}
          tournamentSlug={tournament.slug}
          tournamentId={tournament.id}
          defaultType="PLAYER"
          playerData={selectedPlayerCard}
        />
      )}
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Users,
  ShieldCheck,
  Lock,
  Plus,
  Trash2,
  Crown,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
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
      setErrorMsg(bn.squad.enterPlayerName);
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
        throw new Error(data.error || bn.common.error);
      }

      setSuccessMsg(bn.squad.squadSubmitted);
      // Smooth scroll to top
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : bn.common.error;
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Team & Tournament Banner */}
      <Card className="border-border shadow-sm">
        <CardHeader className="p-4 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="outline" className="border-emerald-300 text-emerald-800 text-xs">
              {tournament.pitchType === "SHORT_PITCH"
                ? "শর্ট-পিচ (৯ জন / ৮ ওভার)"
                : tournament.pitchType === "FULL_PITCH"
                ? "ফুল-পিচ (১১ জন / ১২ ওভার)"
                : "কাস্টম নিয়ম"}
            </Badge>

            {isLocked ? (
              <Badge variant="destructive" className="gap-1 text-xs">
                <Lock className="size-3" />
                {bn.squad.squadLocked}
              </Badge>
            ) : (
              <Badge variant="secondary" className="gap-1 text-xs text-emerald-700 bg-emerald-50">
                <ShieldCheck className="size-3" />
                {bn.teams.squadOpenBadge}
              </Badge>
            )}
          </div>

          <CardTitle className="text-xl font-bold text-foreground mt-2">
            {team.name}
          </CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            {tournament.name}
          </CardDescription>
        </CardHeader>

        <CardContent className="p-4 pt-0">
          <div className="flex items-center justify-between text-xs text-muted-foreground border-t border-border pt-3">
            <span>
              {bn.squad.playersCount}{" "}
              <strong className="text-foreground font-semibold">
                {toBengaliDigits(rows.filter((r) => r.name.trim().length > 0).length)} / {toBengaliDigits(maxPlayers)} জন
              </strong>
            </span>
            <span className="font-mono text-slate-500">
              #{team.shortName}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Locked Alert */}
      {isLocked && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-2.5">
          <Lock className="size-4 shrink-0 text-amber-700 mt-0.5" />
          <div>
            <h4 className="font-bold">{bn.squad.squadLocked}</h4>
            <p className="mt-0.5 leading-relaxed">{bn.squad.squadLockedDesc}</p>
          </div>
        </div>
      )}

      {/* Feedback Alerts */}
      {errorMsg && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 p-4 text-xs text-rose-900 flex items-start gap-2">
          <AlertCircle className="size-4 shrink-0 text-rose-600 mt-0.5" />
          <div>
            <h4 className="font-bold">{bn.common.error}</h4>
            <p className="mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      {successMsg && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-900 flex items-start gap-2">
          <CheckCircle2 className="size-4 shrink-0 text-emerald-600 mt-0.5" />
          <div>
            <h4 className="font-bold">{successMsg}</h4>
            <p className="mt-0.5 text-emerald-800">
              আপনার দেওয়া খেলোয়াড় তালিকা সুরক্ষিত করা হয়েছে।
            </p>
          </div>
        </div>
      )}

      {/* Squad Edit Form */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="space-y-2.5">
          {rows.map((row, idx) => (
            <Card
              key={idx}
              className={`border transition-all ${
                row.isCaptain
                  ? "border-emerald-400 bg-emerald-50/20 shadow-xs"
                  : "border-border bg-card"
              }`}
            >
              <CardContent className="p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="flex size-5.5 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {toBengaliDigits(idx + 1)}
                    </span>
                    <span className="text-xs font-semibold text-foreground">
                      খেলোয়াড় {toBengaliDigits(idx + 1)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Captain Toggle */}
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => handleRowChange(idx, "isCaptain", !row.isCaptain)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer disabled:cursor-not-allowed ${
                        row.isCaptain
                          ? "bg-amber-100 text-amber-900 border border-amber-300"
                          : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <Crown
                        className={`size-3 ${
                          row.isCaptain ? "text-amber-600 fill-amber-500" : "text-slate-400"
                        }`}
                      />
                      {bn.squad.isCaptain}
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
                        title={bn.playerCard.viewSquadCardBtn}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 transition-colors cursor-pointer"
                      >
                        <CreditCard className="size-3" />
                        <span className="hidden sm:inline">{bn.playerCard.viewSquadCardBtn}</span>
                      </button>
                    )}

                    {/* Delete Row Button */}
                    {!isLocked && rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePlayer(idx)}
                        className="text-slate-400 hover:text-rose-600 p-1 rounded-md transition-colors cursor-pointer"
                        title={bn.squad.removePlayer}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Primary Row: Name & Role */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-8">
                    <input
                      type="text"
                      disabled={isLocked}
                      placeholder={bn.squad.enterPlayerName}
                      value={row.name}
                      onChange={(e) => handleRowChange(idx, "name", e.target.value)}
                      required
                      className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-emerald-500 disabled:opacity-75 disabled:bg-slate-50"
                    />
                  </div>

                  <div className="sm:col-span-4">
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
                      className="w-full h-9 px-2 rounded-md border border-input bg-background text-xs text-foreground focus:outline-hidden focus:ring-1 focus:ring-emerald-500 disabled:opacity-75"
                    >
                      <option value="ALL_ROUNDER">{bn.squad.roleAllRounder}</option>
                      <option value="BATTER">{bn.squad.roleBatter}</option>
                      <option value="BOWLER">{bn.squad.roleBowler}</option>
                      <option value="WICKET_KEEPER">{bn.squad.roleWicketKeeper}</option>
                    </select>
                  </div>
                </div>

                {/* Secondary Row: Jersey, Area, Khelaghor ID, Minor */}
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="sm:col-span-3">
                    <input
                      type="number"
                      disabled={isLocked}
                      placeholder={bn.squad.jerseyNoPlaceholder}
                      value={row.jerseyNo}
                      onChange={(e) => handleRowChange(idx, "jerseyNo", e.target.value)}
                      min={0}
                      max={999}
                      className="w-full h-8 px-2.5 rounded-md border border-input bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-emerald-500 disabled:opacity-75"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      disabled={isLocked}
                      placeholder={bn.squad.areaPlaceholder}
                      value={row.area}
                      onChange={(e) => handleRowChange(idx, "area", e.target.value)}
                      className="w-full h-8 px-2.5 rounded-md border border-input bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-emerald-500 disabled:opacity-75"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      disabled={isLocked}
                      placeholder={bn.squad.khelaghorIdPlaceholder}
                      value={row.khelaghorId}
                      onChange={(e) => handleRowChange(idx, "khelaghorId", e.target.value)}
                      className="w-full h-8 px-2.5 rounded-md border border-input bg-background text-xs text-foreground font-mono placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-emerald-500 disabled:opacity-75"
                    />
                  </div>

                  <div className="sm:col-span-2 flex items-center justify-end">
                    <label className="flex items-center gap-1.5 cursor-pointer text-[11px] text-muted-foreground select-none">
                      <input
                        type="checkbox"
                        disabled={isLocked}
                        checked={row.isMinor}
                        onChange={(e) => handleRowChange(idx, "isMinor", e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>{bn.squad.isMinor}</span>
                    </label>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Action Buttons */}
        {!isLocked && (
          <div className="pt-2 flex flex-col sm:flex-row items-center gap-2">
            {rows.length < maxPlayers && (
              <Button
                type="button"
                variant="outline"
                onClick={handleAddPlayer}
                className="w-full sm:w-auto text-xs gap-1.5 border-dashed border-emerald-400 text-emerald-700 hover:bg-emerald-50"
              >
                <Plus className="size-3.5" />
                {bn.squad.addPlayer}
              </Button>
            )}

            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm h-10 gap-2 cursor-pointer"
            >
              <Users className="size-4" />
              {isSubmitting ? bn.squad.updating : bn.squad.submitSquad}
            </Button>
          </div>
        )}
      </form>

      {/* Zero Login Notice / Help Footer */}
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400 flex items-start gap-2">
        <HelpCircle className="size-3.5 shrink-0 text-slate-500 mt-0.5" />
        <p className="leading-relaxed">
          এই লিঙ্কের মাধ্যমে দলের অধিনায়ক কোনো পাসওয়ার্ড বা লগইন ছাড়াই সরাসরি স্কোয়াড তালিকা হালনাগাদ করতে পারেন। দলের প্রথম ম্যাচ শুরু হওয়ার সাথে সাথে তালিকাটি স্বয়ংক্রিয়ভাবে লক হয়ে যাবে।
        </p>
      </div>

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

"use client";

import React, { useState } from "react";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { InfoHint } from "@/components/ui/info-hint";
import {
  ShieldCheck,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Phone,
  User,
  Clock,
  MapPin,
} from "lucide-react";

interface RegisterFormProps {
  tournament: {
    id: string;
    slug: string;
    name: string;
    venue?: string | null;
    pitchType: string;
    playersPerTeam: number;
    publicRegistrationOpen: boolean;
  };
}

export function RegisterForm({ tournament }: RegisterFormProps) {
  const maxPlayers = tournament.playersPerTeam || 9;

  const [teamName, setTeamName] = useState("");
  const [captainName, setCaptainName] = useState("");
  const [captainPhone, setCaptainPhone] = useState("");
  const [players, setPlayers] = useState<Array<{ name: string; area: string }>>([
    { name: "", area: "" },
    { name: "", area: "" },
    { name: "", area: "" },
  ]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleAddPlayer = () => {
    if (players.length >= maxPlayers) return;
    setPlayers((prev) => [...prev, { name: "", area: "" }]);
  };

  const handleRemovePlayer = (index: number) => {
    if (players.length <= 1) return;
    setPlayers((prev) => prev.filter((_, i) => i !== index));
  };

  const handlePlayerChange = (
    index: number,
    field: "name" | "area",
    val: string
  ) => {
    setPlayers((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: val };
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!teamName.trim() || teamName.trim().length < 2) {
      setErrorMsg("দলের নাম কমপক্ষে ২ অক্ষরের হতে হবে");
      return;
    }

    if (!captainName.trim() || captainName.trim().length < 2) {
      setErrorMsg(bn.registration.captainNameLabel + " আবশ্যক");
      return;
    }

    const validPhonePattern = /^(\+?880|0)?1[3-9]\d{8}$/;
    if (!validPhonePattern.test(captainPhone.trim())) {
      setErrorMsg("সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017xxxxxxxx)");
      return;
    }

    const validPlayers = players.filter((p) => p.name.trim().length > 0);
    if (validPlayers.length === 0) {
      setErrorMsg(bn.squad.enterPlayerName);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        teamName: teamName.trim(),
        captainName: captainName.trim(),
        captainPhone: captainPhone.trim(),
        players: validPlayers.map((p) => ({
          name: p.name.trim(),
          area: p.area.trim() || undefined,
          playingRole: "ALL_ROUNDER",
        })),
      };

      const res = await fetch(
        `/api/public/tournaments/${encodeURIComponent(tournament.slug)}/register`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || bn.common.error);
      }

      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : bn.common.error;
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Status State: Registration Closed
  if (!tournament.publicRegistrationOpen) {
    return (
      <Card className="border-border bg-card text-center py-8 rounded-2xl shadow-xs font-sans">
        <CardContent className="space-y-3 p-6">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <Clock className="size-6" />
          </div>
          <h3 className="font-bold text-base text-foreground">
            {bn.registration.registrationClosed}
          </h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
            টুর্নামেন্ট কমিটি উন্মুক্ত নিবন্ধন বন্ধ রেখেছে। যোগাযোগের জন্য আয়োজকদের সাথে যোগাযোগ করুন।
          </p>
        </CardContent>
      </Card>
    );
  }

  // Status State: Registration Submitted / Approval Pending (Safety Rule: Notice kept clearly visible)
  if (submitted) {
    return (
      <Card className="border-emerald-200 dark:border-emerald-800/60 bg-white dark:bg-slate-900 rounded-2xl shadow-xs font-sans">
        <CardContent className="p-6 text-center space-y-4">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="size-8" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-foreground">
              {bn.registration.regSuccessPendingTitle}
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-md mx-auto">
              {bn.registration.regSuccessPendingDesc}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-slate-50 dark:bg-slate-800/50 p-3.5 text-xs text-foreground max-w-sm mx-auto space-y-1">
            <p className="font-bold text-emerald-700 dark:text-emerald-400">
              দল: {teamName}
            </p>
            <p className="text-muted-foreground">অধিনায়ক: {captainName}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 font-sans">
      {/* Tournament Info Banner (Minimal subtle border, clean badges) */}
      <Card className="border-border bg-card shadow-xs rounded-2xl overflow-hidden">
        <CardContent className="p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="border-emerald-200 text-emerald-800 dark:border-emerald-800 dark:text-emerald-300 text-xs">
                {bn.tournament.formatKnockout}
              </Badge>
              <Badge variant="secondary" className="text-xs">
                {tournament.pitchType === "SHORT_PITCH"
                  ? "শর্ট-পিচ"
                  : tournament.pitchType === "FULL_PITCH"
                  ? "ফুল-পিচ"
                  : "কাস্টম"}
              </Badge>
            </div>
            {tournament.venue && (
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <MapPin className="size-3 text-slate-400" />
                <span>{tournament.venue}</span>
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Validation / Submission Error Alert (Clearly visible on-screen) */}
      {errorMsg && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-900 p-4 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2">
          <AlertCircle className="size-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
          <div>
            <h4 className="font-bold">{bn.common.error}</h4>
            <p className="mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Team & Captain Details Card */}
      <Card className="border-border bg-card shadow-xs rounded-2xl overflow-hidden">
        <CardContent className="p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <User className="size-3.5 text-emerald-600" />
            <span>দলের তথ্য ও অধিনায়ক</span>
          </h3>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1.5">
              {bn.registration.teamNameLabel} *
            </label>
            <input
              type="text"
              required
              placeholder={bn.registration.teamNamePlaceholder}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-input bg-background text-sm text-foreground font-medium placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1.5">
                {bn.registration.captainNameLabel} *
              </label>
              <input
                type="text"
                required
                placeholder={bn.registration.captainNamePlaceholder}
                value={captainName}
                onChange={(e) => setCaptainName(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-input bg-background text-sm text-foreground font-medium placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1">
                <Phone className="size-3 text-muted-foreground" />
                <span>{bn.registration.captainPhoneLabel} *</span>
              </label>
              <input
                type="tel"
                required
                placeholder={bn.registration.captainPhonePlaceholder}
                value={captainPhone}
                onChange={(e) => setCaptainPhone(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-input bg-background text-sm text-foreground font-mono placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Initial Player List Card (InfoHint for explanation, >= 44px tap targets) */}
      <Card className="border-border bg-card shadow-xs rounded-2xl overflow-hidden">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-emerald-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {bn.registration.playersSectionTitle}
              </h3>
              <InfoHint
                content="অনুমোদন পাওয়ার পর অধিনায়কের গোপন স্কোয়াড লিঙ্ক থেকে খেলোয়াড় তালিকা যে কোনো সময় পরিবর্তন বা সংযোজন করা যাবে।"
                label="স্কোয়াড সম্পাদন তথ্য"
                side="top"
              />
            </div>
            <span className="text-xs font-semibold text-muted-foreground">
              {toBengaliDigits(players.length)} / {toBengaliDigits(maxPlayers)} জন
            </span>
          </div>

          <div className="space-y-2">
            {players.map((p, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 p-2 rounded-xl border border-border bg-slate-50/50 dark:bg-slate-900/40"
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {toBengaliDigits(idx + 1)}
                </span>

                <input
                  type="text"
                  placeholder={idx === 0 ? "অধিনায়কের নাম" : bn.squad.enterPlayerName}
                  value={p.name}
                  onChange={(e) => handlePlayerChange(idx, "name", e.target.value)}
                  className="flex-1 h-11 px-3 rounded-xl border border-input bg-background text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />

                <input
                  type="text"
                  placeholder="এলাকা"
                  value={p.area}
                  onChange={(e) => handlePlayerChange(idx, "area", e.target.value)}
                  className="w-24 sm:w-32 h-11 px-2.5 rounded-xl border border-input bg-background text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />

                {players.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemovePlayer(idx)}
                    className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 rounded-xl transition-colors cursor-pointer"
                    title={bn.squad.removePlayer}
                    aria-label={bn.squad.removePlayer}
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {players.length < maxPlayers && (
            <Button
              type="button"
              variant="outline"
              onClick={handleAddPlayer}
              className="w-full h-11 text-xs font-semibold gap-1.5 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-50/50 text-slate-700 dark:text-slate-300 rounded-xl cursor-pointer"
            >
              <Plus className="size-4" />
              <span>{bn.squad.addPlayer}</span>
            </Button>
          )}
        </CardContent>
      </Card>

      {/* ONE solid emerald primary submit button */}
      <Button
        type="submit"
        disabled={isSubmitting}
        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm h-12 rounded-xl shadow-xs cursor-pointer"
      >
        <span>{isSubmitting ? bn.registration.submitting : bn.registration.submitRegistration}</span>
      </Button>
    </form>
  );
}

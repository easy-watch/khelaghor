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
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Phone,
  User,
  Clock,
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

  if (!tournament.publicRegistrationOpen) {
    return (
      <Card className="border-border text-center py-8">
        <CardContent className="space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800">
            <Clock className="h-6 w-6" />
          </div>
          <h3 className="font-bold text-base text-foreground">
            {bn.registration.registrationClosed}
          </h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            টুর্নামেন্ট কমিটি উন্মুক্ত নিবন্ধন বন্ধ রেখেছে। যোগাযোগের জন্য আয়োজকদের সাথে যোগাযোগ করুন।
          </p>
        </CardContent>
      </Card>
    );
  }

  if (submitted) {
    return (
      <Card className="border-emerald-300 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20 shadow-sm">
        <CardContent className="p-6 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300">
            <CheckCircle2 className="h-8 w-8" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-foreground">
              {bn.registration.regSuccessPendingTitle}
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-md mx-auto">
              {bn.registration.regSuccessPendingDesc}
            </p>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-white p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 max-w-sm mx-auto">
            <p className="font-semibold text-emerald-800 dark:text-emerald-400">
              দল: {teamName}
            </p>
            <p className="mt-1">অধিনায়ক: {captainName}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Tournament Info Banner */}
      <Card className="border-border shadow-sm">
        <CardHeader className="p-4 pb-3">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-emerald-300 text-emerald-800 text-xs">
              {bn.tournament.formatKnockout}
            </Badge>
            <Badge variant="secondary" className="text-xs">
              {tournament.pitchType === "SHORT_PITCH"
                ? "শর্ট-পিচ (৯/৮)"
                : tournament.pitchType === "FULL_PITCH"
                ? "ফুল-পিচ (১১/১২)"
                : "কাস্টম"}
            </Badge>
          </div>
          <CardTitle className="text-lg font-bold text-foreground mt-2">
            {tournament.name}
          </CardTitle>
          {tournament.venue && (
            <CardDescription className="text-xs text-muted-foreground">
              মাঠ: {tournament.venue}
            </CardDescription>
          )}
        </CardHeader>
      </Card>

      {errorMsg && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 p-4 text-xs text-rose-900 flex items-start gap-2">
          <AlertCircle className="size-4 shrink-0 text-rose-600 mt-0.5" />
          <div>
            <h4 className="font-bold">{bn.common.error}</h4>
            <p className="mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Team & Captain Details */}
      <Card className="border-border shadow-sm">
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-sm font-bold flex items-center gap-2">
            <Users className="size-4 text-emerald-600" />
            দলের তথ্য ও অধিনায়ক
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-2 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              {bn.registration.teamNameLabel} *
            </label>
            <input
              type="text"
              required
              placeholder={bn.registration.teamNamePlaceholder}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1 flex items-center gap-1">
                <User className="size-3 text-muted-foreground" />
                {bn.registration.captainNameLabel} *
              </label>
              <input
                type="text"
                required
                placeholder={bn.registration.captainNamePlaceholder}
                value={captainName}
                onChange={(e) => setCaptainName(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1 flex items-center gap-1">
                <Phone className="size-3 text-muted-foreground" />
                {bn.registration.captainPhoneLabel} *
              </label>
              <input
                type="tel"
                required
                placeholder={bn.registration.captainPhonePlaceholder}
                value={captainPhone}
                onChange={(e) => setCaptainPhone(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Initial Player List */}
      <Card className="border-border shadow-sm">
        <CardHeader className="p-4 pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald-600" />
              {bn.registration.playersSectionTitle}
            </CardTitle>
            <span className="text-xs text-muted-foreground">
              {toBengaliDigits(players.length)} / {toBengaliDigits(maxPlayers)} জন
            </span>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            অনুমোদন পাওয়ার পর অধিনায়কের স্কোয়াড লিঙ্ক থেকে খেলোয়াড় তালিকা পরিবর্তন করা যাবে।
          </CardDescription>
        </CardHeader>

        <CardContent className="p-4 pt-2 space-y-2.5">
          {players.map((p, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 p-2 rounded-md border border-border bg-slate-50/50 dark:bg-slate-900/40"
            >
              <span className="flex size-5.5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {toBengaliDigits(idx + 1)}
              </span>

              <input
                type="text"
                placeholder={idx === 0 ? "অধিনায়ক (তানভীর আহমেদ)" : bn.squad.enterPlayerName}
                value={p.name}
                onChange={(e) => handlePlayerChange(idx, "name", e.target.value)}
                className="flex-1 h-8 px-2.5 rounded-md border border-input bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
              />

              <input
                type="text"
                placeholder="এলাকা"
                value={p.area}
                onChange={(e) => handlePlayerChange(idx, "area", e.target.value)}
                className="w-24 sm:w-32 h-8 px-2 rounded-md border border-input bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
              />

              {players.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemovePlayer(idx)}
                  className="text-slate-400 hover:text-rose-600 p-1 rounded-md transition-colors cursor-pointer"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          ))}

          {players.length < maxPlayers && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddPlayer}
              className="text-xs gap-1.5 border-dashed border-emerald-400 text-emerald-700 hover:bg-emerald-50 w-full"
            >
              <Plus className="size-3.5" />
              {bn.squad.addPlayer}
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Submit Button */}
      <Button
        type="submit"
        disabled={isSubmitting}
        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm h-11 gap-2 cursor-pointer shadow-sm"
      >
        <Users className="size-4" />
        {isSubmitting ? bn.registration.submitting : bn.registration.submitRegistration}
      </Button>
    </form>
  );
}

"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck, AlertCircle, LogIn } from "lucide-react";
import { useDict, useLocale } from "@/components/i18n/locale-provider";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { formatDigits } from "@/lib/i18n/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ScorerPinLoginCardProps {
  matchId: string;
  tournamentName: string;
  matchNo: number;
  roundName: string;
  teamAName: string;
  teamBName: string;
  initialToken?: string | null;
  initialStaffId?: string | null;
}

export function ScorerPinLoginCard({
  matchId,
  tournamentName,
  matchNo,
  roundName,
  teamAName,
  teamBName,
  initialToken = null,
  initialStaffId = null,
}: ScorerPinLoginCardProps) {
  const router = useRouter();
  const dict = useDict();
  const locale = useLocale();
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitCredentials = async (payload: {
    pin?: string | null;
    token?: string | null;
    staffId?: string | null;
  }) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/scorer/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId,
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || dict.scorerPin.invalidPinError);
      }
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : dict.scorerPin.invalidPinError);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) return;
    await submitCredentials({
      pin: pin.trim(),
      staffId: initialStaffId,
    });
  };

  const handleTokenSubmit = async () => {
    if (!initialToken) return;
    await submitCredentials({
      token: initialToken,
      staffId: initialStaffId,
    });
  };

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] flex items-start sm:items-center justify-center overflow-x-hidden font-sans sm:py-6">
      <div className="w-full max-w-md space-y-4">
        <div className="flex justify-end">
          <LanguageToggle />
        </div>
        {/* Match Context Card */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-1.5">
          <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
            {dict.app.name} • {tournamentName} • {roundName} • {dict.fixtures.matchNumber}{" "}
            {formatDigits(matchNo, locale)}
          </div>
          <h1 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 leading-snug">
            {teamAName} {dict.match.vs} {teamBName}
          </h1>
        </div>

        {/* PIN / Link Auth Card */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-5">
          <div className="flex items-start gap-3">
            <div className="size-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/40 flex items-center justify-center shrink-0">
              <KeyRound className="size-6" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                {dict.scorerPin.loginTitle}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {dict.scorerPin.loginSubtitle}
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-3 text-xs font-bold text-rose-900 dark:text-rose-200 flex items-start gap-2">
              <AlertCircle className="size-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {initialToken && (
            <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
              <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-100 font-extrabold text-sm">
                <ShieldCheck className="size-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{dict.scorerPin.tokenDetectedTitle}</span>
              </div>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed">
                {dict.scorerPin.tokenDetectedDesc}
              </p>
              <Button
                type="button"
                disabled={submitting}
                onClick={handleTokenSubmit}
                className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl shadow-xs transition-colors"
              >
                {submitting ? dict.scorerPin.verifying : dict.scorerPin.enterWithTokenBtn}
              </Button>
            </div>
          )}

          {initialToken && (
            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
              <span className="shrink mx-3 text-[11px] font-bold text-slate-500">
                {dict.scorerPin.orDivider}
              </span>
              <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
            </div>
          )}

          <form onSubmit={handlePinSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="scorer-pin-input"
                className="block text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                {dict.scorerPin.pinInputLabel}
              </label>
              <Input
                id="scorer-pin-input"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder={dict.scorerPin.pinInputPlaceholder}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                className="min-h-[48px] text-center text-xl font-black tracking-[0.25em] bg-slate-50 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl focus:border-emerald-600 focus:ring-emerald-600"
              />
            </div>

            <Button
              type="submit"
              disabled={submitting || pin.trim().length < 4}
              className="w-full min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl shadow-xs transition-colors"
            >
              {submitting ? dict.scorerPin.verifying : dict.scorerPin.verifyPinBtn}
            </Button>
          </form>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-center">
            <Link
              href="/organizer"
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
            >
              <LogIn className="size-4 text-slate-500" />
              <span>{dict.scorerPin.organizerLoginLink}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck, AlertCircle, LogIn } from "lucide-react";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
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
        throw new Error(data.error || bn.scorerPin.invalidPinError);
      }
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : bn.scorerPin.invalidPinError);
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
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] px-3 py-6 flex items-center justify-center overflow-x-hidden">
      <div className="w-full max-w-md space-y-4">
        {/* Match Context Card */}
        <div className="rounded-2xl bg-white border-2 border-slate-200 p-4 shadow-sm space-y-1.5">
          <div className="text-xs font-bold text-emerald-700">
            {tournamentName} • {roundName} • {bn.fixtures.matchNumber}{" "}
            {toBengaliDigits(matchNo)}
          </div>
          <h1 className="text-lg font-extrabold text-[#0F172A] leading-snug">
            {teamAName} {bn.match.vs} {teamBName}
          </h1>
        </div>

        {/* PIN / Link Auth Card */}
        <div className="rounded-2xl bg-white border-2 border-slate-200 p-5 shadow-sm space-y-5">
          <div className="flex items-start gap-3">
            <div className="size-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <KeyRound className="size-6" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-base font-extrabold text-[#0F172A]">
                {bn.scorerPin.loginTitle}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {bn.scorerPin.loginSubtitle}
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border-2 border-rose-300 bg-rose-50 px-3.5 py-3 text-xs font-bold text-rose-900 flex items-start gap-2">
              <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {initialToken && (
            <div className="rounded-xl border-2 border-emerald-400 bg-emerald-50 p-4 space-y-3">
              <div className="flex items-center gap-2 text-emerald-900 font-extrabold text-sm">
                <ShieldCheck className="size-5 text-emerald-600 shrink-0" />
                <span>{bn.scorerPin.tokenDetectedTitle}</span>
              </div>
              <p className="text-xs text-emerald-800">{bn.scorerPin.tokenDetectedDesc}</p>
              <Button
                type="button"
                disabled={submitting}
                onClick={handleTokenSubmit}
                className="w-full min-h-[52px] bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold rounded-xl"
              >
                {submitting ? bn.scorerPin.verifying : bn.scorerPin.enterWithTokenBtn}
              </Button>
            </div>
          )}

          {initialToken && (
            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink mx-3 text-[11px] font-bold text-slate-500">
                {bn.scorerPin.orDivider}
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>
          )}

          <form onSubmit={handlePinSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="scorer-pin-input"
                className="block text-xs font-extrabold text-[#0F172A]"
              >
                {bn.scorerPin.pinInputLabel}
              </label>
              <Input
                id="scorer-pin-input"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder={bn.scorerPin.pinInputPlaceholder}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                className="min-h-[52px] text-center text-xl font-black tracking-[0.25em] bg-[#F8FAFC] border-2 border-slate-300 text-[#0F172A] rounded-xl focus:border-emerald-600"
              />
            </div>

            <Button
              type="submit"
              disabled={submitting || pin.trim().length < 4}
              className="w-full min-h-[52px] bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-extrabold rounded-xl"
            >
              {submitting ? bn.scorerPin.verifying : bn.scorerPin.verifyPinBtn}
            </Button>
          </form>

          <div className="pt-3 border-t border-slate-200 text-center">
            <Link
              href="/organizer"
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 text-xs font-bold text-slate-600 hover:text-[#0F172A]"
            >
              <LogIn className="size-4" />
              <span>{bn.scorerPin.organizerLoginLink}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

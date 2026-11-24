"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits } from "@/lib/format/bangla";
import {
  PITCH_PRESETS,
  TournamentStep1Schema,
  TournamentStep2Schema,
  TournamentStep1Data,
  TournamentStep2Data,
  TournamentStep3Data,
} from "@/lib/tournament/tournament-schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Trophy,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Layers,
  Settings,
  Flame,
  Globe,
  Lock,
} from "lucide-react";

type PitchPresetKey = "SHORT_PITCH" | "FULL_PITCH" | "CUSTOM";

export default function CreateTournamentWizardPage() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Form State
  const [step1Data, setStep1Data] = useState<TournamentStep1Data>({
    name: "",
    venue: "",
    district: "ঢাকা",
    upazila: "মিরপুর",
    startDate: "",
    pitchType: "SHORT_PITCH",
    format: "KNOCKOUT",
  });

  const [selectedPreset, setSelectedPreset] = useState<PitchPresetKey>("SHORT_PITCH");
  const [step2Data, setStep2Data] = useState<TournamentStep2Data>({
    ...PITCH_PRESETS.SHORT_PITCH.rules,
  });

  const [step3Data, setStep3Data] = useState<TournamentStep3Data>({
    status: "ONGOING",
    publicRegistrationOpen: false,
    customSlug: "",
  });

  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // 1. Preset Selector Handler
  const handleSelectPreset = (key: PitchPresetKey) => {
    setSelectedPreset(key);
    setStep1Data((prev) => ({ ...prev, pitchType: key }));
    const preset = PITCH_PRESETS[key];
    setStep2Data({
      ...preset.rules,
    });
    setValidationErrors({});
  };

  // Quick player pill selector
  const handlePlayerCountPill = (count: number) => {
    setStep2Data((prev) => ({ ...prev, playersPerTeam: count }));
  };

  // Quick overs pill selector
  const handleOversCountPill = (overs: number) => {
    setStep2Data((prev) => ({ ...prev, oversPerInnings: overs }));
  };

  // Check bowler quota feasibility on the fly
  const isBowlerQuotaFeasible =
    step2Data.oversPerInnings <= step2Data.maxOversPerBowler * step2Data.playersPerTeam &&
    step2Data.maxOversPerBowler <= step2Data.oversPerInnings;

  // 2. Step 1 -> Step 2 Validation
  const handleNextFromStep1 = () => {
    setValidationErrors({});
    const result = TournamentStep1Schema.safeParse(step1Data);
    if (!result.success) {
      const errMap: Record<string, string> = {};
      for (const issue of result.error.issues) {
        if (issue.path[0]) {
          errMap[issue.path[0].toString()] = issue.message;
        }
      }
      setValidationErrors(errMap);
      return;
    }
    setCurrentStep(2);
  };

  // 3. Step 2 -> Step 3 Validation (uses pure ZodObject .pick() without ZodEffects errors)
  const handleNextFromStep2 = () => {
    setValidationErrors({});
    const result = TournamentStep2Schema.safeParse(step2Data);
    if (!result.success) {
      const errMap: Record<string, string> = {};
      for (const issue of result.error.issues) {
        if (issue.path[0]) {
          errMap[issue.path[0].toString()] = issue.message;
        }
      }
      setValidationErrors(errMap);
      return;
    }

    if (!isBowlerQuotaFeasible) {
      if (step2Data.maxOversPerBowler > step2Data.oversPerInnings) {
        setValidationErrors({
          maxOversPerBowler: bn.tournament.maxOverExceedsInnings,
        });
      } else {
        setValidationErrors({
          maxOversPerBowler: bn.tournament.infeasibleBowlerQuota,
        });
      }
      return;
    }

    setCurrentStep(3);
  };

  // 4. Final Submission
  const handleSubmit = async () => {
    setSubmitError(null);
    setIsSubmitting(true);

    const payload = {
      name: step1Data.name,
      venue: step1Data.venue || null,
      district: step1Data.district || null,
      upazila: step1Data.upazila || null,
      startDate: step1Data.startDate || null,
      pitchType: step1Data.pitchType,
      format: step1Data.format,
      rules: {
        schemaVersion: 1,
        playersPerTeam: Number(step2Data.playersPerTeam),
        oversPerInnings: Number(step2Data.oversPerInnings),
        ballsPerOver: Number(step2Data.ballsPerOver),
        maxOversPerBowler: Number(step2Data.maxOversPerBowler),
        lastManStands: Boolean(step2Data.lastManStands),
        wideRuns: Number(step2Data.wideRuns),
        wideRebowl: Boolean(step2Data.wideRebowl),
        noBallRuns: Number(step2Data.noBallRuns),
        noBallRebowl: Boolean(step2Data.noBallRebowl),
        pointsWin: 2,
        pointsTie: 1,
        pointsAbandoned: 1,
        pointsLoss: 0,
        tiebreakOrder: ["POINTS", "NRR", "HEAD_TO_HEAD", "LOTTERY"],
      },
      status: step3Data.status,
      publicRegistrationOpen: step3Data.publicRegistrationOpen,
      customSlug: step3Data.customSlug || null,
    };

    try {
      const res = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "টুর্নামেন্ট তৈরি করতে সমস্যা হয়েছে");
      }

      // Successfully created! Redirect to organizer panel
      router.push("/organizer");
      router.refresh();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-6">
      {/* Breadcrumb / Top Bar */}
      <div className="flex items-center justify-between">
        <Link
          href="/organizer"
          className="text-sm font-medium text-emerald-600 hover:text-emerald-700 flex items-center gap-1"
        >
          ← {bn.auth.organizerPanel}
        </Link>
        <Badge variant="outline" className="border-emerald-300 text-emerald-800">
          ধাপ {toBengaliDigits(currentStep)} / ৩
        </Badge>
      </div>

      {/* Stepper Indicator */}
      <div className="grid grid-cols-3 gap-2 text-center text-xs sm:text-sm font-semibold">
        <div
          className={`rounded-lg py-2.5 px-2 border transition-all ${
            currentStep === 1
              ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
              : currentStep > 1
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-muted text-muted-foreground border-border"
          }`}
        >
          ১. {bn.tournament.step1Title}
        </div>
        <div
          className={`rounded-lg py-2.5 px-2 border transition-all ${
            currentStep === 2
              ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
              : currentStep > 2
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-muted text-muted-foreground border-border"
          }`}
        >
          ২. {bn.tournament.step2Title}
        </div>
        <div
          className={`rounded-lg py-2.5 px-2 border transition-all ${
            currentStep === 3
              ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
              : "bg-muted text-muted-foreground border-border"
          }`}
        >
          ৩. {bn.tournament.step3Title}
        </div>
      </div>

      {/* Step 1: Basic Information */}
      {currentStep === 1 && (
        <Card className="border-emerald-100 shadow-md">
          <CardHeader>
            <CardTitle className="text-xl flex items-center gap-2">
              <Trophy className="size-5 text-emerald-600" />
              {bn.tournament.step1Title}
            </CardTitle>
            <CardDescription>
              টুর্নামেন্টের নাম, অবস্থান এবং ভেন্যুর তথ্য পূরণ করুন।
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1">
                {bn.tournament.nameLabel} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={step1Data.name}
                onChange={(e) => setStep1Data({ ...step1Data, name: e.target.value })}
                placeholder={bn.tournament.namePlaceholder}
                className="w-full rounded-md border border-input bg-background px-3.5 py-2.5 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
              {validationErrors.name && (
                <p className="mt-1 text-xs text-rose-600 font-medium">{validationErrors.name}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1">
                  {bn.tournament.venueLabel}
                </label>
                <input
                  type="text"
                  value={step1Data.venue}
                  onChange={(e) => setStep1Data({ ...step1Data, venue: e.target.value })}
                  placeholder={bn.tournament.venuePlaceholder}
                  className="w-full rounded-md border border-input bg-background px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground mb-1">
                  {bn.tournament.startDateLabel}
                </label>
                <input
                  type="datetime-local"
                  value={step1Data.startDate}
                  onChange={(e) => setStep1Data({ ...step1Data, startDate: e.target.value })}
                  className="w-full rounded-md border border-input bg-background px-3.5 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1">
                  {bn.tournament.districtLabel}
                </label>
                <input
                  type="text"
                  value={step1Data.district}
                  onChange={(e) => setStep1Data({ ...step1Data, district: e.target.value })}
                  placeholder={bn.tournament.districtPlaceholder}
                  className="w-full rounded-md border border-input bg-background px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-foreground mb-1">
                  {bn.tournament.upazilaLabel}
                </label>
                <input
                  type="text"
                  value={step1Data.upazila}
                  onChange={(e) => setStep1Data({ ...step1Data, upazila: e.target.value })}
                  placeholder={bn.tournament.upazilaPlaceholder}
                  className="w-full rounded-md border border-input bg-background px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>
            </div>

            {/* Format Selection (Knockout, Group + Knockout, Single League) */}
            <div className="pt-2">
              <label className="block text-sm font-semibold text-foreground mb-2">
                {bn.tournament.formatLabel}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* 1. Knockout */}
                <button
                  type="button"
                  onClick={() => setStep1Data({ ...step1Data, format: "KNOCKOUT" })}
                  className={cn(
                    "rounded-lg border-2 p-3.5 space-y-1 text-left transition-colors cursor-pointer",
                    step1Data.format === "KNOCKOUT"
                      ? "border-emerald-600 bg-emerald-50/60"
                      : "border-border bg-card hover:border-emerald-300"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-foreground text-sm">{bn.tournament.formatKnockout}</span>
                    {step1Data.format === "KNOCKOUT" && <CheckCircle2 className="size-4 text-emerald-600" />}
                  </div>
                  <p className="text-xs text-muted-foreground leading-snug">
                    {bn.tournament.formatKnockoutDesc}
                  </p>
                </button>

                {/* 2. Group + Knockout */}
                <button
                  type="button"
                  onClick={() => setStep1Data({ ...step1Data, format: "GROUP_KNOCKOUT" })}
                  className={cn(
                    "rounded-lg border-2 p-3.5 space-y-1 text-left transition-colors cursor-pointer",
                    step1Data.format === "GROUP_KNOCKOUT"
                      ? "border-emerald-600 bg-emerald-50/60"
                      : "border-border bg-card hover:border-emerald-300"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-foreground text-sm">{bn.tournament.formatGroupKnockout}</span>
                    {step1Data.format === "GROUP_KNOCKOUT" && <CheckCircle2 className="size-4 text-emerald-600" />}
                  </div>
                  <p className="text-xs text-muted-foreground leading-snug">
                    {bn.tournament.formatGroupKnockoutDesc}
                  </p>
                </button>

                {/* 3. Single League */}
                <button
                  type="button"
                  onClick={() => setStep1Data({ ...step1Data, format: "SINGLE_LEAGUE" })}
                  className={cn(
                    "rounded-lg border-2 p-3.5 space-y-1 text-left transition-colors cursor-pointer",
                    step1Data.format === "SINGLE_LEAGUE"
                      ? "border-emerald-600 bg-emerald-50/60"
                      : "border-border bg-card hover:border-emerald-300"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-foreground text-sm">{bn.tournament.formatSingleLeague}</span>
                    {step1Data.format === "SINGLE_LEAGUE" && <CheckCircle2 className="size-4 text-emerald-600" />}
                  </div>
                  <p className="text-xs text-muted-foreground leading-snug">
                    {bn.tournament.formatSingleLeagueDesc}
                  </p>
                </button>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-end pt-4 border-t border-border">
            <Button onClick={handleNextFromStep1} className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 px-6">
              {bn.common.next}
              <ArrowRight className="size-4" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Step 2: Pitch Presets & Rules */}
      {currentStep === 2 && (
        <Card className="border-emerald-100 shadow-md">
          <CardHeader>
            <CardTitle className="text-xl flex items-center gap-2">
              <Layers className="size-5 text-emerald-600" />
              {bn.tournament.step2Title}
            </CardTitle>
            <CardDescription>
              {bn.tournament.pitchPresetLabel}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* 3 Pitch Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(Object.keys(PITCH_PRESETS) as PitchPresetKey[]).map((key) => {
                const preset = PITCH_PRESETS[key];
                const isSelected = selectedPreset === key;
                return (
                  <div
                    key={key}
                    onClick={() => handleSelectPreset(key)}
                    className={`cursor-pointer rounded-xl p-4 border-2 transition-all space-y-2 ${
                      isSelected
                        ? "border-emerald-600 bg-emerald-50/70 shadow-sm"
                        : "border-border hover:border-emerald-200 bg-card"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-foreground">{preset.name}</span>
                      {isSelected ? (
                        <CheckCircle2 className="size-4 text-emerald-600" />
                      ) : (
                        <div className="size-4 rounded-full border border-border" />
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground leading-snug">
                      {preset.description}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Quick Player Pills */}
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-foreground">
                {bn.tournament.playersPerTeamLabel}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {[8, 9, 10, 11].map((count) => (
                  <Button
                    key={count}
                    type="button"
                    variant={step2Data.playersPerTeam === count ? "default" : "outline"}
                    size="sm"
                    onClick={() => handlePlayerCountPill(count)}
                    className={
                      step2Data.playersPerTeam === count
                        ? "bg-emerald-600 text-white font-bold"
                        : "border-border"
                    }
                  >
                    {toBengaliDigits(count)} জন
                  </Button>
                ))}
                <span className="text-xs text-muted-foreground ml-2">
                  (শর্ট-পিচে সাধারণত ৯ জন খেলোয়াড়)
                </span>
              </div>
            </div>

            {/* Quick Overs Pills */}
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-foreground">
                {bn.tournament.oversPerInningsLabel}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {[6, 8, 10, 12, 16, 20].map((overs) => (
                  <Button
                    key={overs}
                    type="button"
                    variant={step2Data.oversPerInnings === overs ? "default" : "outline"}
                    size="sm"
                    onClick={() => handleOversCountPill(overs)}
                    className={
                      step2Data.oversPerInnings === overs
                        ? "bg-emerald-600 text-white font-bold"
                        : "border-border"
                    }
                  >
                    {toBengaliDigits(overs)} ওভার
                  </Button>
                ))}
              </div>
            </div>

            {/* Max Overs Per Bowler */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-foreground mb-1">
                  {bn.tournament.maxOversPerBowlerLabel}
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((quota) => (
                    <Button
                      key={quota}
                      type="button"
                      variant={step2Data.maxOversPerBowler === quota ? "default" : "outline"}
                      size="sm"
                      onClick={() => setStep2Data({ ...step2Data, maxOversPerBowler: quota })}
                      className={
                        step2Data.maxOversPerBowler === quota
                          ? "bg-emerald-600 text-white font-bold"
                          : "border-border"
                      }
                    >
                      {toBengaliDigits(quota)} ওভার
                    </Button>
                  ))}
                </div>
                {validationErrors.maxOversPerBowler && (
                  <p className="mt-1 text-xs text-rose-600 font-medium">
                    {validationErrors.maxOversPerBowler}
                  </p>
                )}
              </div>

              {/* Last Man Stands Toggle */}
              <div className="rounded-lg border border-border p-3.5 space-y-1 bg-muted/20">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-foreground">
                    {bn.tournament.lastManStandsLabel}
                  </span>
                  <input
                    type="checkbox"
                    checked={step2Data.lastManStands}
                    onChange={(e) =>
                      setStep2Data({ ...step2Data, lastManStands: e.target.checked })
                    }
                    className="size-4 accent-emerald-600"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {bn.tournament.lastManStandsDesc}
                </p>
              </div>
            </div>

            {/* Infeasible Bowler Quota Feasibility Alert */}
            {!isBowlerQuotaFeasible && (
              <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">সতর্কতা: </span>
                  {step2Data.maxOversPerBowler > step2Data.oversPerInnings
                    ? bn.tournament.maxOverExceedsInnings
                    : bn.tournament.infeasibleBowlerQuota}
                </div>
              </div>
            )}
          </CardContent>
          <CardFooter className="flex justify-between pt-4 border-t border-border">
            <Button variant="outline" onClick={() => setCurrentStep(1)} className="gap-1.5">
              <ArrowLeft className="size-4" />
              {bn.common.back}
            </Button>
            <Button onClick={handleNextFromStep2} className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 px-6">
              {bn.common.next}
              <ArrowRight className="size-4" />
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Step 3: Settings & Publication */}
      {currentStep === 3 && (
        <Card className="border-emerald-100 shadow-md">
          <CardHeader>
            <CardTitle className="text-xl flex items-center gap-2">
              <Settings className="size-5 text-emerald-600" />
              {bn.tournament.step3Title}
            </CardTitle>
            <CardDescription>
              টুর্নামেন্ট খসড়া রাখা বা সরাসরি লাইভ করার সেটিংস নির্ধারণ করুন।
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Status Selection Cards */}
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-foreground">
                {bn.tournament.statusLabel}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  onClick={() => setStep3Data({ ...step3Data, status: "ONGOING" })}
                  className={`cursor-pointer rounded-xl p-4 border-2 transition-all space-y-1.5 ${
                    step3Data.status === "ONGOING"
                      ? "border-emerald-600 bg-emerald-50/70"
                      : "border-border bg-card"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-foreground flex items-center gap-1.5">
                      <Flame className="size-4 text-emerald-600" />
                      {bn.tournament.ongoing}
                    </span>
                    {step3Data.status === "ONGOING" && <CheckCircle2 className="size-4 text-emerald-600" />}
                  </div>
                  <p className="text-xs text-muted-foreground leading-snug">
                    {bn.tournament.statusOngoing}
                  </p>
                </div>

                <div
                  onClick={() => setStep3Data({ ...step3Data, status: "DRAFT" })}
                  className={`cursor-pointer rounded-xl p-4 border-2 transition-all space-y-1.5 ${
                    step3Data.status === "DRAFT"
                      ? "border-emerald-600 bg-emerald-50/70"
                      : "border-border bg-card"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-foreground flex items-center gap-1.5">
                      <Lock className="size-4 text-slate-500" />
                      {bn.tournament.draft}
                    </span>
                    {step3Data.status === "DRAFT" && <CheckCircle2 className="size-4 text-emerald-600" />}
                  </div>
                  <p className="text-xs text-muted-foreground leading-snug">
                    {bn.tournament.statusDraft}
                  </p>
                </div>
              </div>
            </div>

            {/* Public Registration Open Toggle */}
            <div className="rounded-xl border border-border p-4 bg-muted/20 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Globe className="size-4 text-emerald-600" />
                  {bn.tournament.publicRegistrationLabel}
                </span>
                <input
                  type="checkbox"
                  checked={step3Data.publicRegistrationOpen}
                  onChange={(e) =>
                    setStep3Data({ ...step3Data, publicRegistrationOpen: e.target.checked })
                  }
                  className="size-4 accent-emerald-600"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {bn.tournament.publicRegistrationDesc}
              </p>
            </div>

            {/* Custom Slug Input */}
            <div>
              <label className="block text-sm font-semibold text-foreground mb-1">
                {bn.tournament.slugLabel}
              </label>
              <input
                type="text"
                value={step3Data.customSlug}
                onChange={(e) => setStep3Data({ ...step3Data, customSlug: e.target.value })}
                placeholder={bn.tournament.slugPlaceholder}
                className="w-full rounded-md border border-input bg-background px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                খালি রাখলে টুর্নামেন্টের নাম থেকে স্বয়ংক্রিয়ভাবে ইউনিক লিংক তৈরি হবে।
              </p>
            </div>

            {/* Summary Review Card */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2 text-xs text-emerald-950">
              <div className="font-bold text-sm flex items-center gap-1.5 text-emerald-900">
                <Sparkles className="size-4 text-emerald-600" />
                টুর্নামেন্টের সারসংক্ষেপ
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <span className="font-semibold">নাম:</span> {step1Data.name}
                </div>
                <div>
                  <span className="font-semibold">ফরম্যাট:</span> {bn.tournament.formatKnockout}
                </div>
                <div>
                  <span className="font-semibold">খেলোয়াড়:</span> {toBengaliDigits(step2Data.playersPerTeam)} জন
                </div>
                <div>
                  <span className="font-semibold">ওভার:</span> {toBengaliDigits(step2Data.oversPerInnings)} ওভার (কোটা: {toBengaliDigits(step2Data.maxOversPerBowler)})
                </div>
              </div>
            </div>

            {submitError && (
              <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="size-4 text-rose-600 shrink-0" />
                <p className="font-semibold">{submitError}</p>
              </div>
            )}
          </CardContent>
          <CardFooter className="flex justify-between pt-4 border-t border-border">
            <Button variant="outline" onClick={() => setCurrentStep(2)} className="gap-1.5">
              <ArrowLeft className="size-4" />
              {bn.common.back}
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2 px-6"
            >
              {isSubmitting ? bn.common.loading : bn.tournament.createTournament}
              <CheckCircle2 className="size-4" />
            </Button>
          </CardFooter>
        </Card>
      )}
    </div>
  );
}

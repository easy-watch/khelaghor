"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { TournamentStatus } from "@prisma/client";
import { bn } from "@/lib/i18n/bn";
import { Button } from "@/components/ui/button";
import { InfoHint } from "@/components/ui/info-hint";
import {
  Globe,
  Lock,
  Save,
  AlertTriangle,
  CheckCircle2,
  Archive,
  Flag,
} from "lucide-react";

export interface TournamentSettingsInitialData {
  id: string;
  name: string;
  venue: string | null;
  district: string | null;
  upazila: string | null;
  startDate: string | null;
  status: TournamentStatus;
  publicRegistrationOpen: boolean;
}

interface TournamentSettingsPanelProps {
  tournament: TournamentSettingsInitialData;
  isOwner: boolean;
}

export function TournamentSettingsPanel({
  tournament,
  isOwner,
}: TournamentSettingsPanelProps) {
  const router = useRouter();
  const [name, setName] = useState(tournament.name);
  const [venue, setVenue] = useState(tournament.venue ?? "");
  const [district, setDistrict] = useState(tournament.district ?? "");
  const [upazila, setUpazila] = useState(tournament.upazila ?? "");
  const [startDate, setStartDate] = useState(
    tournament.startDate ? tournament.startDate.slice(0, 10) : ""
  );
  const [status, setStatus] = useState<TournamentStatus>(tournament.status);
  const [publicRegistrationOpen, setPublicRegistrationOpen] = useState(
    tournament.publicRegistrationOpen
  );

  const [isSaving, setIsSaving] = useState(false);
  const [pendingDangerAction, setPendingDangerAction] = useState<
    "COMPLETED" | "ARCHIVED" | null
  >(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  if (!isOwner) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-sm text-muted-foreground">
        {bn.auth.forbiddenOwnerOnly}
      </div>
    );
  }

  const patchTournament = async (payload: Record<string, unknown>, successMsg: string) => {
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/tournaments/${tournament.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || bn.common.error);
      }
      if (data.tournament?.status) {
        setStatus(data.tournament.status);
      }
      if (typeof data.tournament?.publicRegistrationOpen === "boolean") {
        setPublicRegistrationOpen(data.tournament.publicRegistrationOpen);
      }
      setPendingDangerAction(null);
      setFeedback({ type: "success", text: successMsg });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : bn.common.error,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    await patchTournament(
      {
        name: name.trim(),
        venue: venue.trim() || null,
        district: district.trim() || null,
        upazila: upazila.trim() || null,
        startDate: startDate || null,
      },
      "তথ্য সংরক্ষিত হয়েছে"
    );
  };

  return (
    <div className="space-y-5 min-w-0">
      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="size-4 shrink-0 text-rose-600" />
          )}
          <span className="min-w-0 break-words">{feedback.text}</span>
        </div>
      )}

      {/* Publication & Public Registration Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="text-sm font-bold text-foreground">
              প্রকাশনা ও নিবন্ধন
            </h2>
            <InfoHint
              content="খসড়া টুর্নামেন্ট প্রকাশ করলে পাবলিক পেজে সবাই ম্যাচ সূচি ও স্কোরকার্ড দেখতে পারবেন।"
              side="top"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(status === "DRAFT" || status === "REGISTRATION_OPEN" || status === "ARCHIVED") && (
              <Button
                type="button"
                size="sm"
                disabled={isSaving}
                onClick={() =>
                  patchTournament({ status: "ONGOING" }, "টুর্নামেন্ট প্রকাশিত হয়েছে")
                }
                className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 gap-1.5"
              >
                <Globe className="size-3.5" />
                <span>প্রকাশ করুন</span>
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              variant={publicRegistrationOpen ? "outline" : "default"}
              disabled={isSaving}
              onClick={() =>
                patchTournament(
                  { publicRegistrationOpen: !publicRegistrationOpen },
                  publicRegistrationOpen
                    ? "উন্মুক্ত নিবন্ধন বন্ধ হয়েছে"
                    : "উন্মুক্ত নিবন্ধন চালু হয়েছে"
                )
              }
              className={
                publicRegistrationOpen
                  ? "min-h-[44px] rounded-xl text-xs font-semibold px-4 gap-1.5 border-slate-300"
                  : "min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 gap-1.5"
              }
            >
              {publicRegistrationOpen ? (
                <>
                  <Lock className="size-3.5" />
                  <span>নিবন্ধন বন্ধ</span>
                </>
              ) : (
                <>
                  <Globe className="size-3.5" />
                  <span>নিবন্ধন চালু</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Status Danger Actions (Complete / Archive) with Visible Warning */}
        {status === "ONGOING" && (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isSaving}
                onClick={() => setPendingDangerAction("COMPLETED")}
                className="min-h-[44px] rounded-xl text-xs font-semibold px-3.5 gap-1.5 border-amber-300 text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300"
              >
                <Flag className="size-3.5" />
                <span>সমাপ্ত করুন</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isSaving}
                onClick={() => setPendingDangerAction("ARCHIVED")}
                className="min-h-[44px] rounded-xl text-xs font-semibold px-3.5 gap-1.5 border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
              >
                <Archive className="size-3.5" />
                <span>আর্কাইভ করুন</span>
              </Button>
            </div>

            {pendingDangerAction && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200 font-medium">
                  <AlertTriangle className="size-4 shrink-0 text-amber-600 mt-0.5" />
                  <p>
                    {pendingDangerAction === "ARCHIVED"
                      ? "আর্কাইভ করলে টুর্নামেন্টটি পাবলিক পেজ থেকে লুকানো হবে এবং দর্শকরা আর দেখতে পারবেন না। নিশ্চিত?"
                      : "টুর্নামেন্ট সমাপ্ত হিসেবে চিহ্নিত করলে এটি চলমান তালিকা থেকে সমাপ্ত অবস্থায় চলে যাবে। নিশ্চিত?"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={isSaving}
                    onClick={() =>
                      patchTournament(
                        { status: pendingDangerAction },
                        pendingDangerAction === "ARCHIVED"
                          ? "টুর্নামেন্ট আর্কাইভ হয়েছে"
                          : "টুর্নামেন্ট সমাপ্ত হয়েছে"
                      )
                    }
                    className="min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-4"
                  >
                    নিশ্চিত করুন
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSaving}
                    onClick={() => setPendingDangerAction(null)}
                    className="min-h-[44px] rounded-xl text-xs px-4"
                  >
                    {bn.common.cancel}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Basic Info Edit Form */}
      <form
        onSubmit={handleSaveDetails}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-xs"
      >
        <h2 className="text-sm font-bold text-foreground">টুর্নামেন্টের তথ্য</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="block text-xs font-semibold text-foreground">
              {bn.tournament.nameLabel}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={3}
              className="w-full min-h-[44px] rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label className="block text-xs font-semibold text-foreground">
              {bn.tournament.venueLabel}
            </label>
            <input
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder={bn.tournament.venuePlaceholder}
              className="w-full min-h-[44px] rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-foreground">
              {bn.tournament.districtLabel}
            </label>
            <input
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder={bn.tournament.districtPlaceholder}
              className="w-full min-h-[44px] rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-foreground">
              {bn.tournament.upazilaLabel}
            </label>
            <input
              type="text"
              value={upazila}
              onChange={(e) => setUpazila(e.target.value)}
              placeholder={bn.tournament.upazilaPlaceholder}
              className="w-full min-h-[44px] rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-foreground">
              {bn.tournament.startDateLabel}
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div className="pt-1">
          <Button
            type="submit"
            disabled={isSaving}
            className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-5 gap-1.5"
          >
            <Save className="size-3.5" />
            <span>সংরক্ষণ করুন</span>
          </Button>
        </div>
      </form>
    </div>
  );
}

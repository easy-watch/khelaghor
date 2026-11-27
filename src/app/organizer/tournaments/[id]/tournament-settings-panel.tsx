"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { TournamentStatus } from "@prisma/client";
import { useDict } from "@/components/i18n/locale-provider";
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
  const dict = useDict();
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
        {dict.auth.forbiddenOwnerOnly}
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
        throw new Error(data.error || dict.common.error);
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
        text: err instanceof Error ? err.message : dict.common.error,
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
      dict.tournamentSettings.savedToast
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
              {dict.tournamentSettings.publicationTitle}
            </h2>
            <InfoHint
              content={dict.tournamentSettings.publicationHint}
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
                  patchTournament({ status: "ONGOING" }, dict.tournamentSettings.publishedToast)
                }
                className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 gap-1.5"
              >
                <Globe className="size-3.5" />
                <span>{dict.tournamentSettings.publishBtn}</span>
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
                    ? dict.tournamentSettings.registrationClosedToast
                    : dict.tournamentSettings.registrationOpenedToast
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
                  <span>{dict.tournamentSettings.closeRegistrationBtn}</span>
                </>
              ) : (
                <>
                  <Globe className="size-3.5" />
                  <span>{dict.tournamentSettings.openRegistrationBtn}</span>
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
                <span>{dict.tournamentSettings.completeBtn}</span>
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
                <span>{dict.tournamentSettings.archiveBtn}</span>
              </Button>
            </div>

            {pendingDangerAction && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200 font-medium">
                  <AlertTriangle className="size-4 shrink-0 text-amber-600 mt-0.5" />
                  <p>
                    {pendingDangerAction === "ARCHIVED"
                      ? dict.tournamentSettings.confirmArchive
                      : dict.tournamentSettings.confirmComplete}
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
                          ? dict.tournamentSettings.archivedToast
                          : dict.tournamentSettings.completedToast
                      )
                    }
                    className="min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-4"
                  >
                    {dict.tournamentSettings.confirmBtn}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSaving}
                    onClick={() => setPendingDangerAction(null)}
                    className="min-h-[44px] rounded-xl text-xs px-4"
                  >
                    {dict.common.cancel}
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
        <h2 className="text-sm font-bold text-foreground">{dict.tournamentSettings.infoTitle}</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="block text-xs font-semibold text-foreground">
              {dict.tournament.nameLabel}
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
              {dict.tournament.venueLabel}
            </label>
            <input
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder={dict.tournament.venuePlaceholder}
              className="w-full min-h-[44px] rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-foreground">
              {dict.tournament.districtLabel}
            </label>
            <input
              type="text"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder={dict.tournament.districtPlaceholder}
              className="w-full min-h-[44px] rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-foreground">
              {dict.tournament.upazilaLabel}
            </label>
            <input
              type="text"
              value={upazila}
              onChange={(e) => setUpazila(e.target.value)}
              placeholder={dict.tournament.upazilaPlaceholder}
              className="w-full min-h-[44px] rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-foreground">
              {dict.tournament.startDateLabel}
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
            <span>{dict.tournamentSettings.saveBtn}</span>
          </Button>
        </div>
      </form>
    </div>
  );
}

"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Plus, ShieldCheck, Trophy, User } from "lucide-react";
import { useDict } from "@/components/i18n/locale-provider";
import { RequestAccessButton } from "@/components/organizer/request-access-button";
import { organizerSignOutAction } from "@/app/organizer/actions";

export interface ProfileTournamentItem {
  id: string;
  name: string;
  slug: string;
  status: string;
}

interface ProfileClientProps {
  user: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
  isFounder: boolean;
  canCreateTournament: boolean;
  tournaments: ProfileTournamentItem[];
  activeTab: "profile" | "provider";
  providerContent?: React.ReactNode;
}

export function ProfileClient({
  user,
  isFounder,
  canCreateTournament,
  tournaments,
  activeTab,
  providerContent,
}: ProfileClientProps) {
  const dict = useDict();
  const router = useRouter();

  const displayName = user.name?.trim() || dict.organizerHeader.organizerBadge;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          {dict.profile.pageTitle}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {dict.profile.pageSubtitle}
        </p>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label={dict.profile.pageTitle}
        className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "profile"}
          onClick={() => router.push("/profile")}
          className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === "profile"
              ? "bg-emerald-600 text-white shadow-xs"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          }`}
        >
          <User className="size-4" />
          <span>{dict.profile.profileTab}</span>
        </button>

        {isFounder && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "provider"}
            onClick={() => router.push("/profile?tab=provider")}
            className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors cursor-pointer ${
              activeTab === "provider"
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            }`}
          >
            <ShieldCheck className="size-4" />
            <span>{dict.profile.providerTab}</span>
          </button>
        )}
      </div>

      {/* Tab Panels */}
      {activeTab === "provider" ? (
        <div>{providerContent}</div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {/* Account Info Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-5">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {dict.profile.accountSection}
            </h2>

            <div className="flex items-center gap-4">
              {user.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.image}
                  alt={displayName}
                  className="h-14 w-14 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-lg font-bold">
                  {displayName.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                    {displayName}
                  </p>
                  <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-300">
                    {isFounder ? dict.profile.roleFounder : dict.profile.roleOrganizer}
                  </span>
                </div>
                {user.email && (
                  <p className="text-sm text-slate-500 dark:text-slate-400 truncate">
                    {user.email}
                  </p>
                )}
              </div>
            </div>

            {/* Tournament Creation Access */}
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {dict.profile.accessSection}
              </p>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                {canCreateTournament ? dict.profile.accessGranted : dict.profile.accessRequired}
              </p>
              {!canCreateTournament && <RequestAccessButton />}
            </div>

            {/* Sign Out */}
            <form action={organizerSignOutAction}>
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70 transition-colors cursor-pointer"
              >
                <LogOut className="size-4" />
                <span>{dict.auth.signOut}</span>
              </button>
            </form>
          </section>

          {/* My Tournaments Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {dict.profile.myTournamentsSection}
              </h2>
              {canCreateTournament && (
                <Link
                  href="/organizer/tournaments/new"
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-500 transition-colors"
                >
                  <Plus className="size-3.5" />
                  <span>{dict.profile.createTournament}</span>
                </Link>
              )}
            </div>

            {tournaments.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                {dict.profile.noTournaments}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {tournaments.map((t) => (
                  <li key={t.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-2.5">
                      <Trophy className="size-4 text-emerald-600 shrink-0" />
                      <Link
                        href={`/organizer/tournaments/${t.id}`}
                        className="text-sm font-semibold text-slate-800 dark:text-slate-100 hover:text-emerald-600 truncate"
                      >
                        {t.name}
                      </Link>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                      {t.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

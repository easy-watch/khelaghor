import React, { Suspense } from "react";
import Link from "next/link";
import { auth, signIn } from "@/auth";
import { db } from "@/lib/db";
import { bn, type Dictionary } from "@/lib/i18n/bn";
import { getDictionary } from "@/lib/i18n/config";
import { getServerLocale } from "@/lib/i18n/server";
import { OrganizerProfileMenu } from "@/components/organizer/organizer-profile-menu";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { HeaderCricketBackdrop } from "@/components/public/header-cricket-backdrop";
import {
  OrganizerDashboardClient,
  OrganizerTournamentItem,
} from "./organizer-dashboard-client";
import { Button } from "@/components/ui/button";
import { LogIn, Trophy, Home } from "lucide-react";

function OrganizerTopHeader({
  user,
  dict,
}: {
  user?: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
  } | null;
  dict: Dictionary;
}) {
  return (
    <header className="sticky top-0 z-30 relative overflow-hidden bg-emerald-950 text-white border-b border-emerald-800/60 shadow-sm">
      <HeaderCricketBackdrop />
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3 [&_a]:text-white [&_a:hover]:text-amber-300">
        <Link
          href="/organizer"
          aria-label={dict.organizerHeader.myTournaments}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-extrabold text-emerald-700 dark:text-emerald-400 tracking-tight shrink-0"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white shrink-0">
            <Trophy className="size-3.5" />
          </span>
          <span>{dict.app.name}</span>
        </Link>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <Link
            href="/"
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-2.5 sm:px-3 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            <Home className="size-3.5 text-slate-500 shrink-0" />
            <span className="hidden sm:inline">{dict.organizerDashboard.publicHomeLink}</span>
          </Link>

          <LanguageToggle />

          {user && <OrganizerProfileMenu user={user} />}
        </div>
      </div>
    </header>
  );
}

async function OrganizerDashboardContent() {
  const [session, locale] = await Promise.all([auth(), getServerLocale()]);
  const dict = getDictionary(locale);

  if (!session?.user?.id) {
    return (
      <>
        <OrganizerTopHeader dict={dict} />
        <div className="max-w-md mx-auto px-4 py-12">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs text-center space-y-5">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Trophy className="size-6" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                {dict.auth.organizerPanel}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {dict.organizerDashboard.signInPrompt}
              </p>
            </div>
            <form
              action={async () => {
                "use server";
                await signIn("google");
              }}
            >
              <Button
                type="submit"
                className="w-full min-h-[44px] rounded-xl gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
              >
                <LogIn className="h-4 w-4" />
                {dict.auth.signInWithGoogle}
              </Button>
            </form>
          </div>
        </div>
      </>
    );
  }

  const rawTournaments = await db.tournament.findMany({
    where: {
      deletedAt: null,
      staff: {
        some: {
          userId: session.user.id,
          isActive: true,
        },
      },
    },
    select: {
      id: true,
      slug: true,
      name: true,
      format: true,
      status: true,
      pitchType: true,
      district: true,
      upazila: true,
      startDate: true,
      _count: {
        select: {
          teams: { where: { deletedAt: null, approvalStatus: "APPROVED" } },
          matches: { where: { deletedAt: null } },
        },
      },
      matches: {
        where: {
          deletedAt: null,
          status: "LIVE",
          isBye: false,
        },
        select: {
          id: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  const tournaments: OrganizerTournamentItem[] = rawTournaments.map((t) => ({
    id: t.id,
    slug: t.slug,
    name: t.name,
    format: t.format,
    status: t.status,
    pitchType: t.pitchType,
    district: t.district,
    upazila: t.upazila,
    startDate: t.startDate ? t.startDate.toISOString() : null,
    approvedTeamCount: t._count.teams,
    matchCount: t._count.matches,
    liveMatchCount: t.matches.length,
  }));

  return (
    <>
      <OrganizerTopHeader
        dict={dict}
        user={{
          name: session.user.name,
          email: session.user.email,
          image: session.user.image,
        }}
      />
      <OrganizerDashboardClient tournaments={tournaments} />
    </>
  );
}

export default function OrganizerPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <Suspense
        fallback={
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 text-center text-sm text-slate-500">
            {bn.common.loading}
          </div>
        }
      >
        <OrganizerDashboardContent />
      </Suspense>
    </div>
  );
}

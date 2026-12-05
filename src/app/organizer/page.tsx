import React, { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { bn, type Dictionary } from "@/lib/i18n/bn";
import { getDictionary } from "@/lib/i18n/config";
import { getServerLocale } from "@/lib/i18n/server";
import { canCreateTournament } from "@/lib/auth/tournament-permission";
import { OrganizerProfileMenu } from "@/components/organizer/organizer-profile-menu";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { HeaderCricketBackdrop } from "@/components/public/header-cricket-backdrop";
import {
  OrganizerDashboardClient,
  OrganizerTournamentItem,
} from "./organizer-dashboard-client";
import { Trophy, Home } from "lucide-react";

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
    <header className="sticky top-0 z-30 relative bg-emerald-950 text-white border-b border-emerald-800/60 shadow-sm">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <HeaderCricketBackdrop />
      </div>
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
        <Link
          href="/organizer"
          aria-label={dict.organizerHeader.myTournaments}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-extrabold text-white hover:text-amber-300 tracking-tight shrink-0"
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
    redirect("/");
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

  const mayCreateTournament = await canCreateTournament(session);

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
      <OrganizerDashboardClient
        tournaments={tournaments}
        canCreateTournament={mayCreateTournament}
      />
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

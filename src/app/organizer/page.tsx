import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { bn } from "@/lib/i18n/bn";
import { canCreateTournament } from "@/lib/auth/tournament-permission";
import {
  OrganizerDashboardClient,
  OrganizerTournamentItem,
} from "./organizer-dashboard-client";

async function OrganizerDashboardContent() {
  const session = await auth();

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
    <OrganizerDashboardClient
      tournaments={tournaments}
      canCreateTournament={mayCreateTournament}
    />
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

import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { isFounderEmail } from "@/lib/auth/founder";
import { canCreateTournament } from "@/lib/auth/tournament-permission";
import { getFounderStats } from "@/lib/analytics/analytics-service";
import { getServerLocale } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n/config";
import {
  FounderForbiddenView,
  FounderStatsSkeleton,
  FounderStatsView,
} from "@/app/founder/founder-stats-view";
import { ProfileClient } from "./profile-client";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  const dict = getDictionary(locale);
  return {
    title: `${dict.profile.pageTitle} | ${dict.app.name}`,
    description: dict.profile.pageSubtitle,
    robots: { index: false, follow: false },
  };
}

interface ProfilePageProps {
  searchParams: Promise<{ tab?: string }>;
}

async function ProfileContent({ searchParams }: ProfilePageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/organizer/login?callbackUrl=/profile");
  }

  const resolvedParams = await searchParams;
  const activeTab = resolvedParams.tab === "provider" ? "provider" : "profile";
  const isFounder = isFounderEmail(session.user.email);

  if (activeTab === "provider" && !isFounder) {
    return <FounderForbiddenView />;
  }

  const [mayCreate, tournaments, founderStats] = await Promise.all([
    canCreateTournament(session),
    db.tournament.findMany({
      where: { organizerId: session.user.id },
      select: { id: true, name: true, slug: true, status: true },
      orderBy: { createdAt: "desc" },
    }),
    activeTab === "provider" && isFounder ? getFounderStats() : Promise.resolve(null),
  ]);

  return (
    <ProfileClient
      user={{
        name: session.user.name,
        email: session.user.email,
        image: session.user.image,
      }}
      isFounder={isFounder}
      canCreateTournament={mayCreate}
      tournaments={tournaments}
      activeTab={activeTab}
      providerContent={founderStats ? <FounderStatsView stats={founderStats} /> : undefined}
    />
  );
}

export default function ProfilePage({ searchParams }: ProfilePageProps) {
  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 px-4 py-8">
      <Suspense fallback={<FounderStatsSkeleton />}>
        <ProfileContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

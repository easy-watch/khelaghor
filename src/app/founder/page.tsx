import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { checkFounderAuthority } from "@/lib/auth/founder";
import { getFounderStats } from "@/lib/analytics/analytics-service";
import {
  FounderStatsView,
  FounderForbiddenView,
  FounderStatsSkeleton,
} from "./founder-stats-view";

import type { Metadata } from "next";
import { getServerLocale } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n/config";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  const dict = getDictionary(locale);
  return {
    title: `${dict.founder.pageTitle} | ${dict.app.name}`,
    description: dict.founder.pageSubtitle,
    robots: {
      index: false,
      follow: false,
    },
  };
}

async function FounderProtectedContent() {
  const session = await auth();
  const authResult = checkFounderAuthority(session);

  if (!authResult.authorized) {
    if (authResult.status === 401) {
      redirect("/organizer");
    }
    // Explicit 403 Forbidden for non-founders — never leak platform metrics to regular organizers
    return <FounderForbiddenView />;
  }

  const stats = await getFounderStats();
  return <FounderStatsView stats={stats} />;
}

export default function FounderPage() {
  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 px-4 py-8">
      <Suspense fallback={<FounderStatsSkeleton />}>
        <FounderProtectedContent />
      </Suspense>
    </main>
  );
}

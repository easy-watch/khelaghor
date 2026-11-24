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

export const metadata = {
  title: "ফাউন্ডার অ্যানালিটিক্স | খেলাঘর",
  description: "খেলাঘর প্ল্যাটফর্ম মেট্রিক্স ও গ্রোথ ট্র্যাকার",
  robots: {
    index: false,
    follow: false,
  },
};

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

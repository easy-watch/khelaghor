import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getMatchForQuickResult } from "@/lib/match/quick-result-service";
import { QuickResultForm } from "./quick-result-form";
import { getServerLocale } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n/config";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  const dict = getDictionary(locale);
  return {
    title: `${dict.quickResult.title} | ${dict.app.name}`,
    robots: {
      index: false,
      follow: false,
    },
  };
}

interface QuickResultPageProps {
  params: Promise<{ id: string; matchId: string }>;
}

async function QuickResultDetail({
  params,
}: {
  params: Promise<{ id: string; matchId: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/organizer");
  }

  const { id: tournamentId, matchId } = await params;

  let data;
  try {
    data = await getMatchForQuickResult({
      tournamentId,
      matchId,
      userId: session.user.id,
    });
  } catch (error) {
    console.error("Failed to load match for quick result:", error);
    notFound();
  }

  return (
    <div className="min-h-screen bg-slate-50/50 dark:bg-slate-950 pb-16 font-sans">
      <QuickResultForm
        tournamentId={tournamentId}
        matchId={matchId}
        initialData={data}
      />
    </div>
  );
}

export default function QuickResultPage({ params }: QuickResultPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-muted-foreground">
          {"..."}
        </div>
      }
    >
      <QuickResultDetail params={params} />
    </Suspense>
  );
}

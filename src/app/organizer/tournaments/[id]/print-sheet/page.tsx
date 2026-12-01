import React, { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getServerLocale } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n/config";
import {
  getScoresheetData,
  ScoresheetServiceError,
} from "@/lib/print/scoresheet-service";
import { ScoresheetPrintView } from "@/components/print/scoresheet-print-view";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  const dict = getDictionary(locale);
  return {
    title: `${dict.scoresheet.printBtn} | ${dict.app.name}`,
    robots: {
      index: false,
      follow: false,
    },
  };
}

interface PrintSheetPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ matchId?: string }>;
}

async function PrintSheetContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ matchId?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/organizer");
  }

  const { id: tournamentId } = await params;
  const { matchId } = await searchParams;

  let data;
  try {
    data = await getScoresheetData(
      tournamentId,
      matchId,
      session.user.id
    );
  } catch (error) {
    if (error instanceof ScoresheetServiceError) {
      if (error.status === 404) {
        notFound();
      }
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
          <div className="max-w-md w-full bg-white border border-rose-200 rounded-xl p-6 text-center space-y-4 shadow-xs">
            <h2 className="text-base font-bold text-rose-700">
              {error.message}
            </h2>
            <Link
              href={`/organizer/tournaments/${tournamentId}`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              {"←"}
            </Link>
          </div>
        </div>
      );
    }
    throw error;
  }

  return <ScoresheetPrintView data={data} />;
}

export default function OrganizerPrintSheetPage({
  params,
  searchParams,
}: PrintSheetPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center p-8 text-sm text-muted-foreground bg-slate-50">
          {"..."}
        </div>
      }
    >
      <PrintSheetContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

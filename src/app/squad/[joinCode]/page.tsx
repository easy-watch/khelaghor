import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTeamByJoinCode, TeamServiceError } from "@/lib/team/team-service";
import { SquadForm } from "./squad-form";
import { bn } from "@/lib/i18n/bn";
import { getDictionary } from "@/lib/i18n/config";
import { getServerLocale } from "@/lib/i18n/server";
import { LanguageToggle } from "@/components/i18n/language-toggle";

export const metadata: Metadata = {
  title: `${bn.squad.captainSquadTitle} | ${bn.app.name}`,
  robots: {
    index: false,
    follow: false,
  },
};

interface SquadPageProps {
  params: Promise<{ joinCode: string }>;
}

async function SquadContent({ params }: SquadPageProps) {
  const { joinCode } = await params;
  const locale = await getServerLocale();
  const dict = getDictionary(locale);

  let data;
  try {
    data = await getTeamByJoinCode(joinCode);
  } catch (error) {
    if (error instanceof TeamServiceError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  const rules = data.tournament.rulesJson as { playersPerTeam?: number } | null;
  const playersPerTeam = rules?.playersPerTeam ?? 9;

  return (
    <div className="min-h-screen bg-slate-50/60 py-6 px-3 sm:px-4 dark:bg-slate-950 font-sans">
      <div className="mx-auto max-w-lg space-y-4">
        <div className="flex justify-end">
          <LanguageToggle />
        </div>
        {/* Header Branding */}
        <div className="text-center space-y-1">
          <span className="inline-block text-xs font-bold tracking-wider text-emerald-600 uppercase">
            {dict.app.name} • {dict.squad.captainSquadTitle}
          </span>
          <h1 className="text-xl font-black tracking-tight text-foreground sm:text-2xl">
            {data.team.name}
          </h1>
          <p className="text-xs text-muted-foreground">
            {data.tournament.name}
          </p>
        </div>

        <SquadForm
          joinCode={joinCode}
          team={data.team}
          tournament={{
            id: data.tournament.id,
            name: data.tournament.name,
            slug: data.tournament.slug,
            pitchType: data.tournament.pitchType,
            playersPerTeam,
          }}
          initialSquad={data.squad}
          isLocked={data.isLocked}
        />
      </div>
    </div>
  );
}

export default function SquadPage({ params }: SquadPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50/60 dark:bg-slate-950 py-12 text-center text-sm text-muted-foreground font-sans">
          {bn.common.loading}
        </div>
      }
    >
      <SquadContent params={params} />
    </Suspense>
  );
}

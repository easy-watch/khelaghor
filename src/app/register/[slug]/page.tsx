import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { RegisterForm } from "./register-form";
import { bn } from "@/lib/i18n/bn";
import { getDictionary } from "@/lib/i18n/config";
import { getServerLocale } from "@/lib/i18n/server";
import { LanguageToggle } from "@/components/i18n/language-toggle";

export const metadata: Metadata = {
  title: `${bn.registration.publicRegTitle} | ${bn.app.name}`,
  robots: {
    index: false,
    follow: false,
  },
};

interface RegisterPageProps {
  params: Promise<{ slug: string }>;
}

async function RegisterContent({ params }: RegisterPageProps) {
  const [{ slug }, locale] = await Promise.all([params, getServerLocale()]);
  const dict = getDictionary(locale);

  const tournament = await db.tournament.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      venue: true,
      pitchType: true,
      rulesJson: true,
      publicRegistrationOpen: true,
      status: true,
      deletedAt: true,
    },
  });

  if (!tournament || tournament.deletedAt) {
    notFound();
  }

  const rules = tournament.rulesJson as { playersPerTeam?: number } | null;
  const playersPerTeam = rules?.playersPerTeam ?? 9;

  return (
    <div className="min-h-screen bg-slate-50/60 py-6 px-3 sm:px-4 dark:bg-slate-950 font-sans">
      <div className="mx-auto max-w-lg space-y-4">
        <div className="flex justify-end">
          <LanguageToggle />
        </div>
        <div className="text-center space-y-1">
          <span className="inline-block text-xs font-bold tracking-wider text-emerald-600 uppercase">
            {dict.app.name} • {dict.registration.publicRegTitle}
          </span>
          <h1 className="text-xl font-black tracking-tight text-foreground sm:text-2xl">
            {tournament.name}
          </h1>
          <p className="text-xs text-muted-foreground">
            {dict.registration.publicRegDesc}
          </p>
        </div>

        <RegisterForm
          tournament={{
            id: tournament.id,
            slug: tournament.slug,
            name: tournament.name,
            venue: tournament.venue,
            pitchType: tournament.pitchType,
            playersPerTeam,
            publicRegistrationOpen: tournament.publicRegistrationOpen,
          }}
        />
      </div>
    </div>
  );
}

export default function RegisterPage({ params }: RegisterPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-muted-foreground">
          {bn.common.loading}
        </div>
      }
    >
      <RegisterContent params={params} />
    </Suspense>
  );
}

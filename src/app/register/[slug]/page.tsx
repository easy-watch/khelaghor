import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { RegisterForm } from "./register-form";
import { bn } from "@/lib/i18n/bn";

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
  const { slug } = await params;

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
    <div className="min-h-screen bg-slate-50/50 py-6 px-3 sm:px-6 dark:bg-slate-950">
      <div className="mx-auto max-w-lg space-y-4">
        <div className="text-center space-y-1">
          <span className="inline-block text-xs font-bold tracking-wider text-emerald-600 uppercase">
            {bn.app.name} • {bn.registration.publicRegTitle}
          </span>
          <h1 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
            {bn.registration.publicRegTitle}
          </h1>
          <p className="text-xs text-muted-foreground">
            {bn.registration.publicRegDesc}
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

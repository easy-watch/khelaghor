import { Suspense } from "react";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { canCreateTournament } from "@/lib/auth/tournament-permission";
import { getServerLocale } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n/config";
import CreateTournamentWizardPage from "./wizard";
import { RequestAccessButton } from "@/components/organizer/request-access-button";

async function CreateTournamentContent() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/organizer/login?callbackUrl=/organizer/tournaments/new");
  }

  if (!(await canCreateTournament(session))) {
    const locale = await getServerLocale();
    const dict = getDictionary(locale);
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-slate-950 px-4 py-12">
        <section className="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-xs dark:border-amber-900 dark:bg-slate-900">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {dict.founder.permissionRequiredTitle}
          </h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            {dict.founder.permissionRequiredDescription}
          </p>
          <RequestAccessButton />
          <Link
            href="/organizer"
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-500"
          >
            {dict.founder.backToOrganizer}
          </Link>
        </section>
      </main>
    );
  }

  return <CreateTournamentWizardPage />;
}

export default function CreateTournamentPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 dark:bg-slate-950" />}>
      <CreateTournamentContent />
    </Suspense>
  );
}

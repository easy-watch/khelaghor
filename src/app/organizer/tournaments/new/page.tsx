import { Suspense } from "react";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import CreateTournamentWizardPage from "./wizard";

async function CreateTournamentContent() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/organizer/login?callbackUrl=/organizer/tournaments/new");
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

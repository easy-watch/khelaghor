"use client";

export default function OrganizerTournamentError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-xl font-bold text-foreground">টুর্নামেন্ট লোড করা যায়নি</h1>
      <p className="text-sm text-muted-foreground">আপনার সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।</p>
      <button type="button" onClick={retry} className="rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white">
        আবার চেষ্টা করুন
      </button>
    </main>
  );
}

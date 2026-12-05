"use client";

export default function PublicTournamentError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-xl font-bold text-foreground">টুর্নামেন্টটি দেখানো যাচ্ছে না</h1>
      <p className="text-sm text-muted-foreground">সাময়িক সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।</p>
      <button type="button" onClick={retry} className="rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white">আবার চেষ্টা করুন</button>
    </main>
  );
}

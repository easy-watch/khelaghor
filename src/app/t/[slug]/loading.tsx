export default function PublicTournamentLoading() {
  return (
    <main aria-label="টুর্নামেন্ট লোড হচ্ছে" className="mx-auto w-full max-w-4xl space-y-5 px-4 py-6">
      <div className="h-44 animate-pulse rounded-2xl bg-muted" />
      <div className="h-12 animate-pulse rounded-xl bg-muted" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="h-32 animate-pulse rounded-xl bg-muted" />
        <div className="h-32 animate-pulse rounded-xl bg-muted" />
      </div>
    </main>
  );
}

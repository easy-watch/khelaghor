export default function MatchLoading() {
  return (
    <main aria-label="ম্যাচ লোড হচ্ছে" className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6">
      <div className="h-10 w-40 animate-pulse rounded-lg bg-muted" />
      <div className="h-44 animate-pulse rounded-2xl bg-muted" />
      <div className="h-64 animate-pulse rounded-2xl bg-muted" />
    </main>
  );
}

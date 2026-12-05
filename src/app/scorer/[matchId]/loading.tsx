export default function ScorerLoading() {
  return (
    <main aria-label="স্কোরার প্যানেল লোড হচ্ছে" className="mx-auto w-full max-w-4xl space-y-5 px-4 py-6">
      <div className="h-12 animate-pulse rounded-xl bg-muted" />
      <div className="h-36 animate-pulse rounded-2xl bg-muted" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-24 animate-pulse rounded-xl bg-muted" />
        <div className="h-24 animate-pulse rounded-xl bg-muted" />
      </div>
      <div className="h-60 animate-pulse rounded-2xl bg-muted" />
    </main>
  );
}

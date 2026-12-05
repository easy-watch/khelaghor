export default function OrganizerLoading() {
  return (
    <main
      aria-label="আয়োজক প্যানেল লোড হচ্ছে"
      className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6"
    >
      <div className="h-12 animate-pulse rounded-xl bg-muted" />
      <div className="h-10 w-2/3 animate-pulse rounded-xl bg-muted" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="h-36 animate-pulse rounded-2xl bg-muted" />
        <div className="h-36 animate-pulse rounded-2xl bg-muted" />
      </div>
    </main>
  );
}

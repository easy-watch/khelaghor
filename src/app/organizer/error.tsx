"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function OrganizerError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-xl font-bold text-foreground">আয়োজক প্যানেল লোড হয়নি</h1>
      <p className="text-sm text-muted-foreground">
        সাময়িক সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।
      </p>
      <button
        type="button"
        onClick={retry}
        className="rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white"
      >
        আবার চেষ্টা করুন
      </button>
    </main>
  );
}

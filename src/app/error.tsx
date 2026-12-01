"use client";

import { useEffect } from "react";
import Link from "next/link";
import * as Sentry from "@sentry/nextjs";
import { AlertTriangle, RotateCcw, Home } from "lucide-react";
import { useDict } from "@/components/i18n/locale-provider";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const dict = useDict();

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <main className="flex min-h-[70vh] w-full items-center justify-center px-4 py-10 overflow-x-hidden">
      <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-card p-6 text-center shadow-sm dark:border-rose-900/50">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold text-foreground">
          {dict.errorPages.errorTitle}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground break-words">
          {dict.errorPages.errorDesc}
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-500 active:scale-[0.99] cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>{dict.errorPages.retryBtn}</span>
          </button>

          <Link
            href="/"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 py-3 text-sm font-semibold text-foreground transition hover:bg-muted"
          >
            <Home className="h-4 w-4 shrink-0" />
            <span>{dict.errorPages.homeBtn}</span>
          </Link>
        </div>
      </div>
    </main>
  );
}

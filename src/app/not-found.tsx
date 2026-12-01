"use client";

import Link from "next/link";
import { Home, SearchX } from "lucide-react";
import { useDict } from "@/components/i18n/locale-provider";

export default function NotFoundPage() {
  const dict = useDict();
  return (
    <main className="flex min-h-[75vh] w-full items-center justify-center px-4 py-10 overflow-x-hidden">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
          <SearchX className="h-7 w-7" />
        </div>
        <p className="text-3xl font-extrabold text-emerald-600">
          {dict.errorPages.notFoundCode}
        </p>
        <h1 className="mt-1 text-xl font-bold text-foreground">
          {dict.errorPages.notFoundTitle}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground break-words">
          {dict.errorPages.notFoundDesc}
        </p>

        <div className="mt-6">
          <Link
            href="/"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-500 active:scale-[0.99]"
          >
            <Home className="h-4 w-4 shrink-0" />
            <span>{dict.errorPages.homeBtn}</span>
          </Link>
        </div>
      </div>
    </main>
  );
}

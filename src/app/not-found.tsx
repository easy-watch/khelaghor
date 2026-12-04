"use client";

import Link from "next/link";
import { Home, SearchX } from "lucide-react";
import { useDict } from "@/components/i18n/locale-provider";

export default function NotFoundPage() {
  const dict = useDict();
  return (
    <main className="flex min-h-[80vh] w-full items-center justify-center bg-slate-50 px-4 py-10 overflow-x-hidden">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200/80 bg-white text-center shadow-xl">
        <div className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 px-6 py-8 text-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full bg-emerald-500/20 blur-3xl"
          />
          <div className="relative z-10 mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-white/10 border border-white/15 text-amber-300 backdrop-blur-xs">
            <SearchX className="size-7" />
          </div>
          <p className="relative z-10 text-3xl font-extrabold text-amber-300">
            {dict.errorPages.notFoundCode}
          </p>
          <h1 className="relative z-10 mt-1 text-xl font-extrabold text-white">
            {dict.errorPages.notFoundTitle}
          </h1>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-slate-600 break-words leading-relaxed">
            {dict.errorPages.notFoundDesc}
          </p>

          <Link
            href="/"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99]"
          >
            <Home className="h-4 w-4 shrink-0" />
            <span>{dict.errorPages.homeBtn}</span>
          </Link>
        </div>
      </div>
    </main>
  );
}

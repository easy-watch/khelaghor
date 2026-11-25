"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Hind_Siliguri } from "next/font/google";
import * as Sentry from "@sentry/nextjs";
import { bn } from "@/lib/i18n/bn";

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "600", "700"],
  display: "swap",
});

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="bn" className={hindSiliguri.className}>
      <body className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center px-4 py-10 overflow-x-hidden">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-rose-600 font-bold text-xl">
            !
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {bn.errorPages.errorTitle}
          </h1>
          <p className="mt-2 text-sm text-slate-600 break-words">
            {bn.errorPages.errorDesc}
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-500 cursor-pointer"
            >
              {bn.errorPages.retryBtn}
            </button>
            <Link
              href="/"
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              {bn.errorPages.homeBtn}
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}

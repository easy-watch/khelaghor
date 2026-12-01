"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Hind_Siliguri } from "next/font/google";
import * as Sentry from "@sentry/nextjs";
import {
  DEFAULT_LOCALE,
  getDictionary,
  isValidLocale,
  LOCALE_COOKIE_NAME,
  type Locale,
} from "@/lib/i18n/config";

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "600", "700"],
  display: "swap",
});

function readClientLocale(): Locale {
  if (typeof document !== "undefined") {
    const cookieMatch = document.cookie
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${LOCALE_COOKIE_NAME}=`));
    const cookieVal = cookieMatch?.split("=")[1];
    if (isValidLocale(cookieVal)) return cookieVal;
  }
  try {
    if (typeof window !== "undefined") {
      const stored = window.localStorage.getItem(LOCALE_COOKIE_NAME);
      if (isValidLocale(stored)) return stored;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_LOCALE;
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [locale] = useState<Locale>(() => readClientLocale());
  const dict = getDictionary(locale);

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang={locale} className={hindSiliguri.className}>
      <body className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center px-4 py-10 overflow-x-hidden">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-rose-600 font-bold text-xl">
            !
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {dict.errorPages.errorTitle}
          </h1>
          <p className="mt-2 text-sm text-slate-600 break-words">
            {dict.errorPages.errorDesc}
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-500 cursor-pointer"
            >
              {dict.errorPages.retryBtn}
            </button>
            <Link
              href="/"
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              {dict.errorPages.homeBtn}
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}

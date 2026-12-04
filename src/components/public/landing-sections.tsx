"use client";

import React from "react";
import Link from "next/link";
import { Activity, Shuffle, Share2, Trophy, Plus, Check } from "lucide-react";
import { useDict, useLocale } from "@/components/i18n/locale-provider";

export function LandingHero({
  ongoingCount = 0,
  liveMatchCount = 0,
}: {
  ongoingCount?: number;
  liveMatchCount?: number;
}) {
  const dict = useDict();
  const locale = useLocale();
  const [shared, setShared] = React.useState(false);

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? window.location.origin : "https://khelaghor-zeta.vercel.app";
    const title = dict.app.name;
    const text =
      locale === "en"
        ? "Run your local cricket tournament like a pro with live scoring & viral player cards!"
        : "আপনার এলাকার ক্রিকেট টুর্নামেন্ট পরিচালনা করুন প্রফেশনাল লেভেলে — লাইভ স্কোরিং ও প্লেয়ার কার্ড সহ!";

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, text, url });
        setShared(true);
        setTimeout(() => setShared(false), 2500);
        return;
      } catch {
        // User cancelled or share failed; fall back to clipboard
      }
    }

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      setShared(true);
      setTimeout(() => setShared(false), 2500);
    }
  };

  return (
    <>
      <h1 className="sr-only">{dict.tournamentsDirectory.sectionTitle}</h1>
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 px-5 py-7 sm:px-10 sm:py-11 text-white shadow-lg mb-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-emerald-500/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 left-10 size-56 rounded-full bg-amber-400/15 blur-3xl"
      />

      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
        <div className="lg:col-span-7 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-medium text-emerald-100 backdrop-blur-xs">
            <span className="relative flex size-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full size-2 bg-red-500" />
            </span>
            <span>
              {liveMatchCount > 0
                ? locale === "en"
                  ? `${liveMatchCount} Live Matches • ${ongoingCount} Active Tournaments`
                  : `${liveMatchCount}টি লাইভ ম্যাচ • ${ongoingCount}টি চলমান টুর্নামেন্ট`
                : locale === "en"
                  ? "Ball-by-Ball Live Cricket Scoring"
                  : "বল-বাই-বল লাইভ ক্রিকেট স্কোরিং"}
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            {locale === "en"
              ? "Live Cricket Scoring, Built for Your Local Pitch"
              : "আপনার এলাকার ক্রিকেট টুর্নামেন্ট, এখন লাইভ স্কোরিংয়ে"}
          </h1>

          <p className="text-sm sm:text-base text-emerald-100/90 leading-relaxed">
            {dict.app.description}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/organizer/tournaments/new"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-slate-950 shadow-md transition hover:bg-amber-300 active:scale-95"
            >
              <Plus className="size-4 stroke-[2.5]" />
              <span>{dict.tournament.createTournament}</span>
            </Link>

            <Link
              href="/tournaments"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-white/10 border border-white/20 px-4 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20 active:scale-95"
            >
              <Trophy className="size-4 text-emerald-300" />
              <span>{dict.tournamentsDirectory.navLink}</span>
            </Link>

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-800/70 border border-emerald-500/30 px-4 py-3 text-sm font-semibold text-emerald-50 transition hover:bg-emerald-700/80 active:scale-95"
            >
              {shared ? (
                <>
                  <Check className="size-4 text-amber-300" />
                  <span>{locale === "en" ? "Link Copied!" : "লিংক কপি হয়েছে!"}</span>
                </>
              ) : (
                <>
                  <Share2 className="size-4 text-emerald-300" />
                  <span>{locale === "en" ? "Share" : "শেয়ার করুন"}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Live Cricket Broadcast Preview Card */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl bg-slate-950/75 border border-white/15 p-4 sm:p-5 backdrop-blur-md shadow-xl space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-red-400 tracking-wide uppercase">
                <span className="size-2 rounded-full bg-red-500 animate-pulse" />
                {locale === "en" ? "LIVE SCOREBOARD" : "লাইভ স্কোরবোর্ড"}
              </span>
              <span className="text-slate-400 font-mono">
                {locale === "en" ? "CRR 8.45" : "রান রেট ৮.৪৫"}
              </span>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                    ST
                  </span>
                  <span className="font-bold text-sm sm:text-base text-white">
                    {locale === "en" ? "Sylhet Tigers" : "সিলেট টাইগার্স"}
                  </span>
                </div>
                <div className="text-right font-mono">
                  <span className="text-lg sm:text-xl font-extrabold text-amber-400">
                    {locale === "en" ? "124/3" : "১২৪/৩"}
                  </span>
                  <span className="ml-1.5 text-xs text-slate-400">
                    {locale === "en" ? "(14.4 ov)" : "(১৪.৪ ওভার)"}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-slate-400 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-white/5 text-slate-300 text-xs font-bold">
                    DK
                  </span>
                  <span>{locale === "en" ? "Dhaka Kings" : "ঢাকা কিংস"}</span>
                </div>
                <span>{locale === "en" ? "Yet to bat" : "ব্যাটিং বাকি"}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-400">
                {locale === "en" ? "This Over:" : "এই ওভার:"}
              </span>
              <div className="flex items-center gap-1.5 font-mono text-xs font-bold">
                <span className="flex size-6 items-center justify-center rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-500/40">
                  4
                </span>
                <span className="flex size-6 items-center justify-center rounded-full bg-white/10 text-slate-200">
                  1
                </span>
                <span className="flex size-6 items-center justify-center rounded-full bg-red-500/25 text-red-300 border border-red-500/40">
                  W
                </span>
                <span className="flex size-6 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                  6
                </span>
                <span className="flex size-6 items-center justify-center rounded-full bg-white/10 text-slate-400">
                  •
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
    </>
  );
}

export function LandingSrHeading() {
  const dict = useDict();
  return <h1 className="sr-only">{dict.tournamentsDirectory.sectionTitle}</h1>;
}

export function LandingEmptyState() {
  const dict = useDict();
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-500">
      {dict.tournamentsDirectory.emptyLanding}
    </div>
  );
}

export function LandingHighlights() {
  const dict = useDict();

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-12">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-2.5 shadow-2xs">
          <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Activity className="size-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {dict.landing.features.scoringTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {dict.landing.features.scoringDesc}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-2.5 shadow-2xs">
          <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Shuffle className="size-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {dict.landing.features.lotteryTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {dict.landing.features.lotteryDesc}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 space-y-2.5 shadow-2xs">
          <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Share2 className="size-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {dict.landing.features.cardsTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {dict.landing.features.cardsDesc}
          </p>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  const dict = useDict();

  return (
    <footer className="border-t border-slate-200 bg-white py-8 px-4 sm:px-6 text-center text-xs text-muted-foreground space-y-5">
      <div className="mx-auto max-w-6xl space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left text-xs text-muted-foreground leading-relaxed space-y-1">
          <p className="font-semibold text-foreground/80">
            {dict.landing.aboutTitle}
          </p>
          <p>{dict.landing.aboutDescription}</p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1">
          <Link
            href="/privacy"
            className="hover:text-foreground hover:underline transition-colors"
          >
            {dict.common.privacy}
          </Link>
          <span className="text-muted-foreground/60">•</span>
          <Link
            href="/terms"
            className="hover:text-foreground hover:underline transition-colors"
          >
            {dict.common.terms}
          </Link>
        </div>

        <div>{dict.app.copyright}</div>
      </div>
    </footer>
  );
}

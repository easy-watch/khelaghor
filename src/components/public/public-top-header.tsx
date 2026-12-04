import React, { Suspense } from "react";
import Link from "next/link";
import { Plus, Trophy } from "lucide-react";
import { auth } from "@/auth";
import { getDictionary, DEFAULT_LOCALE } from "@/lib/i18n/config";
import { getServerLocale } from "@/lib/i18n/server";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { OrganizerProfileMenu } from "@/components/organizer/organizer-profile-menu";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { HeaderCricketBackdrop } from "@/components/public/header-cricket-backdrop";

async function HeaderInner() {
  const [locale, session] = await Promise.all([getServerLocale(), auth()]);
  const dict = getDictionary(locale);

  return (
    <div className="mx-auto max-w-6xl px-2.5 sm:px-6 h-14 flex items-center justify-between gap-1.5 sm:gap-2">
      <Link
        href="/"
        className="flex items-center gap-1.5 sm:gap-2.5 group shrink-0 min-h-[44px]"
      >
        <div className="flex size-7 sm:size-8 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold shadow-xs">
          <Trophy className="size-4 sm:size-4.5" />
        </div>
        <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 group-hover:text-emerald-700 transition-colors">
          {dict.app.name}
        </span>
      </Link>

      <nav className="flex items-center gap-1 sm:gap-2 shrink-0">
        <Link
          href="/tournaments"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "text-slate-700 hover:text-slate-900 text-xs sm:text-sm font-medium px-1.5 sm:px-3 min-h-[44px]"
          )}
        >
          {dict.tournamentsDirectory.navLink}
        </Link>

        <Link
          href="/organizer/tournaments/new"
          aria-label={dict.tournament.createTournament}
          title={dict.tournament.createTournament}
          className="bg-emerald-600 text-white hover:bg-emerald-700 rounded-full min-h-[44px] min-w-[44px] inline-flex items-center justify-center shadow-xs transition-colors shrink-0"
        >
          <Plus className="size-5" aria-hidden="true" />
        </Link>

        <LanguageToggle />

        {session?.user ? (
          <OrganizerProfileMenu
            user={{
              name: session.user.name,
              email: session.user.email,
              image: session.user.image,
            }}
          />
        ) : (
          <Link
            href="/organizer/login"
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "text-slate-700 hover:text-slate-900 text-xs sm:text-sm font-medium px-1.5 sm:px-3 min-h-[44px]"
            )}
          >
            {dict.landing.loginLink}
          </Link>
        )}
      </nav>
    </div>
  );
}

function HeaderFallback() {
  const dict = getDictionary(DEFAULT_LOCALE);

  return (
    <div className="mx-auto max-w-6xl px-2.5 sm:px-6 h-14 flex items-center justify-between gap-1.5 sm:gap-2">
      <Link
        href="/"
        className="flex items-center gap-1.5 sm:gap-2.5 group shrink-0 min-h-[44px]"
      >
        <div className="flex size-7 sm:size-8 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold shadow-xs">
          <Trophy className="size-4 sm:size-4.5" />
        </div>
        <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
          {dict.app.name}
        </span>
      </Link>

      <nav className="flex items-center gap-1 sm:gap-2 shrink-0">
        <Link
          href="/tournaments"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "text-slate-700 text-xs sm:text-sm font-medium px-1.5 sm:px-3 min-h-[44px]"
          )}
        >
          {dict.tournamentsDirectory.navLink}
        </Link>

        <Link
          href="/organizer/tournaments/new"
          aria-label={dict.tournament.createTournament}
          title={dict.tournament.createTournament}
          className="bg-emerald-600 text-white rounded-full min-h-[44px] min-w-[44px] inline-flex items-center justify-center shadow-xs shrink-0"
        >
          <Plus className="size-5" aria-hidden="true" />
        </Link>

        <LanguageToggle />

        <div
          aria-hidden="true"
          className="min-h-[44px] w-14 flex items-center justify-end"
        >
          <span className="h-8 w-12 rounded-full bg-slate-100 animate-pulse" />
        </div>
      </nav>
    </div>
  );
}

/**
 * Shared sticky public header for `/` and `/tournaments`.
 * Wraps request-time `cookies()` + `auth()` in `<Suspense>` so `cacheComponents: true`
 * pages can prerender their static shell and cached tournament grids cleanly.
 */
export function PublicTopHeader() {
  return (
    <header className="w-full sticky top-0 z-30 relative overflow-hidden bg-emerald-950 text-white border-b border-emerald-800/60 shadow-sm">
      <HeaderCricketBackdrop />
      <div className="relative z-10 [&_a]:text-white [&_a:hover]:text-amber-300 [&_span]:text-white">
        <Suspense fallback={<HeaderFallback />}>
          <HeaderInner />
        </Suspense>
      </div>
    </header>
  );
}

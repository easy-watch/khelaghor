import React, { Suspense } from "react";
import Link from "next/link";
import { Plus, Trophy } from "lucide-react";
import { auth } from "@/auth";
import { bn } from "@/lib/i18n/bn";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { OrganizerProfileMenu } from "@/components/organizer/organizer-profile-menu";

async function HeaderAuthSlot() {
  const session = await auth();

  if (session?.user) {
    return (
      <OrganizerProfileMenu
        user={{
          name: session.user.name,
          email: session.user.email,
          image: session.user.image,
        }}
      />
    );
  }

  return (
    <Link
      href="/organizer/login"
      className={cn(
        buttonVariants({ variant: "ghost", size: "sm" }),
        "text-slate-700 hover:text-slate-900 text-sm font-medium px-2 sm:px-3 min-h-[44px]"
      )}
    >
      {bn.landing.loginLink}
    </Link>
  );
}

/**
 * Shared sticky public header for `/` and `/tournaments`.
 * Wraps the request-time `auth()` check in `<Suspense>` so `cacheComponents: true`
 * pages can prerender their static shell and cached tournament grids cleanly.
 */
export function PublicTopHeader() {
  return (
    <header className="w-full sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="mx-auto max-w-6xl px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
        <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group shrink-0 min-h-[44px]">
          <div className="flex size-8 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold shadow-xs">
            <Trophy className="size-4.5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900 group-hover:text-emerald-700 transition-colors">
            {bn.app.name}
          </span>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2 shrink-0">
          <Link
            href="/tournaments"
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "text-slate-700 hover:text-slate-900 text-sm font-medium px-2 sm:px-3 min-h-[44px]"
            )}
          >
            {bn.tournamentsDirectory.navLink}
          </Link>

          <Link
            href="/organizer/tournaments/new"
            aria-label={bn.tournament.createTournament}
            title={bn.tournament.createTournament}
            className="bg-emerald-600 text-white hover:bg-emerald-700 rounded-full min-h-[44px] min-w-[44px] inline-flex items-center justify-center shadow-xs transition-colors shrink-0"
          >
            <Plus className="size-5" aria-hidden="true" />
          </Link>

          <Suspense
            fallback={
              <div
                aria-hidden="true"
                className="min-h-[44px] w-16 flex items-center justify-end"
              >
                <span className="h-8 w-14 rounded-full bg-slate-100 animate-pulse" />
              </div>
            }
          >
            <HeaderAuthSlot />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}

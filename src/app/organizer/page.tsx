import React, { Suspense } from "react";
import Link from "next/link";
import { auth, signIn, signOut } from "@/auth";
import { bn } from "@/lib/i18n/bn";
import { toBengaliDigits, formatBanglaDate } from "@/lib/format/bangla";
import { getOrganizerTournaments } from "@/lib/tournament/tournament-service";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  ShieldCheck,
  LogIn,
  LogOut,
  Trophy,
  PlusCircle,
  Calendar,
  Users,
  Swords,
  ChevronRight,
} from "lucide-react";

async function OrganizerDashboard() {
  const session = await auth();

  if (!session?.user?.id) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          টুর্নামেন্ট তৈরি, দল অনুমোদন ও ফলাফল পরিচালনা করতে Google অ্যাকাউন্টে প্রবেশ করুন।
        </p>

        <form
          action={async () => {
            "use server";
            await signIn("google");
          }}
        >
          <Button type="submit" className="w-full min-h-[44px] rounded-xl gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
            <LogIn className="h-4 w-4" />
            {bn.auth.signInWithGoogle}
          </Button>
        </form>
      </div>
    );
  }

  const tournaments = await getOrganizerTournaments(session.user.id);

  return (
    <div className="space-y-6">
      {/* User Info Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          {session.user.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={session.user.image}
              alt={session.user.name || "User Avatar"}
              className="h-10 w-10 rounded-full border border-slate-300 object-cover dark:border-slate-700"
            />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
          )}
          <div>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              {session.user.name}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {session.user.email}
            </p>
          </div>
        </div>

        <form
          action={async () => {
            "use server";
            await signOut();
          }}
        >
          <Button variant="ghost" size="sm" type="submit" className="min-h-[44px] rounded-xl text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 gap-1.5 px-3">
            <LogOut className="h-3.5 w-3.5" />
            {bn.auth.signOut}
          </Button>
        </form>
      </div>

      {/* Primary Action Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground">{bn.tournament.myTournaments}</h2>
          <p className="text-xs text-muted-foreground">
            আপনার পরিচালিত টুর্নামেন্ট ও দলসমূহ
          </p>
        </div>
        <Link
          href="/organizer/tournaments/new"
          className={cn(
            buttonVariants(),
            "min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white gap-2 font-bold px-4 shadow-xs"
          )}
        >
          <PlusCircle className="size-4" />
          {bn.tournament.createTournament}
        </Link>
      </div>

      {/* Tournament Cards List */}
      {tournaments.length === 0 ? (
        <Card className="rounded-2xl border-dashed border-emerald-300 bg-emerald-50/30 text-center py-8 shadow-xs dark:border-emerald-800 dark:bg-emerald-950/20">
          <CardContent className="space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
              <Trophy className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-semibold text-foreground">{bn.tournament.noTournaments}</h3>
              <p className="text-xs text-muted-foreground">
                মাত্র ১ মিনিটে শর্ট-পিচ বা ফুল-পিচ নকআউট টুর্নামেন্ট তৈরি করুন।
              </p>
            </div>
            <Link
              href="/organizer/tournaments/new"
              className={cn(
                buttonVariants({ size: "sm" }),
                "min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 mt-2 shadow-xs"
              )}
            >
              {bn.tournament.createTournament}
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {tournaments.map((t) => (
            <Card
              key={t.id}
              className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 transition-all shadow-xs bg-white dark:bg-slate-900"
            >
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={t.status === "ONGOING" ? "default" : "outline"}
                      className={
                        t.status === "ONGOING"
                          ? "bg-emerald-600 text-white text-xs"
                          : "text-slate-600 border-slate-300 text-xs dark:text-slate-400 dark:border-slate-700"
                      }
                    >
                      {t.status === "ONGOING" ? bn.tournament.ongoing : bn.tournament.draft}
                    </Badge>
                    <Badge variant="outline" className="border-emerald-200 text-emerald-800 dark:border-emerald-800 dark:text-emerald-300 text-xs">
                      {bn.tournament.formatKnockout}
                    </Badge>
                    <Badge variant="secondary" className="text-xs">
                      {t.pitchType === "SHORT_PITCH"
                        ? "শর্ট-পিচ"
                        : t.pitchType === "FULL_PITCH"
                        ? "ফুল-পিচ"
                        : "কাস্টম"}
                    </Badge>
                  </div>

                  <h3 className="font-bold text-base text-foreground leading-snug">
                    {t.name}
                  </h3>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    {t.startDate && (
                      <span className="flex items-center gap-1">
                        <Calendar className="size-3 text-emerald-600" />
                        {formatBanglaDate(t.startDate)}
                      </span>
                    )}
                    <span className="flex items-center gap-1">
                      <Users className="size-3 text-emerald-600" />
                      {toBengaliDigits(t._count.teams)} টি দল
                    </span>
                    <span className="flex items-center gap-1">
                      <Swords className="size-3 text-emerald-600" />
                      {toBengaliDigits(t._count.matches)} টি ম্যাচ
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={`/t/${t.slug}`}
                    target="_blank"
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "min-h-[44px] rounded-xl px-3 py-2 text-xs border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                    )}
                  >
                    পাবলিক পেজ
                  </Link>
                  <Link
                    href={`/organizer/tournaments/${t.id}`}
                    className={cn(
                      buttonVariants({ size: "sm" }),
                      "min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs gap-1 font-semibold px-3.5 shadow-xs"
                    )}
                  >
                    {bn.tournament.manageTournament}
                    <ChevronRight className="size-3.5" />
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function OrganizerPage() {
  return (
    <div className="mx-auto max-w-3xl py-6 space-y-6">
      <Card className="rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
        <CardHeader className="text-center pb-4">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            <Trophy className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {bn.auth.organizerPanel}
          </CardTitle>
          <CardDescription>
            {bn.app.tagline}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <Suspense
            fallback={
              <div className="text-center py-8 text-sm text-slate-500">
                {bn.common.loading}
              </div>
            }
          >
            <OrganizerDashboard />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}

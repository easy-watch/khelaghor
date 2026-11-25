import { bn } from "@/lib/i18n/bn";
import {
  toBengaliDigits,
  formatBanglaDate,
  formatBanglaTime,
  formatWinMargin,
} from "@/lib/format/bangla";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Trophy, Clock, Calendar, CheckCircle, Share2, Award, Zap, Sparkles } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export default function HomePage() {
  // Fixed representative date-time in Asia/Dhaka to avoid hydration mismatch
  const demoDate = new Date("2026-11-24T14:30:00+06:00");
  const formattedDate = formatBanglaDate(demoDate);
  const formattedTime = formatBanglaTime(demoDate);

  // Formatted match result demonstration
  const sampleWicketsResult = formatWinMargin({
    type: "BY_WICKETS",
    winnerName: bn.samplePage.teamBName,
    margin: 4,
  });

  const sampleRunsResult = formatWinMargin({
    type: "BY_RUNS",
    winnerName: bn.samplePage.teamAName,
    margin: 15,
  });

  const sampleSuperOverResult = formatWinMargin({
    type: "SUPER_OVER",
    winnerName: bn.samplePage.teamBName,
  });

  const sampleWalkoverResult = formatWinMargin({
    type: "WALKOVER",
    winnerName: bn.samplePage.teamAName,
  });

  const sampleTieResult = formatWinMargin({
    type: "TIE",
  });

  return (
    <main className="min-h-screen bg-gradient-to-b from-emerald-50/40 via-background to-muted/20 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Navigation Bar */}
        <nav className="flex items-center justify-between border-b border-border/60 pb-4">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="flex size-9 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold shadow-xs">
              <Trophy className="size-5" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg sm:text-xl font-extrabold tracking-tight text-foreground group-hover:text-emerald-700 transition-colors">
                Khelaghor
              </span>
              <span className="text-xs sm:text-sm font-medium text-muted-foreground">
                ({bn.app.name})
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/organizer"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "border-emerald-300 text-emerald-800 hover:bg-emerald-50 text-xs sm:text-sm font-medium px-2.5 sm:px-3"
              )}
            >
              {bn.auth.organizerPanel}
            </Link>
          </div>
        </nav>

        {/* Header / Hero */}
        <header className="text-center space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1">
              <Trophy className="size-3.5" />
              {bn.samplePage.badgeLive}
            </Badge>
            <Badge variant="outline" className="border-emerald-300 text-emerald-800 dark:text-emerald-300">
              {bn.tournament.formatKnockout}
            </Badge>
            <Badge variant="secondary">
              {bn.tournament.shortPitchDefault}
            </Badge>
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl text-foreground">
            <span className="text-emerald-700">Khelaghor</span> ({bn.app.name}) — {bn.samplePage.heroTitle}
          </h1>

          <p className="mx-auto max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed">
            {bn.samplePage.heroDescription}
          </p>
        </header>

        {/* Feature Highlights Grid */}
        <div className="grid gap-6 md:grid-cols-2">
          {/* Card 1: Dhaka Time & Bangla Digits Engine */}
          <Card className="border-emerald-100 shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2 text-emerald-700">
                <Clock className="size-5" />
                <CardTitle className="text-lg">{bn.samplePage.featuresCardTitle}</CardTitle>
              </div>
              <CardDescription>{bn.samplePage.featuresCardSubtitle}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg bg-emerald-50/60 p-3.5 space-y-2 border border-emerald-100/70">
                <div className="flex items-center gap-2 text-sm font-medium text-emerald-900">
                  <Calendar className="size-4 text-emerald-700" />
                  <span>{bn.samplePage.currentTimeDhaka}</span>
                </div>
                <div className="flex flex-wrap items-baseline gap-3 text-base sm:text-lg font-bold text-emerald-800">
                  <span>{formattedDate}</span>
                  <span className="text-emerald-500">•</span>
                  <span>{formattedTime}</span>
                </div>
              </div>

              <div className="space-y-2 text-sm">
                <p className="font-semibold text-foreground">{bn.samplePage.digitsTestTitle}</p>
                <div className="grid grid-cols-2 gap-2 text-xs sm:text-sm">
                  <div className="rounded border bg-muted/30 p-2.5">
                    <span className="text-muted-foreground block text-xs">{bn.samplePage.digitsTestOriginal}</span>
                    <span className="font-mono text-sm font-medium">24 Teams, 9 Players, 8 Overs</span>
                  </div>
                  <div className="rounded border border-emerald-200 bg-emerald-50/50 p-2.5">
                    <span className="text-emerald-700 block text-xs">{bn.samplePage.digitsTestConverted}</span>
                    <span className="font-bold text-emerald-900">
                      {toBengaliDigits(24)} দল, {toBengaliDigits(9)} খেলোয়াড়, {toBengaliDigits(8)} ওভার
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Sample Match & Structured Results */}
          <Card className="border-emerald-100 shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-700">
                  <Trophy className="size-5" />
                  <CardTitle className="text-lg">{bn.samplePage.sampleMatchCardTitle}</CardTitle>
                </div>
                <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-200">
                  {bn.match.statusCompleted}
                </Badge>
              </div>
              <CardDescription>
                {bn.samplePage.sampleMatchRound} • {bn.samplePage.sampleGroundName}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border bg-card p-3 space-y-2.5">
                <div className="flex items-center justify-between text-sm sm:text-base font-semibold">
                  <span>{bn.samplePage.teamAName}</span>
                  <span className="font-bold text-foreground">{toBengaliDigits("84/4 (8.0 ov)")}</span>
                </div>
                <div className="flex items-center justify-between text-sm sm:text-base font-semibold text-emerald-700">
                  <span>{bn.samplePage.teamBName}</span>
                  <span className="font-bold">{toBengaliDigits("88/3 (7.2 ov)")}</span>
                </div>
                <div className="pt-2 border-t flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-bold text-emerald-800">{sampleWicketsResult}</span>
                  <span className="text-muted-foreground text-xs">{toBengaliDigits("RR: 12.0")}</span>
                </div>
              </div>

              {/* Man of the match snippet */}
              <div className="rounded-lg bg-amber-50/70 border border-amber-200/80 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <Award className="size-4 text-amber-700" />
                  <span>{bn.samplePage.sampleMomTitle}</span>
                  <span>{bn.samplePage.sampleMomName}</span>
                </div>
                <p className="text-xs text-amber-800 pl-5">{toBengaliDigits(bn.samplePage.sampleMomStat)}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Structured Results Showcase */}
        <Card className="border-border">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2 text-foreground">
              <Zap className="size-5 text-emerald-600" />
              <CardTitle className="text-lg">{bn.samplePage.structuredResultsTitle}</CardTitle>
            </div>
            <CardDescription>
              {bn.samplePage.structuredResultsSubtitle}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2.5 sm:grid-cols-2">
            <div className="rounded-md border p-2.5 flex items-center justify-between text-sm">
              <span className="text-muted-foreground text-xs">{bn.samplePage.sampleResultRunsDemo}</span>
              <span className="font-semibold text-emerald-800">{sampleRunsResult}</span>
            </div>
            <div className="rounded-md border p-2.5 flex items-center justify-between text-sm">
              <span className="text-muted-foreground text-xs">{bn.samplePage.sampleResultWicketsDemo}</span>
              <span className="font-semibold text-emerald-800">{sampleWicketsResult}</span>
            </div>
            <div className="rounded-md border p-2.5 flex items-center justify-between text-sm">
              <span className="text-muted-foreground text-xs">{bn.samplePage.sampleResultSuperOverDemo}</span>
              <span className="font-semibold text-purple-800">{sampleSuperOverResult}</span>
            </div>
            <div className="rounded-md border p-2.5 flex items-center justify-between text-sm">
              <span className="text-muted-foreground text-xs">{bn.samplePage.sampleResultWalkoverDemo}</span>
              <span className="font-semibold text-orange-800">{sampleWalkoverResult}</span>
            </div>
            <div className="rounded-md border p-2.5 flex items-center justify-between text-sm sm:col-span-2">
              <span className="text-muted-foreground text-xs">{bn.samplePage.sampleResultTieDemo}</span>
              <span className="font-semibold text-blue-800">{sampleTieResult}</span>
            </div>
          </CardContent>
        </Card>

        {/* Bottom Bar / PWA Verification */}
        <footer className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <Badge variant="outline" className="border-emerald-300 text-emerald-800 gap-1 bg-white">
                <CheckCircle className="size-3 text-emerald-600" />
                {bn.samplePage.pwaReadyBadge}
              </Badge>
              <Badge variant="outline" className="border-emerald-300 text-emerald-800 gap-1 bg-white">
                <CheckCircle className="size-3 text-emerald-600" />
                {bn.samplePage.fontReadyBadge}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground pt-1">{bn.samplePage.fastLoadNotice}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {process.env.NODE_ENV !== "production" && (
              <Link
                href="/spike/bangla-card"
                className={cn(
                  buttonVariants({ size: "sm" }),
                  "bg-emerald-700 hover:bg-emerald-800 text-white gap-1.5"
                )}
              >
                <Sparkles className="size-3.5" />
                {bn.spike.openSpikePage}
              </Link>
            )}
            <Button variant="outline" size="sm" className="gap-1.5 border-emerald-300 text-emerald-900">
              <Share2 className="size-3.5" />
              {bn.samplePage.whatsappShareBtn}
            </Button>
            <Button size="sm" variant="secondary">
              {bn.samplePage.learnMoreBtn}
            </Button>
          </div>
        </footer>

        {/* About Khelaghor (Google OAuth & Platform Compliance) */}
        <section
          aria-labelledby="about-khelaghor-heading"
          className="rounded-xl border border-border bg-card p-5 sm:p-6 text-left space-y-3 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <h2
              id="about-khelaghor-heading"
              className="text-base sm:text-lg font-bold text-foreground tracking-tight"
            >
              About Khelaghor
            </h2>
          </div>

          <div className="space-y-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
            <p>
              <strong className="text-foreground font-semibold">Purpose: </strong>
              Khelaghor is a grassroots cricket tournament management web platform for creating knockout and group-stage fixtures, calculating ICC-accurate NRR points tables, collecting zero-login captain squad registrations, recording quick match scorecards, and printing A4 scoresheets.
            </p>
            <p>
              <strong className="text-foreground font-semibold">Google Sign-In Usage: </strong>
              Google Sign-In is used solely to authenticate tournament organizers (accessing only basic profile name, email address, and profile photo). Khelaghor does not access restricted user data and does not use Google APIs for AI image generation.
            </p>
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium">
            <Link
              href="/privacy"
              className="text-emerald-700 hover:text-emerald-800 underline underline-offset-4"
            >
              Privacy Policy (গোপনীয়তা নীতি)
            </Link>
            <span className="text-muted-foreground/60">•</span>
            <Link
              href="/terms"
              className="text-emerald-700 hover:text-emerald-800 underline underline-offset-4"
            >
              Terms of Service (ব্যবহারের শর্তাবলী)
            </Link>
          </div>
        </section>

        <footer className="text-center text-xs text-muted-foreground space-y-2 pt-2 pb-4">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <Link
              href="/privacy"
              className="hover:text-foreground hover:underline transition-colors"
            >
              গোপনীয়তা নীতি (Privacy)
            </Link>
            <span className="text-muted-foreground/60">•</span>
            <Link
              href="/terms"
              className="hover:text-foreground hover:underline transition-colors"
            >
              ব্যবহারের শর্তাবলী (Terms)
            </Link>
          </div>
          <div>{bn.app.copyright}</div>
        </footer>
      </div>
    </main>
  );
}

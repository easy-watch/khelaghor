import React, { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signIn } from "@/auth";
import { bn, type Dictionary } from "@/lib/i18n/bn";
import { getDictionary } from "@/lib/i18n/config";
import { getServerLocale } from "@/lib/i18n/server";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AlertCircle, ArrowLeft, ShieldCheck, Trophy } from "lucide-react";

export const metadata: Metadata = {
  title: bn.auth.loginTitle,
  robots: {
    index: false,
    follow: false,
  },
};

interface OrganizerLoginPageProps {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>;
}

function getSafeCallbackUrl(rawCallbackUrl?: string): string {
  if (!rawCallbackUrl) return "/organizer";
  const trimmed = rawCallbackUrl.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  return "/organizer";
}

function getFriendlyAuthError(dict: Dictionary, errorCode?: string): string | null {
  if (!errorCode) return null;
  const errorsMap = dict.auth.errors as Record<string, string>;
  return errorsMap[errorCode] ?? dict.auth.errors.Default;
}

async function OrganizerLoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; callbackUrl?: string }>;
}) {
  await connection();
  const [session, resolvedParams, locale] = await Promise.all([
    auth(),
    searchParams,
    getServerLocale(),
  ]);
  const dict = getDictionary(locale);
  const safeCallbackUrl = getSafeCallbackUrl(resolvedParams.callbackUrl);

  if (session?.user?.id) {
    redirect(safeCallbackUrl);
  }

  const friendlyError = getFriendlyAuthError(dict, resolvedParams.error);

  return (
    <Card className="overflow-hidden rounded-3xl border-slate-200/80 shadow-xl bg-white">
      <CardHeader className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 px-6 py-8 text-center text-white space-y-2.5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-emerald-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-12 left-6 size-32 rounded-full bg-amber-400/15 blur-3xl"
        />
        <div className="relative z-10 mx-auto flex size-12 items-center justify-center rounded-2xl bg-white/10 border border-white/15 text-amber-300 backdrop-blur-xs shadow-sm">
          <Trophy className="size-6" />
        </div>
        <CardTitle className="relative z-10 text-xl sm:text-2xl font-extrabold tracking-tight text-white">
          {dict.auth.loginTitle}
        </CardTitle>
        <CardDescription className="relative z-10 text-sm leading-relaxed break-words text-emerald-100/90">
          {dict.auth.loginSubtitle}
        </CardDescription>
      </CardHeader>

      <CardContent className="p-6 sm:p-7">
        <div className="space-y-5">
          {friendlyError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-300 bg-rose-50 p-3.5 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-100"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <div className="min-w-0 space-y-0.5 text-sm">
                <p className="font-semibold">{dict.auth.errorTitle}</p>
                <p className="text-xs leading-relaxed break-words text-rose-800 dark:text-rose-200">
                  {friendlyError}
                </p>
              </div>
            </div>
          )}

          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: safeCallbackUrl });
            }}
          >
            <Button
              type="submit"
              className="h-12 min-h-[48px] w-full gap-2.5 bg-emerald-600 px-4 text-base font-semibold text-white shadow-sm hover:bg-emerald-700 active:scale-[0.99]"
            >
              <svg
                className="size-5 shrink-0"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span className="truncate">{dict.auth.signInWithGoogle}</span>
            </Button>
          </form>

          <div className="flex items-start gap-2 rounded-lg border border-emerald-200/70 bg-emerald-50/60 p-3 text-xs leading-relaxed text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <p className="min-w-0 break-words">{dict.auth.loginSecurityNote}</p>
          </div>

          <div className="pt-1 text-center">
            <Link
              href="/"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "min-h-[44px] gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              )}
            >
              <ArrowLeft className="size-3.5" />
              <span>{dict.auth.backToHome}</span>
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function OrganizerLoginPage({
  searchParams,
}: OrganizerLoginPageProps) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-6 sm:py-10">
      <Suspense
        fallback={
          <Card className="overflow-hidden border-emerald-200/70 shadow-md dark:border-emerald-900/60">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              {bn.common.loading}
            </CardContent>
          </Card>
        }
      >
        <OrganizerLoginContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

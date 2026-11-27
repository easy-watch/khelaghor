import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  getPublicPlayerPassport,
  passportLookupRateLimiter,
} from "@/lib/player/player-passport-service";
import { PlayerPassportView } from "@/components/player/player-passport-view";
import { getClientIpFromHeaders } from "@/lib/http/client-ip";
import { bn } from "@/lib/i18n/bn";
import { getDictionary } from "@/lib/i18n/config";
import { getServerLocale } from "@/lib/i18n/server";
import { toBengaliDigits } from "@/lib/format/bangla";

interface PublicPlayerPassportPageProps {
  params: Promise<{ khelaghorId: string }>;
}

export async function generateMetadata({
  params,
}: PublicPlayerPassportPageProps): Promise<Metadata> {
  const { khelaghorId } = await params;
  const result = await getPublicPlayerPassport(khelaghorId);

  if (result.status !== "FOUND") {
    return {
      title: `${bn.playerPassport.notFoundTitle} | ${bn.app.name}`,
      robots: { index: false, follow: false },
    };
  }

  const { passport } = result;
  const ogImage = !passport.photoUrl ? "/og-fallback.webp" : passport.photoUrl;

  const title = `${passport.name} (${passport.khelaghorId}) — ${bn.playerPassport.pageTitle} | ${bn.app.name}`;
  const description = `${passport.name} | ম্যাচ: ${toBengaliDigits(
    passport.careerStats.matchesPlayed
  )}, রান: ${toBengaliDigits(
    passport.careerStats.runs
  )}, উইকেট: ${toBengaliDigits(passport.careerStats.wickets)} — খেলাঘর অফিশিয়াল প্লেয়ার পাসপোর্ট।`;

  return {
    title,
    description,
    robots: {
      index: false,
      follow: false,
    },
    openGraph: {
      title,
      description,
      images: [
        {
          url: ogImage,
          alt: passport.name,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

async function PassportContent({ params }: PublicPlayerPassportPageProps) {
  const [{ khelaghorId }, locale] = await Promise.all([params, getServerLocale()]);
  const dict = getDictionary(locale);

  const reqHeaders = await headers();
  const clientIp = getClientIpFromHeaders(reqHeaders);

  const rateLimit = await passportLookupRateLimiter.checkAsync(`passport:${clientIp}`, {
    limit: 60,
    windowMs: 60_000,
  });

  if (!rateLimit.success) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-amber-500/30 bg-amber-50 p-6 text-center dark:bg-amber-950/30">
        <h1 className="text-lg font-bold text-foreground">
          {dict.playerPassport.rateLimitedTitle}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {dict.playerPassport.rateLimitedDesc}
        </p>
      </div>
    );
  }

  const result = await getPublicPlayerPassport(khelaghorId);

  if (result.status === "MERGED") {
    redirect(`/p/${result.canonicalKhelaghorId}`);
  }

  if (result.status === "NOT_FOUND") {
    notFound();
  }

  const session = await auth();
  const userId = session?.user?.id ?? null;

  let userHasOtherPlayer = false;
  let isOwnProfile = false;

  if (userId) {
    const ownedPlayer = await db.player.findFirst({
      where: { userId, deletedAt: null },
      select: { id: true },
    });

    if (ownedPlayer) {
      isOwnProfile = ownedPlayer.id === result.passport.id;
      userHasOtherPlayer = !isOwnProfile;
    }
  }

  const userAgent = reqHeaders.get("user-agent") ?? undefined;

  return (
    <PlayerPassportView
      passport={result.passport}
      authState={{
        isLoggedIn: Boolean(userId),
        isOwnProfile,
        userHasOtherPlayer,
      }}
      initialUserAgent={userAgent}
    />
  );
}

export default function PublicPlayerPassportPage({
  params,
}: PublicPlayerPassportPageProps) {
  return (
    <main className="min-h-screen bg-background px-3 py-5 sm:px-6 sm:py-8">
      <Suspense
        fallback={
          <div className="mx-auto max-w-2xl space-y-5">
            <div className="h-52 rounded-2xl bg-muted animate-pulse" />
            <div className="h-36 rounded-2xl bg-muted animate-pulse" />
            <div className="h-44 rounded-2xl bg-muted animate-pulse" />
          </div>
        }
      >
        <PassportContent params={params} />
      </Suspense>
    </main>
  );
}

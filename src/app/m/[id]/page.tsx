import React, { Suspense } from "react";
import { PublicTopHeader } from "@/components/public/public-top-header";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { checkStaffAuthority } from "@/lib/auth/staff";
import {
  getPublicMatchScorecard,
  getPublicLiveMatchState,
} from "@/lib/public/public-hub-service";
import { LiveScorecardShell } from "@/components/public/live-scorecard-shell";

interface MatchPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: MatchPageProps): Promise<Metadata> {
  const { id } = await params;
  const data = await getPublicMatchScorecard(id);

  if (!data) {
    return {
      title: "ম্যাচ পাওয়া যায়নি",
      robots: { index: false, follow: false },
    };
  }

  const { match, tournament } = data;
  const teamAName = match.teamA?.name ?? "দল ১";
  const teamBName = match.teamB?.name ?? "দল ২";
  const title = `${teamAName} বনাম ${teamBName} (${match.roundName}) | ${tournament.name}`;
  const desc = match.resultText
    ? `${match.resultText} — সম্পূর্ণ লাইভ স্কোরকার্ড ও ম্যাচের বিস্তারিত দেখুন খেলাঘরে।`
    : `${match.roundName} — ${teamAName} বনাম ${teamBName} লাইভ স্কোরকার্ড খেলাঘরে।`;

  const ogImage = match.ogImageUrl || "/og-fallback.webp";
  const versionQuery = match.ogVersion ? `?v=${match.ogVersion}` : "";
  const matchOgUrl = `/m/${id}${versionQuery}`;

  return {
    title,
    description: desc,
    alternates: {
      canonical: `/m/${id}`,
    },
    openGraph: {
      title,
      description: desc,
      url: matchOgUrl,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: desc,
      images: [ogImage],
    },
  };
}

async function MatchScorecardContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const liveData = await getPublicLiveMatchState({ matchId: id, sinceSeq: 0 });
  const data = liveData?.scorecard ?? (await getPublicMatchScorecard(id));

  if (!data) {
    notFound();
  }

  const { tournament, match } = data;

  const session = await auth();
  const isStaff = session?.user?.id
    ? (
        await checkStaffAuthority({
          tournamentId: tournament.id,
          userId: session.user.id,
          requiredRole: "SCORER",
        })
      ).authorized
    : false;

  const isFinalMatch =
    match.roundName.includes("ফাইনাল") &&
    !match.roundName.includes("সেমি") &&
    !match.roundName.includes("কোয়ার্টার");

  return (
    <LiveScorecardShell
      initialData={data}
      initialLiveOver={liveData?.liveOver}
      initialRecentBalls={liveData?.recentBalls}
      initialChase={liveData?.chase}
      initialCurrentBatters={liveData?.currentBatters}
      initialCurrentBowler={liveData?.currentBowler}
      initialLastSeq={liveData?.lastEventSeq}
      matchId={id}
      isStaff={isStaff}
      isFinalMatch={isFinalMatch}
    />
  );
}

export default function MatchScorecardPage({ params }: MatchPageProps) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <PublicTopHeader />
      <main className="flex-1 py-6 px-4 sm:px-6">
      <Suspense
        fallback={
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="h-8 w-40 rounded-lg bg-muted animate-pulse" />
            <div className="h-44 rounded-2xl bg-muted animate-pulse" />
            <div className="h-64 rounded-2xl bg-muted animate-pulse" />
          </div>
        }
      >
        <MatchScorecardContent params={params} />
      </Suspense>
      </main>
    </div>
  );
}

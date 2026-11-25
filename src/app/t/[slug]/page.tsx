import React, { cache, Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicTournamentHub } from "@/lib/public/public-hub-service";
import { PublicHubView } from "@/components/public/public-hub-view";
import { bn } from "@/lib/i18n/bn";

const getCachedPublicTournamentHub = cache((slug: string) =>
  getPublicTournamentHub(slug)
);

interface PublicTournamentPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: PublicTournamentPageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCachedPublicTournamentHub(slug);

  if (!data) {
    return {
      title: `টুর্নামেন্ট পাওয়া যায়নি | ${bn.app.name}`,
      robots: { index: false, follow: false },
    };
  }

  const { tournament } = data;
  const ogImage = tournament.ogImageUrl || "/og-fallback.webp";
  const versionQuery = tournament.ogVersion ? `?v=${tournament.ogVersion}` : "";
  const tournamentOgUrl = `/t/${slug}${versionQuery}`;

  return {
    title: `${tournament.name} | ${bn.app.name}`,
    description: `${tournament.name} — সরাসরি লাইভ সূচি, ম্যাচের ফলাফল ও টুর্নামেন্ট সেরা লিডারবোর্ড দেখুন খেলাঘরে।`,
    alternates: {
      canonical: `/t/${slug}`,
    },
    openGraph: {
      title: `${tournament.name} | ${bn.app.name}`,
      description: `${tournament.name} — সরাসরি লাইভ সূচি, ম্যাচের ফলাফল ও টুর্নামেন্ট সেরা লিডারবোর্ড`,
      url: tournamentOgUrl,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: tournament.name,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${tournament.name} | ${bn.app.name}`,
      description: `${tournament.name} — সরাসরি লাইভ সূচি, ম্যাচের ফলাফল ও টুর্নামেন্ট সেরা লিডারবোর্ড`,
      images: [ogImage],
    },
  };
}

async function TournamentHubContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getCachedPublicTournamentHub(slug);

  if (!data) {
    notFound();
  }

  return <PublicHubView data={data} />;
}

export default function PublicTournamentPage({
  params,
}: PublicTournamentPageProps) {
  return (
    <main className="min-h-screen bg-background py-6 px-4 sm:px-6">
      <Suspense
        fallback={
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="h-44 rounded-2xl bg-muted animate-pulse" />
            <div className="h-12 rounded-xl bg-muted animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="h-32 rounded-xl bg-muted animate-pulse" />
              <div className="h-32 rounded-xl bg-muted animate-pulse" />
            </div>
          </div>
        }
      >
        <TournamentHubContent params={params} />
      </Suspense>
    </main>
  );
}

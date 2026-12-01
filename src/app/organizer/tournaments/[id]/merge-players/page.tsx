import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getServerLocale } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n/config";
import { checkStaffAuthority } from "@/lib/auth/staff";
import {
  getPlayerMergePreview,
  PlayerSearchItem,
} from "@/lib/player/player-merge-service";
import { PlayerMergeView } from "@/components/player/player-merge-view";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  const dict = getDictionary(locale);
  return {
    title: `${dict.playerMerge.pageTitle} | ${dict.app.name}`,
    robots: {
      index: false,
      follow: false,
    },
  };
}

interface MergePlayersPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    primaryPlayerId?: string;
    duplicatePlayerId?: string;
  }>;
}

async function MergePlayersContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    primaryPlayerId?: string;
    duplicatePlayerId?: string;
  }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/organizer");
  }

  const { id: tournamentId } = await params;
  const { primaryPlayerId, duplicatePlayerId } = await searchParams;

  const authCheck = await checkStaffAuthority({
    tournamentId,
    userId: session.user.id,
    requiredRole: "OWNER",
  });

  if (!authCheck.authorized) {
    if (authCheck.error?.status === 404) {
      notFound();
    }
    redirect(`/organizer/tournaments/${tournamentId}`);
  }

  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId, deletedAt: null },
    select: { id: true, name: true },
  });

  if (!tournament) {
    notFound();
  }

  let initialPrimaryPlayer: PlayerSearchItem | null = null;
  let initialDuplicatePlayer: PlayerSearchItem | null = null;

  if (primaryPlayerId) {
    try {
      initialPrimaryPlayer = await getPlayerMergePreview({
        tournamentId,
        playerId: primaryPlayerId,
        userId: session.user.id,
      });
    } catch {
      // Ignore if pre-selected player preview fails
    }
  }

  if (duplicatePlayerId) {
    try {
      initialDuplicatePlayer = await getPlayerMergePreview({
        tournamentId,
        playerId: duplicatePlayerId,
        userId: session.user.id,
      });
    } catch {
      // Ignore if pre-selected player preview fails
    }
  }

  return (
    <PlayerMergeView
      tournamentId={tournament.id}
      tournamentName={tournament.name}
      initialPrimaryPlayer={initialPrimaryPlayer}
      initialDuplicatePlayer={initialDuplicatePlayer}
    />
  );
}

export default function OrganizerMergePlayersPage({
  params,
  searchParams,
}: MergePlayersPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center p-8 text-sm text-muted-foreground bg-slate-50">
          {"..."}
        </div>
      }
    >
      <MergePlayersContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

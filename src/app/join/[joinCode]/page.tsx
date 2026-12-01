import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { getTeamJoinDetails, TeamServiceError } from "@/lib/team/team-service";
import { PlayerJoinShell } from "./player-join-shell";
import { getServerLocale } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n/config";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ joinCode: string }>;
}): Promise<Metadata> {
  const { joinCode } = await params;
  const locale = await getServerLocale();
  const dict = getDictionary(locale);
  try {
    const data = await getTeamJoinDetails(joinCode);
    const title = dict.playerJoin.metaTitle(data.team.name, data.tournament.name);
    const description = dict.playerJoin.metaDescription(data.team.name, data.tournament.name);

    return {
      title,
      description,
      robots: {
        index: false,
        follow: false,
      },
    };
  } catch {
    return {
      title: `${dict.playerJoin.pageTitle} | ${dict.app.name}`,
      robots: {
        index: false,
        follow: false,
      },
    };
  }
}

interface PlayerJoinPageProps {
  params: Promise<{ joinCode: string }>;
}

async function PlayerJoinContent({ params }: PlayerJoinPageProps) {
  const { joinCode } = await params;

  let teamData;
  try {
    teamData = await getTeamJoinDetails(joinCode);
  } catch (error) {
    if (error instanceof TeamServiceError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  const session = await auth();
  const isLoggedIn = Boolean(session?.user?.id);

  let userPlayer = null;
  if (session?.user?.id) {
    const existingPlayer = await db.player.findUnique({
      where: { userId: session.user.id, deletedAt: null },
      select: {
        id: true,
        name: true,
        khelaghorId: true,
        playingRole: true,
        photoUrl: true,
        area: true,
      },
    });

    if (existingPlayer) {
      userPlayer = {
        id: existingPlayer.id,
        name: existingPlayer.name,
        khelaghorId: existingPlayer.khelaghorId,
        playingRole: existingPlayer.playingRole,
        photoUrl: existingPlayer.photoUrl,
        area: existingPlayer.area,
      };
    }
  }

  const reqHeaders = await headers();
  const userAgent = reqHeaders.get("user-agent") ?? undefined;

  return (
    <PlayerJoinShell
      joinCode={joinCode}
      teamData={teamData}
      initialUserAgent={userAgent}
      userPlayer={userPlayer}
      isLoggedIn={isLoggedIn}
    />
  );
}

export default function PlayerJoinPage({ params }: PlayerJoinPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50/60 dark:bg-slate-950 py-12 px-3 sm:px-4 text-center font-sans">
          <div className="mx-auto max-w-lg space-y-4">
            <div className="h-28 rounded-2xl bg-muted animate-pulse" />
            <div className="h-64 rounded-2xl bg-muted animate-pulse" />
          </div>
        </div>
      }
    >
      <PlayerJoinContent params={params} />
    </Suspense>
  );
}

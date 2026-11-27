import React, { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  resolveScorerAuth,
  SCORER_SESSION_COOKIE,
} from "@/lib/auth/scorer-pin-service";
import { migrateTournamentRules } from "@/lib/cricket/rules-schema";
import type {
  LineupPlayer,
  MatchContext,
  ScoringEvent,
  TossDecision,
} from "@/lib/cricket/scoring-reducer";
import { bn } from "@/lib/i18n/bn";
import { getDictionary } from "@/lib/i18n/config";
import { getServerLocale } from "@/lib/i18n/server";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ScorerOfflineShell } from "./scorer-offline-shell";
import { ScorerPinLoginCard } from "./scorer-pin-login";

export const metadata: Metadata = {
  title: `${bn.scorer.pageTitle} | ${bn.app.name}`,
  robots: { index: false, follow: false },
};

interface ScorerPageProps {
  params: Promise<{ matchId: string }>;
  searchParams: Promise<{ token?: string; staff?: string }>;
}

async function ScorerContent({ params, searchParams }: ScorerPageProps) {
  const [{ matchId }, resolvedSearchParams, session, cookieStore, locale] =
    await Promise.all([params, searchParams, auth(), cookies(), getServerLocale()]);
  const dict = getDictionary(locale);

  const scorerCookie = cookieStore.get(SCORER_SESSION_COOKIE)?.value ?? null;

  // Step 1: Fetch safe match header first (never leak lineup/events before auth)
  const matchHeader = await db.match.findFirst({
    where: {
      id: matchId,
      deletedAt: null,
      tournament: { deletedAt: null },
    },
    select: {
      id: true,
      tournamentId: true,
      matchNo: true,
      roundName: true,
      isBye: true,
      deletedAt: true,
      tournament: {
        select: {
          id: true,
          name: true,
          deletedAt: true,
        },
      },
      teamA: {
        select: {
          id: true,
          name: true,
          deletedAt: true,
        },
      },
      teamB: {
        select: {
          id: true,
          name: true,
          deletedAt: true,
        },
      },
    },
  });

  if (
    !matchHeader ||
    matchHeader.deletedAt !== null ||
    matchHeader.tournament.deletedAt !== null
  ) {
    notFound();
  }

  if (
    matchHeader.isBye ||
    !matchHeader.teamA ||
    matchHeader.teamA.deletedAt !== null ||
    !matchHeader.teamB ||
    matchHeader.teamB.deletedAt !== null
  ) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4 shadow-xs">
          <h1 className="text-lg font-bold text-amber-700 dark:text-amber-400">
            {dict.scorer.invalidMatchForScoring}
          </h1>
          <Link
            href={`/organizer/tournaments/${matchHeader.tournamentId}`}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-bold"
            )}
          >
            {dict.common.back}
          </Link>
        </div>
      </div>
    );
  }

  // Step 2: Resolve Google OAuth Staff OR Volunteer PIN-Link Session Cookie
  const authResult = await resolveScorerAuth({
    tournamentId: matchHeader.tournamentId,
    matchId: matchHeader.id,
    userId: session?.user?.id ?? null,
    scorerCookie,
  });

  if (!authResult.authorized) {
    return (
      <ScorerPinLoginCard
        matchId={matchHeader.id}
        tournamentName={matchHeader.tournament.name}
        matchNo={matchHeader.matchNo}
        roundName={matchHeader.roundName}
        teamAName={matchHeader.teamA.name}
        teamBName={matchHeader.teamB.name}
        initialToken={resolvedSearchParams.token ?? null}
        initialStaffId={resolvedSearchParams.staff ?? null}
      />
    );
  }

  // Step 3: Load full scoring graph after authorization
  const match = await db.match.findFirst({
    where: {
      id: matchId,
      deletedAt: null,
      tournament: { deletedAt: null },
    },
    include: {
      tournament: {
        select: {
          id: true,
          name: true,
          rulesJson: true,
          deletedAt: true,
        },
      },
      teamA: {
        select: {
          id: true,
          name: true,
          shortName: true,
          deletedAt: true,
          squad: {
            where: { isActive: true, player: { deletedAt: null } },
            include: {
              player: {
                select: { id: true, name: true },
              },
            },
          },
        },
      },
      teamB: {
        select: {
          id: true,
          name: true,
          shortName: true,
          deletedAt: true,
          squad: {
            where: { isActive: true, player: { deletedAt: null } },
            include: {
              player: {
                select: { id: true, name: true },
              },
            },
          },
        },
      },
      lineups: {
        where: { player: { deletedAt: null } },
        include: {
          player: {
            select: { id: true, name: true },
          },
        },
      },
      events: {
        orderBy: [{ sequenceNo: "asc" }, { createdAt: "asc" }],
      },
    },
  });

  if (
    !match ||
    match.deletedAt !== null ||
    match.tournament.deletedAt !== null ||
    !match.teamA ||
    !match.teamB
  ) {
    notFound();
  }

  const rules = migrateTournamentRules(
    match.rulesSnapshotJson ?? match.tournament.rulesJson
  );

  const lineupMap = new Map<string, LineupPlayer>();
  for (const l of match.lineups) {
    lineupMap.set(l.playerId, {
      playerId: l.playerId,
      teamId: l.teamId,
      playerName: l.player.name,
      battingOrder: l.battingOrder,
      isPlayingXI: l.isPlayingXI,
      isSubstitute: l.isSubstitute,
    });
  }
  for (const sm of [...match.teamA.squad, ...match.teamB.squad]) {
    if (!lineupMap.has(sm.playerId)) {
      lineupMap.set(sm.playerId, {
        playerId: sm.playerId,
        teamId: sm.teamId,
        playerName: sm.player.name,
        isPlayingXI: true,
      });
    }
  }

  const toss = (match.tossJson ?? null) as {
    wonByTeamId?: string | null;
    decision?: TossDecision | null;
  } | null;

  const context: MatchContext = {
    teamAId: match.teamA.id,
    teamBId: match.teamB.id,
    tossWonByTeamId: toss?.wonByTeamId ?? null,
    tossDecision: toss?.decision ?? null,
  };

  const initialServerEvents: ScoringEvent[] = match.events.map((ev) => {
    const extraPayload = (ev.payloadJson ?? {}) as {
      teamAId?: string | null;
      teamBId?: string | null;
      tossWonByTeamId?: string | null;
      tossDecision?: TossDecision | null;
      battingTeamId?: string | null;
      bowlingTeamId?: string | null;
      allottedBalls?: number | null;
      isSuperOver?: boolean | null;
      crossedOnWicket?: boolean;
    };
    return {
      clientUuid: ev.clientUuid,
      eventKind: ev.eventKind,
      sequenceNo: ev.sequenceNo,
      scorerEpoch: ev.scorerEpoch,
      inningsNo: ev.inningsNo,
      isSuperOver: extraPayload.isSuperOver ?? null,
      teamAId: extraPayload.teamAId ?? null,
      teamBId: extraPayload.teamBId ?? null,
      tossWonByTeamId: extraPayload.tossWonByTeamId ?? null,
      tossDecision: extraPayload.tossDecision ?? null,
      battingTeamId: extraPayload.battingTeamId ?? null,
      bowlingTeamId: extraPayload.bowlingTeamId ?? null,
      allottedBalls: extraPayload.allottedBalls ?? null,
      targetClientUuid: ev.targetClientUuid,
      incomingPlayerId: ev.incomingPlayerId,
      outgoingPlayerId: ev.outgoingPlayerId,
      retiredReason: ev.retiredReason,
      overNo: ev.overNo,
      ballInOver: ev.ballInOver,
      strikerId: ev.strikerId,
      nonStrikerId: ev.nonStrikerId,
      bowlerId: ev.bowlerId,
      runsOffBat: ev.runsOffBat,
      runsRan: ev.runsRan,
      extraType: ev.extraType,
      extraRuns: ev.extraRuns,
      isLegalDelivery: ev.isLegalDelivery,
      isWicket: ev.isWicket,
      wicketType: ev.wicketType,
      outPlayerId: ev.outPlayerId,
      fielderId: ev.fielderId,
      crossedOnWicket: extraPayload.crossedOnWicket,
    };
  });

  return (
    <ScorerOfflineShell
      matchId={match.id}
      tournamentId={match.tournament.id}
      tournamentName={match.tournament.name}
      matchNo={match.matchNo}
      roundName={match.roundName}
      teamAId={match.teamA.id}
      teamBId={match.teamB.id}
      teamAName={match.teamA.name}
      teamBName={match.teamB.name}
      scorerEpoch={match.scorerEpoch}
      rules={rules}
      lineup={Array.from(lineupMap.values())}
      context={context}
      initialServerEvents={initialServerEvents}
      authMode={authResult.mode}
      staffLabel={authResult.staff.label}
    />
  );
}

export default function ScorerPage({ params, searchParams }: ScorerPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-sm font-bold text-slate-600 dark:text-slate-400">
          {bn.common.loading}
        </div>
      }
    >
      <ScorerContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

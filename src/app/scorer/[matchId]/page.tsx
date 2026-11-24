import React, { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { migrateTournamentRules } from "@/lib/cricket/rules-schema";
import type {
  LineupPlayer,
  MatchContext,
  ScoringEvent,
  TossDecision,
} from "@/lib/cricket/scoring-reducer";
import { bn } from "@/lib/i18n/bn";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ScorerOfflineShell } from "./scorer-offline-shell";

export const metadata: Metadata = {
  title: `${bn.scorer.pageTitle} | ${bn.app.name}`,
  robots: { index: false, follow: false },
};

interface ScorerPageProps {
  params: Promise<{ matchId: string }>;
}

async function ScorerContent({ params }: ScorerPageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/organizer/login");
  }

  const { matchId } = await params;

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
    match.tournament.deletedAt !== null
  ) {
    notFound();
  }

  const authCheck = await checkStaffAuthority({
    tournamentId: match.tournamentId,
    userId: session.user.id,
    requiredRole: "SCORER",
  });

  if (!authCheck.authorized) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-4">
          <h1 className="text-lg font-bold text-rose-600">
            {authCheck.error?.message || bn.auth.unauthorizedStaff}
          </h1>
          <Link
            href="/organizer"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            {bn.common.back}
          </Link>
        </div>
      </div>
    );
  }

  if (
    match.isBye ||
    !match.teamA ||
    match.teamA.deletedAt !== null ||
    !match.teamB ||
    match.teamB.deletedAt !== null
  ) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-4">
          <h1 className="text-lg font-bold text-amber-600">
            {bn.scorer.invalidMatchForScoring}
          </h1>
          <Link
            href={`/organizer/tournaments/${match.tournamentId}`}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            {bn.common.back}
          </Link>
        </div>
      </div>
    );
  }

  const rules = migrateTournamentRules(
    match.rulesSnapshotJson ?? match.tournament.rulesJson
  );

  // Build lineup preferring explicit MatchLineup rows and falling back to active SquadMember lists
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
      teamAName={match.teamA.name}
      teamBName={match.teamB.name}
      scorerEpoch={match.scorerEpoch}
      rules={rules}
      lineup={Array.from(lineupMap.values())}
      context={context}
      initialServerEvents={initialServerEvents}
    />
  );
}

export default function ScorerPage({ params }: ScorerPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          {bn.common.loading}
        </div>
      }
    >
      <ScorerContent params={params} />
    </Suspense>
  );
}

import { db } from "@/lib/db";
import { Prisma, TournamentStatus, MatchStatus } from "@prisma/client";
import {
  PublicAnalyticsEventSchema,
} from "./analytics-schema";

export interface RecordAnalyticsEventInput {
  eventName: "tournament_created" | "match_completed" | "card_downloaded" | "share_tapped" | string;
  actorUserId?: string | null;
  tournamentId?: string | null;
  matchId?: string | null;
  metaJson?: Record<string, unknown> | null;
}

/**
 * Server-Side Core Event Recorder.
 * NON-BLOCKING & FAIL-SAFE:
 * Wraps analytics insertion in a robust try-catch so that any analytics write error
 * or DB hiccup NEVER breaks tournament creation, match result saving, or public card actions.
 */
export async function recordAnalyticsEvent(
  input: RecordAnalyticsEventInput
): Promise<{ id: string; eventName: string } | null> {
  try {
    const event = await db.analyticsEvent.create({
      data: {
        eventName: input.eventName,
        actorUserId: input.actorUserId ?? null,
        tournamentId: input.tournamentId ?? null,
        matchId: input.matchId ?? null,
        metaJson: (input.metaJson as Prisma.InputJsonValue) ?? undefined,
      },
      select: {
        id: true,
        eventName: true,
      },
    });

    return event;
  } catch (error) {
    // Fail-safe: log warning but never throw
    console.warn(
      `[Fail-Safe Analytics] Failed to record event "${input.eventName}":`,
      error
    );
    return null;
  }
}

/**
 * Public Analytics Event Recorder (card_downloaded, share_tapped).
 * Validates strictly with PublicAnalyticsEventSchema and records zero PII
 * (no raw IP, no phone, no joinCode).
 */
export async function recordPublicAnalyticsEvent(
  rawInput: unknown
): Promise<{ success: boolean; id?: string }> {
  const parsed = PublicAnalyticsEventSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false };
  }

  const { eventName, tournamentId, matchId, cardType, shareTarget } = parsed.data;

  const metaJson: Record<string, unknown> = {};
  if (cardType) metaJson.cardType = cardType;
  if (shareTarget) metaJson.shareTarget = shareTarget;

  const result = await recordAnalyticsEvent({
    eventName,
    actorUserId: null,
    tournamentId: tournamentId ?? null,
    matchId: matchId ?? null,
    metaJson: Object.keys(metaJson).length > 0 ? metaJson : null,
  });

  return { success: Boolean(result), id: result?.id };
}

export interface OrganizerActivityItem {
  organizerId: string;
  organizerName: string;
  tournamentCount: number;
  isRepeat: boolean;
}

export interface RecentActivityItem {
  id: string;
  eventName: string;
  actorName: string | null;
  tournamentName: string | null;
  tournamentSlug: string | null;
  matchId: string | null;
  cardType: string | null;
  shareTarget: string | null;
  createdAt: Date;
}

export interface FounderStatsData {
  summary: {
    totalTournaments: number;
    ongoingTournaments: number;
    completedTournaments: number;
    draftTournaments: number;
    completedMatches: number;
    distinctOrganizers: number;
    repeatOrganizers: number;
    repeatOrganizerRate: number; // percentage
    cardDownloads: number;
    shareTaps: number;
  };
  organizers: OrganizerActivityItem[];
  recentActivity: RecentActivityItem[];
}

/**
 * Aggregates founder metrics and platform engagement stats.
 *
 * ARCHITECTURAL CONTRACT:
 * 1. Explicit deletedAt: null on all queries (including groupBy and count).
 * 2. Zero PII leaks (only organizer names and anonymized stats, no phones or emails).
 * 3. Accurately tracks repeat-organizer retention (organizers with >= 2 tournaments).
 */
export async function getFounderStats(): Promise<FounderStatsData> {
  // 1. Tournaments counts (all soft-delete filtered explicitly)
  const [
    totalTournaments,
    ongoingTournaments,
    completedTournaments,
    draftTournaments,
    completedMatches,
  ] = await Promise.all([
    db.tournament.count({ where: { deletedAt: null } }),
    db.tournament.count({
      where: { deletedAt: null, status: TournamentStatus.ONGOING },
    }),
    db.tournament.count({
      where: { deletedAt: null, status: TournamentStatus.COMPLETED },
    }),
    db.tournament.count({
      where: { deletedAt: null, status: TournamentStatus.DRAFT },
    }),
    db.match.count({
      where: { deletedAt: null, status: MatchStatus.COMPLETED },
    }),
  ]);

  // 2. Repeat-organizer aggregation via tournament groupBy organizerId
  const organizerGroupings = await db.tournament.groupBy({
    by: ["organizerId"],
    where: { deletedAt: null },
    _count: { id: true },
    orderBy: {
      _count: { id: "desc" },
    },
  });

  const distinctOrganizers = organizerGroupings.length;
  const repeatOrganizers = organizerGroupings.filter(
    (g) => g._count.id >= 2
  ).length;
  const repeatOrganizerRate =
    distinctOrganizers > 0
      ? Math.round((repeatOrganizers / distinctOrganizers) * 100)
      : 0;

  // Fetch organizer display names (no phone/email exposed)
  const organizerIds = organizerGroupings.map((g) => g.organizerId);
  const users = organizerIds.length > 0
    ? await db.user.findMany({
        where: { id: { in: organizerIds } },
        select: { id: true, name: true },
      })
    : [];

  const userMap = new Map<string, string>(users.map((u) => [u.id, u.name]));

  const organizers: OrganizerActivityItem[] = organizerGroupings.map((g) => ({
    organizerId: g.organizerId,
    organizerName: userMap.get(g.organizerId) || "আয়োজক",
    tournamentCount: g._count.id,
    isRepeat: g._count.id >= 2,
  }));

  // 3. Public engagement event counts
  const [cardDownloads, shareTaps] = await Promise.all([
    db.analyticsEvent.count({
      where: { eventName: "card_downloaded" },
    }),
    db.analyticsEvent.count({
      where: { eventName: "share_tapped" },
    }),
  ]);

  // 4. Recent activity log (last 20 events)
  const rawEvents = await db.analyticsEvent.findMany({
    take: 20,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      eventName: true,
      tournamentId: true,
      matchId: true,
      metaJson: true,
      createdAt: true,
      actorUser: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  // Resolve tournament names for the recent activity log
  const tournamentIds = Array.from(
    new Set(rawEvents.map((e) => e.tournamentId).filter(Boolean))
  ) as string[];

  const tournamentList = tournamentIds.length > 0
    ? await db.tournament.findMany({
        where: { id: { in: tournamentIds }, deletedAt: null },
        select: { id: true, name: true, slug: true },
      })
    : [];

  const tournamentMap = new Map<string, { name: string; slug: string }>(
    tournamentList.map((t) => [t.id, { name: t.name, slug: t.slug }])
  );

  const recentActivity: RecentActivityItem[] = rawEvents.map((e) => {
    const meta = (e.metaJson as Record<string, unknown>) || {};
    const tInfo = e.tournamentId ? tournamentMap.get(e.tournamentId) : null;

    return {
      id: e.id,
      eventName: e.eventName,
      actorName: e.actorUser?.name ?? null,
      tournamentName: tInfo?.name ?? null,
      tournamentSlug: tInfo?.slug ?? null,
      matchId: e.matchId,
      cardType: typeof meta.cardType === "string" ? meta.cardType : null,
      shareTarget: typeof meta.shareTarget === "string" ? meta.shareTarget : null,
      createdAt: e.createdAt,
    };
  });

  return {
    summary: {
      totalTournaments,
      ongoingTournaments,
      completedTournaments,
      draftTournaments,
      completedMatches,
      distinctOrganizers,
      repeatOrganizers,
      repeatOrganizerRate,
      cardDownloads,
      shareTaps,
    },
    organizers,
    recentActivity,
  };
}

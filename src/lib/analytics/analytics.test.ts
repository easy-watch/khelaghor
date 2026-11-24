import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { db } from "@/lib/db";
import {
  recordAnalyticsEvent,
  recordPublicAnalyticsEvent,
  getFounderStats,
} from "./analytics-service";
import { PublicAnalyticsEventSchema } from "./analytics-schema";
import { rateLimiter, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";
import { POST as publicAnalyticsHandler } from "@/app/api/public/analytics/route";
import { GET as founderStatsApiHandler } from "@/app/api/founder/stats/route";
import { NextRequest } from "next/server";
import { MatchStatus, MatchResultType } from "@prisma/client";

// Mock auth for testing founder stats API
vi.mock("@/auth", () => ({
  auth: vi.fn(),
}));

import { auth } from "@/auth";

describe("Task P.3: Rate-Limited Pilot Analytics & Founder Stats Page", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    rateLimiter.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("1. Core Server-Side Analytics & Non-Blocking Fail-Safe", () => {
    it("records tournament_created with actorUserId and tournamentId", async () => {
      const user = await db.user.create({
        data: {
          name: "আয়োজক তানভীর",
          email: `tanvir-${Date.now()}@test.com`,
        },
      });

      const tournament = await db.tournament.create({
        data: {
          name: "পাইলট কাপ ১",
          slug: `pilot-cup-1-${Date.now()}`,
          organizerId: user.id,
          rulesJson: { playersPerTeam: 9, oversPerInnings: 8 },
        },
      });

      const event = await recordAnalyticsEvent({
        eventName: "tournament_created",
        actorUserId: user.id,
        tournamentId: tournament.id,
        metaJson: { format: "KNOCKOUT", pitchType: "SHORT_PITCH" },
      });

      expect(event).not.toBeNull();
      expect(event?.eventName).toBe("tournament_created");

      // Verify in DB
      const dbEvent = await db.analyticsEvent.findUnique({
        where: { id: event!.id },
      });
      expect(dbEvent).not.toBeNull();
      expect(dbEvent?.actorUserId).toBe(user.id);
      expect(dbEvent?.tournamentId).toBe(tournament.id);
      expect((dbEvent?.metaJson as Record<string, unknown>)?.format).toBe("KNOCKOUT");
    });

    it("records match_completed with actorUserId, tournamentId, and matchId", async () => {
      const user = await db.user.create({
        data: {
          name: "স্কোরার রাকিব",
          email: `scorer-${Date.now()}@test.com`,
        },
      });

      const tournament = await db.tournament.create({
        data: {
          name: "পাইলট কাপ ২",
          slug: `pilot-cup-2-${Date.now()}`,
          organizerId: user.id,
          rulesJson: { playersPerTeam: 9, oversPerInnings: 8 },
        },
      });

      const match = await db.match.create({
        data: {
          tournamentId: tournament.id,
          matchNo: 1,
          roundNumber: 1,
          roundName: "১ম রাউন্ড",
          status: MatchStatus.COMPLETED,
          resultType: MatchResultType.BY_RUNS,
          marginRuns: 12,
        },
      });

      const event = await recordAnalyticsEvent({
        eventName: "match_completed",
        actorUserId: user.id,
        tournamentId: tournament.id,
        matchId: match.id,
        metaJson: { matchNo: 1, resultType: "BY_RUNS", marginRuns: 12 },
      });

      expect(event).not.toBeNull();
      expect(event?.eventName).toBe("match_completed");

      const dbEvent = await db.analyticsEvent.findUnique({
        where: { id: event!.id },
      });
      expect(dbEvent?.matchId).toBe(match.id);
      expect(dbEvent?.actorUserId).toBe(user.id);
    });

    it("fail-safe: never throws or crashes if database write fails", async () => {
      const spy = vi.spyOn(db.analyticsEvent, "create").mockRejectedValueOnce(new Error("DB_CONNECTION_TIMEOUT"));

      const result = await recordAnalyticsEvent({
        eventName: "tournament_created",
        actorUserId: "non-existent-user",
        tournamentId: "t-1",
      });

      expect(result).toBeNull();
      spy.mockRestore();
    });
  });

  describe("2. Public Analytics Endpoint & Rate Limiting (429)", () => {
    it("validates strict public schema rejecting unrecognized or PII fields", () => {
      const valid = PublicAnalyticsEventSchema.safeParse({
        eventName: "card_downloaded",
        cardType: "RESULT",
        tournamentId: "clxxxxxx",
      });
      expect(valid.success).toBe(true);

      const invalidPii = PublicAnalyticsEventSchema.safeParse({
        eventName: "card_downloaded",
        ipAddress: "192.168.1.1", // Extraneous PII field
        phoneNumber: "01711111111",
      });
      expect(invalidPii.success).toBe(false);

      const invalidEvent = PublicAnalyticsEventSchema.safeParse({
        eventName: "admin_login",
      });
      expect(invalidEvent.success).toBe(false);
    });

    it("records public card_downloaded and share_tapped without storing PII", async () => {
      const res = await recordPublicAnalyticsEvent({
        eventName: "card_downloaded",
        cardType: "RESULT",
      });

      expect(res.success).toBe(true);
      expect(res.id).toBeDefined();

      const stored = await db.analyticsEvent.findUnique({
        where: { id: res.id! },
      });
      expect(stored?.eventName).toBe("card_downloaded");
      expect(stored?.actorUserId).toBeNull();
      expect((stored?.metaJson as Record<string, unknown>)?.cardType).toBe("RESULT");
    });

    it("rate-limits rapid spam taps from the same IP with 429", async () => {
      const testIp = "10.0.0.88";

      // POST /api/public/analytics up to the preset limit (20 requests per minute)
      for (let i = 0; i < RATE_LIMIT_PRESETS.ANALYTICS_EVENT.limit; i++) {
        const req = new NextRequest("http://localhost:3000/api/public/analytics", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": testIp,
          },
          body: JSON.stringify({
            eventName: "card_downloaded",
            cardType: "FIXTURE",
          }),
        });

        const response = await publicAnalyticsHandler(req);
        expect(response.status).toBe(201);
      }

      // 21st request from same IP must be rejected with 429
      const spamReq = new NextRequest("http://localhost:3000/api/public/analytics", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": testIp,
        },
        body: JSON.stringify({
          eventName: "card_downloaded",
          cardType: "FIXTURE",
        }),
      });

      const spamResponse = await publicAnalyticsHandler(spamReq);
      expect(spamResponse.status).toBe(429);

      const data = await spamResponse.json();
      expect(data.code).toBe("RATE_LIMITED");
      expect(spamResponse.headers.get("Retry-After")).toBeDefined();
      expect(spamResponse.headers.get("X-RateLimit-Remaining")).toBe("0");

      // Different IP is still allowed
      const cleanReq = new NextRequest("http://localhost:3000/api/public/analytics", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "10.0.0.99",
        },
        body: JSON.stringify({
          eventName: "share_tapped",
          shareTarget: "whatsapp",
        }),
      });

      const cleanResponse = await publicAnalyticsHandler(cleanReq);
      expect(cleanResponse.status).toBe(201);
    });
  });

  describe("3. Repeat-Organizer Aggregation & Soft-Delete Safe Founder Stats", () => {
    it("aggregates repeat-organizers (>= 2 tournaments) and excludes soft-deleted records", async () => {
      const organizerA = await db.user.create({
        data: {
          name: "রিপিট আয়োজক জামাল",
          email: `jamal-${Date.now()}@khelaghor.test`,
        },
      });

      const organizerB = await db.user.create({
        data: {
          name: "একক আয়োজক কামাল",
          email: `kamal-${Date.now()}@khelaghor.test`,
        },
      });

      // Organizer A creates 2 active tournaments
      await db.tournament.create({
        data: {
          name: "জামাল কাপ ১",
          slug: `jamal-cup-1-${Date.now()}`,
          organizerId: organizerA.id,
          rulesJson: { playersPerTeam: 9, oversPerInnings: 8 },
        },
      });

      await db.tournament.create({
        data: {
          name: "জামাল কাপ ২",
          slug: `jamal-cup-2-${Date.now()}`,
          organizerId: organizerA.id,
          rulesJson: { playersPerTeam: 9, oversPerInnings: 8 },
        },
      });

      // Organizer B creates 1 active tournament
      await db.tournament.create({
        data: {
          name: "কামাল কাপ ১",
          slug: `kamal-cup-1-${Date.now()}`,
          organizerId: organizerB.id,
          rulesJson: { playersPerTeam: 9, oversPerInnings: 8 },
        },
      });

      // Soft-deleted tournament for Organizer B (MUST be excluded)
      await db.tournament.create({
        data: {
          name: "কামাল ডিলিটেড কাপ",
          slug: `kamal-deleted-cup-${Date.now()}`,
          organizerId: organizerB.id,
          rulesJson: { playersPerTeam: 9, oversPerInnings: 8 },
          deletedAt: new Date(),
        },
      });

      const stats = await getFounderStats();

      // Find organizers in the aggregated leaderboard
      const jamalStats = stats.organizers.find((o) => o.organizerId === organizerA.id);
      const kamalStats = stats.organizers.find((o) => o.organizerId === organizerB.id);

      expect(jamalStats).toBeDefined();
      expect(jamalStats?.tournamentCount).toBe(2);
      expect(jamalStats?.isRepeat).toBe(true);

      expect(kamalStats).toBeDefined();
      expect(kamalStats?.tournamentCount).toBe(1); // Deleted tournament excluded!
      expect(kamalStats?.isRepeat).toBe(false);

      expect(stats.summary.repeatOrganizers).toBeGreaterThanOrEqual(1);
      expect(stats.summary.distinctOrganizers).toBeGreaterThanOrEqual(2);
    });

    it("founder stats API enforces 401 unauthenticated, 403 non-founder, 200 founder", async () => {
      process.env.FOUNDER_EMAILS = "founder@khelaghor.app";

      // 1. Unauthenticated (401)
      (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
      const res401 = await founderStatsApiHandler();
      expect(res401.status).toBe(401);

      // 2. Non-founder organizer (403)
      (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        user: { id: "reg-user-1", email: "organizer@club.com" },
      });
      const res403 = await founderStatsApiHandler();
      expect(res403.status).toBe(403);

      // 3. Authorized founder (200)
      (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        user: { id: "founder-user-1", email: "founder@khelaghor.app" },
      });
      const res200 = await founderStatsApiHandler();
      expect(res200.status).toBe(200);

      const json = await res200.json();
      expect(json.success).toBe(true);
      expect(json.summary).toBeDefined();
      expect(json.summary.totalTournaments).toBeTypeOf("number");
      expect(Array.isArray(json.organizers)).toBe(true);
      expect(Array.isArray(json.recentActivity)).toBe(true);
    });
  });
});

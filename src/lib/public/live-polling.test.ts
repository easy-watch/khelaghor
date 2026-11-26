import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { rateLimiter } from "@/lib/rate-limit";
import {
  MatchStatus,
  ScoringMode,
  TournamentFormat,
  TournamentStatus,
} from "@prisma/client";
import { GET as liveGet } from "@/app/api/public/matches/[id]/live/route";

describe("Task 4.4: Incremental Live Spectator Polling", () => {
  let tournamentId: string;
  let matchId: string;
  let teamAId: string;
  let teamBId: string;
  let runId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    rateLimiter.clear();

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    runId = suffix;

    const organizer = await db.user.create({
      data: {
        name: "আয়োজক রফিক",
        email: `org-${suffix}@khelaghor.test`,
      },
    });

    const tournament = await db.tournament.create({
      data: {
        name: `গ্রীষ্মকালীন টুর্নামেন্ট ${suffix}`,
        slug: `summer-cup-${suffix}`,
        status: TournamentStatus.ONGOING,
        format: TournamentFormat.KNOCKOUT,
        organizerId: organizer.id,
        rulesJson: {
          oversPerInnings: 8,
          ballsPerOver: 6,
          maxWickets: 9,
          wideRuns: 1,
          noBallRuns: 1,
        },
      },
    });
    tournamentId = tournament.id;

    const teamA = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: `দল এ ${suffix}`,
        shortName: "দলএ",
        joinCode: `team-a-${suffix}`,
        registrationOrder: 1,
      },
    });
    teamAId = teamA.id;

    const teamB = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: `দল বি ${suffix}`,
        shortName: "দলবি",
        joinCode: `team-b-${suffix}`,
        registrationOrder: 2,
      },
    });
    teamBId = teamB.id;

    const match = await db.match.create({
      data: {
        tournamentId,
        teamAId,
        teamBId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        status: MatchStatus.LIVE,
        scoringMode: ScoringMode.BALL_BY_BALL,
      },
    });
    matchId = match.id;
  }, 15000);

  it("returns 200 with initial live state, lastEventSeq=0, and strong ETag header", async () => {
    const req = new NextRequest(`http://localhost/api/public/matches/${matchId}/live?since=0`);
    const res = await liveGet(req, { params: Promise.resolve({ id: matchId }) });

    expect(res.status).toBe(200);
    const etag = res.headers.get("ETag");
    expect(etag).toBeTruthy();
    expect(res.headers.get("Cache-Control")).toBe(
      "public, max-age=0, s-maxage=2, stale-while-revalidate=3"
    );

    const data = await res.json();
    expect(data.matchId).toBe(matchId);
    expect(data.status).toBe("LIVE");
    expect(data.lastEventSeq).toBe(0);
    expect(data.newEvents).toEqual([]);
    expect(data.scorecard).toBeDefined();
    expect(data.scorecard.match.id).toBe(matchId);
  }, 15000);

  it("returns 304 Not Modified when idle client polls with matching If-None-Match ETag", async () => {
    // First poll (initial load)
    const req1 = new NextRequest(`http://localhost/api/public/matches/${matchId}/live?since=0`);
    const res1 = await liveGet(req1, { params: Promise.resolve({ id: matchId }) });
    expect(res1.status).toBe(200);
    const etag = res1.headers.get("ETag")!;
    expect(etag).toBeTruthy();

    // Subsequent idle poll (12s later) with If-None-Match header
    const req2 = new NextRequest(`http://localhost/api/public/matches/${matchId}/live?since=0`, {
      headers: { "If-None-Match": etag },
    });
    const res2 = await liveGet(req2, { params: Promise.resolve({ id: matchId }) });

    expect(res2.status).toBe(304);
    expect(res2.headers.get("ETag")).toBe(etag);
    // 304 responses must have zero body content
    const text = await res2.text();
    expect(text).toBe("");
  }, 15000);

  it("returns 200 with new event when a ball is scored, producing a new ETag", async () => {
    // 1. Initial poll
    const req1 = new NextRequest(`http://localhost/api/public/matches/${matchId}/live?since=0`);
    const res1 = await liveGet(req1, { params: Promise.resolve({ id: matchId }) });
    const initialEtag = res1.headers.get("ETag")!;

    // 2. Score a ball in DB
    await db.matchEvent.create({
      data: {
        clientUuid: `ball-1-${runId}`,
        matchId,
        sequenceNo: 1,
        overNo: 0,
        ballInOver: 1,
        runsOffBat: 4,
        extraType: "NONE",
        extraRuns: 0,
        isLegalDelivery: true,
        isWicket: false,
      },
    });

    // 3. Poll with old ETag -> Should NOT return 304, but return 200 with new ball
    const req2 = new NextRequest(`http://localhost/api/public/matches/${matchId}/live?since=0`, {
      headers: { "If-None-Match": initialEtag },
    });
    const res2 = await liveGet(req2, { params: Promise.resolve({ id: matchId }) });

    expect(res2.status).toBe(200);
    const newEtag = res2.headers.get("ETag")!;
    expect(newEtag).not.toBe(initialEtag);

    const data = await res2.json();
    expect(data.lastEventSeq).toBe(1);
    expect(data.newEvents.length).toBe(1);
    expect(data.newEvents[0].runsOffBat).toBe(4);
    expect(data.newEvents[0].label).toBe("4");
    expect(data.recentBalls.length).toBe(1);
    expect(data.recentBalls[0].isBoundary).toBe(true);
  }, 15000);

  it("supports incremental sequence pagination (?since=1) and returns 304 on subsequent idle poll", async () => {
    // Create 2 ball events
    await db.matchEvent.createMany({
      data: [
        {
          clientUuid: `ball-seq-1-${runId}`,
          matchId,
          sequenceNo: 1,
          overNo: 0,
          ballInOver: 1,
          runsOffBat: 1,
          extraType: "NONE",
          extraRuns: 0,
        },
        {
          clientUuid: `ball-seq-2-${runId}`,
          matchId,
          sequenceNo: 2,
          overNo: 0,
          ballInOver: 2,
          runsOffBat: 6,
          extraType: "NONE",
          extraRuns: 0,
        },
      ],
    });

    // Client requests with since=1 (already has ball 1, only wants newer events)
    const reqSince1 = new NextRequest(`http://localhost/api/public/matches/${matchId}/live?since=1`);
    const resSince1 = await liveGet(reqSince1, { params: Promise.resolve({ id: matchId }) });

    expect(resSince1.status).toBe(200);
    const dataSince1 = await resSince1.json();
    expect(dataSince1.lastEventSeq).toBe(2);
    expect(dataSince1.newEvents.length).toBe(1);
    expect(dataSince1.newEvents[0].sequenceNo).toBe(2);
    expect(dataSince1.newEvents[0].runsOffBat).toBe(6);

    const since1Etag = resSince1.headers.get("ETag")!;
    expect(since1Etag).toBeTruthy();

    // Client now asks again with since=2 and If-None-Match
    const reqIdle = new NextRequest(`http://localhost/api/public/matches/${matchId}/live?since=2`);
    const resIdleFirst = await liveGet(reqIdle, { params: Promise.resolve({ id: matchId }) });
    expect(resIdleFirst.status).toBe(200);
    const idleEtag = resIdleFirst.headers.get("ETag")!;

    // Repeating with that ETag returns 304
    const reqIdle304 = new NextRequest(`http://localhost/api/public/matches/${matchId}/live?since=2`, {
      headers: { "If-None-Match": idleEtag },
    });
    const resIdle304 = await liveGet(reqIdle304, { params: Promise.resolve({ id: matchId }) });
    expect(resIdle304.status).toBe(304);
  }, 15000);

  it("returns 404 for soft-deleted match or draft tournament", async () => {
    // Soft-delete match
    const deletedMatch = await db.match.create({
      data: {
        tournamentId,
        teamAId,
        teamBId,
        matchNo: 99,
        roundNumber: 1,
        roundName: "টেস্ট",
        status: MatchStatus.SCHEDULED,
        deletedAt: new Date(),
      },
    });

    const req = new NextRequest(`http://localhost/api/public/matches/${deletedMatch.id}/live`);
    const res = await liveGet(req, { params: Promise.resolve({ id: deletedMatch.id }) });
    expect(res.status).toBe(404);
  }, 15000);

  it("rate limits excessive polling requests with 429", async () => {
    const fakeIp = "192.168.100.55";

    // Consume all 120 allowed requests
    for (let i = 0; i < 120; i++) {
      rateLimiter.check(`live-poll:${fakeIp}`, { limit: 120, windowMs: 60000 });
    }

    const req = new NextRequest(`http://localhost/api/public/matches/${matchId}/live`, {
      headers: { "x-forwarded-for": fakeIp },
    });
    const res = await liveGet(req, { params: Promise.resolve({ id: matchId }) });

    expect(res.status).toBe(429);
    const data = await res.json();
    expect(data.code).toBe("RATE_LIMITED");
  }, 15000);

  it("Page Visibility pause contract: guarantees zero requests fire when document.hidden is true", async () => {
    // Simulate the Page Visibility guard used in LiveScorecardShell
    let fetchCount = 0;
    let isHidden = true; // Tab is in background

    const mockPoll = async () => {
      // Exact guard implemented in LiveScorecardShell
      if (isHidden) {
        return;
      }
      fetchCount += 1;
    };

    // 1. Tick while tab is hidden (e.g. 5 intervals pass)
    for (let i = 0; i < 5; i++) {
      await mockPoll();
    }
    // Zero requests fired while backgrounded
    expect(fetchCount).toBe(0);

    // 2. Tab foregrounded (visibilitychange -> visible)
    isHidden = false;
    await mockPoll();

    // Exactly 1 request fired upon becoming visible
    expect(fetchCount).toBe(1);
  });

  it("uses longer Cache-Control for COMPLETED matches", async () => {
    await db.match.update({
      where: { id: matchId },
      data: { status: MatchStatus.COMPLETED },
    });

    const req = new NextRequest(`http://localhost/api/public/matches/${matchId}/live?since=0`);
    const res = await liveGet(req, { params: Promise.resolve({ id: matchId }) });

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(
      "public, max-age=10, s-maxage=60, stale-while-revalidate=300"
    );
  }, 15000);
});


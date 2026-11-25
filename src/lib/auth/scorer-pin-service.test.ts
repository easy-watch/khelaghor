import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { generateKhelaghorId } from "@/lib/security/khelaghor-id";
import { rateLimiter } from "@/lib/rate-limit";
import {
  MatchStatus,
  ScoringMode,
  StaffRole,
  TournamentFormat,
} from "@prisma/client";
import {
  getScorerPinSecret,
  resolveScorerAuth,
  ScorerPinError,
  SCORER_SESSION_COOKIE,
} from "./scorer-pin-service";
import type { ScoringEvent } from "@/lib/cricket/scoring-reducer";

const mockAuth = vi.fn();
vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

import {
  GET as scorerLinksGet,
  POST as scorerLinksPost,
} from "@/app/api/tournaments/[id]/scorer-links/route";
import { DELETE as scorerLinksDelete } from "@/app/api/tournaments/[id]/scorer-links/[staffId]/route";
import { POST as scorerAuthPost } from "@/app/api/scorer/auth/route";
import { POST as takeoverPost } from "@/app/api/matches/[id]/takeover/route";
import { POST as batchPost } from "@/app/api/matches/[id]/events/batch/route";

describe("Task 4.3: Scorer Staff PIN-Link & Epoch Takeover", () => {
  let ownerUserId: string;
  let staffScorerUserId: string;
  let outsiderUserId: string;
  let tournamentId: string;
  let teamAId: string;
  let teamBId: string;
  let match1Id: string;
  let match2Id: string;
  let a1Id: string;
  let a2Id: string;
  let b1Id: string;
  let runId: string;

  const u = (k: string) => `${runId}-${k}`;

  beforeEach(async () => {
    vi.clearAllMocks();
    rateLimiter.clear();

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    runId = suffix;

    const owner = await db.user.create({
      data: {
        name: "আয়োজক করিম",
        email: `owner-${suffix}@khelaghor.test`,
      },
    });
    ownerUserId = owner.id;

    const staffScorer = await db.user.create({
      data: {
        name: "রেজিস্টার্ড স্কোরার",
        email: `staffscorer-${suffix}@khelaghor.test`,
      },
    });
    staffScorerUserId = staffScorer.id;

    const outsider = await db.user.create({
      data: {
        name: "বহিরাগত",
        email: `outsider-${suffix}@khelaghor.test`,
      },
    });
    outsiderUserId = outsider.id;

    const tournament = await db.tournament.create({
      data: {
        name: `পিন-লিঙ্ক কাপ ${suffix}`,
        slug: `pin-link-${suffix}`,
        organizerId: ownerUserId,
        format: TournamentFormat.KNOCKOUT,
        rulesJson: {
          schemaVersion: 1,
          playersPerTeam: 3,
          oversPerInnings: 2,
          ballsPerOver: 6,
          lastManStands: true,
          wideRuns: 1,
          wideRebowl: true,
          noBallRuns: 1,
          noBallRebowl: true,
          maxOversPerBowler: 1,
        },
        staff: {
          create: [
            {
              userId: ownerUserId,
              label: "টুর্নামেন্ট মালিক",
              role: StaffRole.OWNER,
              isActive: true,
            },
            {
              userId: staffScorerUserId,
              label: "সাধারণ স্কোরার",
              role: StaffRole.SCORER,
              isActive: true,
            },
          ],
        },
      },
    });
    tournamentId = tournament.id;

    const teamA = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "ঢাকা ডায়নামাইটস",
        shortName: "DD",
        joinCode: `dd-${suffix}`,
        registrationOrder: 1,
      },
    });
    teamAId = teamA.id;

    const teamB = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "সিলেট সিক্সার্স",
        shortName: "SS",
        joinCode: `ss-${suffix}`,
        registrationOrder: 2,
      },
    });
    teamBId = teamB.id;

    let seq = Math.floor((Date.now() % 10000000) + Math.random() * 10000);
    const addPlayer = async (name: string, teamId: string) => {
      const p = await db.player.create({
        data: {
          name,
          khelaghorId: generateKhelaghorId(seq++),
          playingRole: "ALL_ROUNDER",
        },
      });
      await db.squadMember.create({
        data: { tournamentId, teamId, playerId: p.id },
      });
      return p.id;
    };

    a1Id = await addPlayer("মুশফিক", teamAId);
    a2Id = await addPlayer("মাহমুদউল্লাহ", teamAId);
    await addPlayer("মেহেদী", teamAId);
    b1Id = await addPlayer("মুস্তাফিজ", teamBId);
    await addPlayer("ইবাদত", teamBId);
    await addPlayer("নাসুম", teamBId);

    const m1 = await db.match.create({
      data: {
        tournamentId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        teamAId,
        teamBId,
        scoringMode: ScoringMode.BALL_BY_BALL,
        status: MatchStatus.SCHEDULED,
        scorerEpoch: 1,
      },
    });
    match1Id = m1.id;

    const m2 = await db.match.create({
      data: {
        tournamentId,
        matchNo: 2,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        teamAId,
        teamBId,
        scoringMode: ScoringMode.BALL_BY_BALL,
        status: MatchStatus.SCHEDULED,
        scorerEpoch: 1,
      },
    });
    match2Id = m2.id;
  }, 15000);

  it("allows OWNER to create/list/revoke Scorer PIN-links without leaking hashes and blocks SCORER/outsider (403)", { timeout: 15000 }, async () => {
    // Non-owner SCORER cannot issue PIN-links
    mockAuth.mockResolvedValueOnce({ user: { id: staffScorerUserId } });
    const reqByScorer = new NextRequest(
      `http://localhost/api/tournaments/${tournamentId}/scorer-links`,
      {
        method: "POST",
        body: JSON.stringify({ label: "ভলান্টিয়ার" }),
      }
    );
    const resByScorer = await scorerLinksPost(reqByScorer, {
      params: Promise.resolve({ id: tournamentId }),
    });
    expect(resByScorer.status).toBe(403);

    // Outsider cannot list PIN-links
    mockAuth.mockResolvedValueOnce({ user: { id: outsiderUserId } });
    const reqListOutsider = new NextRequest(
      `http://localhost/api/tournaments/${tournamentId}/scorer-links`
    );
    const resListOutsider = await scorerLinksGet(reqListOutsider, {
      params: Promise.resolve({ id: tournamentId }),
    });
    expect(resListOutsider.status).toBe(403);

    // OWNER creates match-scoped, time-bounded PIN-link with Bengali digits customPin
    mockAuth.mockResolvedValueOnce({ user: { id: ownerUserId } });
    const reqCreate = new NextRequest(
      `http://localhost/api/tournaments/${tournamentId}/scorer-links`,
      {
        method: "POST",
        body: JSON.stringify({
          label: "মাঠ স্কোরার ১",
          customPin: "৪৮২৯১০",
          scopedMatchId: match1Id,
          expiresInHours: 12,
        }),
      }
    );
    const resCreate = await scorerLinksPost(reqCreate, {
      params: Promise.resolve({ id: tournamentId }),
    });
    expect(resCreate.status).toBe(201);
    const createdJson = await resCreate.json();
    expect(createdJson.pin).toBe("482910");
    expect(createdJson.linkToken).toBeTruthy();
    expect(createdJson.staff.role).toBe("SCORER");
    expect(createdJson.staff.scopedMatchId).toBe(match1Id);
    expect(createdJson.staff.scorerPinHash).toBeUndefined();
    expect(createdJson.staff.pinTokenHash).toBeUndefined();

    // DB stores hashed secrets, never raw PIN/token
    const dbRow = await db.tournamentStaff.findUnique({
      where: { id: createdJson.staff.id },
    });
    expect(dbRow?.scorerPinHash).toBeTruthy();
    expect(dbRow?.scorerPinHash).not.toBe("482910");
    expect(dbRow?.pinTokenHash).toBeTruthy();
    expect(dbRow?.pinTokenHash).not.toBe(createdJson.linkToken);

    // OWNER lists links: no hashes leaked
    mockAuth.mockResolvedValueOnce({ user: { id: ownerUserId } });
    const resList = await scorerLinksGet(
      new NextRequest(`http://localhost/api/tournaments/${tournamentId}/scorer-links`),
      { params: Promise.resolve({ id: tournamentId }) }
    );
    expect(resList.status).toBe(200);
    const listJson = await resList.json();
    expect(listJson.links).toHaveLength(1);
    expect(listJson.links[0].scorerPinHash).toBeUndefined();
    expect(listJson.links[0].pinTokenHash).toBeUndefined();

    // OWNER revokes link
    mockAuth.mockResolvedValueOnce({ user: { id: ownerUserId } });
    const resRevoke = await scorerLinksDelete(
      new NextRequest(
        `http://localhost/api/tournaments/${tournamentId}/scorer-links/${createdJson.staff.id}`,
        { method: "DELETE" }
      ),
      {
        params: Promise.resolve({
          id: tournamentId,
          staffId: createdJson.staff.id,
        }),
      }
    );
    expect(resRevoke.status).toBe(200);
    const revokedJson = await resRevoke.json();
    expect(revokedJson.staff.isActive).toBe(false);
  });

  it("authenticates volunteer via PIN-link, enforces match scope & expiry, and revokes active session immediately", { timeout: 15000 }, async () => {
    // 1. OWNER creates match-scoped PIN-link for match1
    mockAuth.mockResolvedValueOnce({ user: { id: ownerUserId } });
    const resCreate = await scorerLinksPost(
      new NextRequest(
        `http://localhost/api/tournaments/${tournamentId}/scorer-links`,
        {
          method: "POST",
          body: JSON.stringify({
            label: "ভলান্টিয়ার রাকিব",
            scopedMatchId: match1Id,
            expiresInHours: 6,
          }),
        }
      ),
      { params: Promise.resolve({ id: tournamentId }) }
    );
    const { staff, pin, linkToken } = await resCreate.json();

    // 2. Rejects login attempt on match2 (out of scope)
    const resWrongMatch = await scorerAuthPost(
      new NextRequest("http://localhost/api/scorer/auth", {
        method: "POST",
        body: JSON.stringify({ matchId: match2Id, pin }),
      })
    );
    expect(resWrongMatch.status).toBe(401);

    // 3. Authenticates via linkToken on match1 and sets HttpOnly cookie
    const resTokenAuth = await scorerAuthPost(
      new NextRequest("http://localhost/api/scorer/auth", {
        method: "POST",
        body: JSON.stringify({ matchId: match1Id, token: linkToken }),
      })
    );
    expect(resTokenAuth.status).toBe(200);
    const cookieVal = resTokenAuth.cookies.get(SCORER_SESSION_COOKIE)?.value;
    expect(cookieVal).toBeTruthy();

    // 4. resolveScorerAuth authorizes match1 with cookie, blocks match2
    const authMatch1 = await resolveScorerAuth({
      tournamentId,
      matchId: match1Id,
      scorerCookie: cookieVal,
    });
    expect(authMatch1.authorized).toBe(true);
    if (authMatch1.authorized) {
      expect(authMatch1.mode).toBe("PIN_STAFF");
      expect(authMatch1.staffId).toBe(staff.id);
    }

    const authMatch2 = await resolveScorerAuth({
      tournamentId,
      matchId: match2Id,
      scorerCookie: cookieVal,
    });
    expect(authMatch2.authorized).toBe(false);

    // 5. Volunteer scores MATCH_START + INNINGS_START + BALL via batch sync without Google login
    mockAuth.mockResolvedValueOnce(null);
    const events: ScoringEvent[] = [
      {
        clientUuid: u("pin-ms"),
        eventKind: "MATCH_START",
        sequenceNo: 1,
        teamAId,
        teamBId,
        tossWonByTeamId: teamAId,
        tossDecision: "BAT",
      },
      {
        clientUuid: u("pin-is"),
        eventKind: "INNINGS_START",
        sequenceNo: 2,
        inningsNo: 1,
        battingTeamId: teamAId,
        bowlingTeamId: teamBId,
        strikerId: a1Id,
        nonStrikerId: a2Id,
        bowlerId: b1Id,
      },
      {
        clientUuid: u("pin-b1"),
        eventKind: "BALL",
        sequenceNo: 3,
        inningsNo: 1,
        runsOffBat: 4,
        runsRan: 4,
        extraType: "NONE",
        extraRuns: 0,
        isLegalDelivery: true,
        isWicket: false,
      },
    ];

    const batchReq = new NextRequest(
      `http://localhost/api/matches/${match1Id}/events/batch`,
      {
        method: "POST",
        headers: {
          cookie: `${SCORER_SESSION_COOKIE}=${cookieVal}`,
        },
        body: JSON.stringify({ scorerEpoch: 1, events }),
      }
    );
    const batchRes = await batchPost(batchReq, {
      params: Promise.resolve({ id: match1Id }),
    });
    expect(batchRes.status).toBe(200);
    const batchJson = await batchRes.json();
    expect(batchJson.appliedCount).toBe(3);
    expect(batchJson.matchStatus).toBe("LIVE");
    expect(batchJson.matchState.currentInnings.runs).toBe(4);

    // 6. Expiry enforcement: setting pinExpiresAt to past immediately blocks cookie
    await db.tournamentStaff.update({
      where: { id: staff.id },
      data: { pinExpiresAt: new Date(Date.now() - 60_000) },
    });
    const expiredAuth = await resolveScorerAuth({
      tournamentId,
      matchId: match1Id,
      scorerCookie: cookieVal,
    });
    expect(expiredAuth.authorized).toBe(false);

    // Restore expiry, then test explicit OWNER revocation
    await db.tournamentStaff.update({
      where: { id: staff.id },
      data: { pinExpiresAt: new Date(Date.now() + 3600_000) },
    });
    mockAuth.mockResolvedValueOnce({ user: { id: ownerUserId } });
    await scorerLinksDelete(
      new NextRequest(
        `http://localhost/api/tournaments/${tournamentId}/scorer-links/${staff.id}`,
        { method: "DELETE" }
      ),
      { params: Promise.resolve({ id: tournamentId, staffId: staff.id }) }
    );

    // Revoked volunteer cannot sync anymore (403)
    mockAuth.mockResolvedValueOnce(null);
    const revokedSyncReq = new NextRequest(
      `http://localhost/api/matches/${match1Id}/events/batch`,
      {
        method: "POST",
        headers: {
          cookie: `${SCORER_SESSION_COOKIE}=${cookieVal}`,
        },
        body: JSON.stringify({
          scorerEpoch: 1,
          events: [
            {
              clientUuid: u("pin-b2-revoked"),
              eventKind: "BALL",
              sequenceNo: 4,
              inningsNo: 1,
              runsOffBat: 1,
              runsRan: 1,
            },
          ],
        }),
      }
    );
    const revokedSyncRes = await batchPost(revokedSyncReq, {
      params: Promise.resolve({ id: match1Id }),
    });
    expect(revokedSyncRes.status).toBe(403);
  });

  it("atomically increments scorerEpoch on Take Over Scoring and rejects previous phone with 409 STALE_SCORER_EPOCH", { timeout: 15000 }, async () => {
    // Volunteer gets PIN session cookie
    mockAuth.mockResolvedValueOnce({ user: { id: ownerUserId } });
    const resCreate = await scorerLinksPost(
      new NextRequest(
        `http://localhost/api/tournaments/${tournamentId}/scorer-links`,
        {
          method: "POST",
          body: JSON.stringify({ label: "প্রথম স্কোরার" }),
        }
      ),
      { params: Promise.resolve({ id: tournamentId }) }
    );
    const { pin } = await resCreate.json();

    const resPinAuth = await scorerAuthPost(
      new NextRequest("http://localhost/api/scorer/auth", {
        method: "POST",
        body: JSON.stringify({ matchId: match1Id, pin }),
      })
    );
    const cookieEntry = resPinAuth.cookies.get(SCORER_SESSION_COOKIE);
    expect(cookieEntry?.value).toBeTruthy();
    const volunteerCookie = cookieEntry!.value;

    // Volunteer (Epoch 1) scores initial event
    mockAuth.mockResolvedValueOnce(null);
    const initRes = await batchPost(
      new NextRequest(`http://localhost/api/matches/${match1Id}/events/batch`, {
        method: "POST",
        headers: { cookie: `${SCORER_SESSION_COOKIE}=${volunteerCookie}` },
        body: JSON.stringify({
          scorerEpoch: 1,
          events: [
            {
              clientUuid: u("tk-ms"),
              eventKind: "MATCH_START",
              sequenceNo: 1,
              teamAId,
              teamBId,
              tossWonByTeamId: teamAId,
              tossDecision: "BAT",
            },
            {
              clientUuid: u("tk-is"),
              eventKind: "INNINGS_START",
              sequenceNo: 2,
              inningsNo: 1,
              battingTeamId: teamAId,
              bowlingTeamId: teamBId,
              strikerId: a1Id,
              nonStrikerId: a2Id,
              bowlerId: b1Id,
            },
          ],
        }),
      }),
      { params: Promise.resolve({ id: match1Id }) }
    );
    expect(initRes.status).toBe(200);

    // Organizer takes over scoring on a new phone -> scorerEpoch increments 1 -> 2
    mockAuth.mockResolvedValueOnce({ user: { id: ownerUserId } });
    const takeoverRes = await takeoverPost(
      new NextRequest(`http://localhost/api/matches/${match1Id}/takeover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      }),
      { params: Promise.resolve({ id: match1Id }) }
    );
    expect(takeoverRes.status).toBe(200);
    const takeoverJson = await takeoverRes.json();
    expect(takeoverJson.previousEpoch).toBe(1);
    expect(takeoverJson.scorerEpoch).toBe(2);
    expect(takeoverJson.events).toHaveLength(2);

    // Old volunteer phone still on epoch 1 tries to push a ball -> 409 STALE_SCORER_EPOCH
    mockAuth.mockResolvedValueOnce(null);
    const staleRes = await batchPost(
      new NextRequest(`http://localhost/api/matches/${match1Id}/events/batch`, {
        method: "POST",
        headers: { cookie: `${SCORER_SESSION_COOKIE}=${volunteerCookie}` },
        body: JSON.stringify({
          scorerEpoch: 1,
          events: [
            {
              clientUuid: u("tk-stale-ball"),
              eventKind: "BALL",
              sequenceNo: 3,
              inningsNo: 1,
              runsOffBat: 6,
              runsRan: 6,
            },
          ],
        }),
      }),
      { params: Promise.resolve({ id: match1Id }) }
    );
    expect(staleRes.status).toBe(409);
    const staleJson = await staleRes.json();
    expect(staleJson.code).toBe("STALE_SCORER_EPOCH");
    expect(staleJson.currentScorerEpoch).toBe(2);

    // Verify stale ball was NOT written to DB
    const staleEventRow = await db.matchEvent.findUnique({
      where: { clientUuid: u("tk-stale-ball") },
    });
    expect(staleEventRow).toBeNull();

    // New device with epoch 2 pushes a ball -> 200 OK
    mockAuth.mockResolvedValueOnce({ user: { id: ownerUserId } });
    const freshRes = await batchPost(
      new NextRequest(`http://localhost/api/matches/${match1Id}/events/batch`, {
        method: "POST",
        body: JSON.stringify({
          scorerEpoch: 2,
          events: [
            {
              clientUuid: u("tk-fresh-ball"),
              eventKind: "BALL",
              sequenceNo: 3,
              inningsNo: 1,
              runsOffBat: 6,
              runsRan: 6,
            },
          ],
        }),
      }),
      { params: Promise.resolve({ id: match1Id }) }
    );
    expect(freshRes.status).toBe(200);
    const freshJson = await freshRes.json();
    expect(freshJson.matchState.currentInnings.runs).toBe(6);
  });

  it("rate limits excessive failed PIN authentication attempts with 429", { timeout: 15000 }, async () => {
    for (let i = 0; i < 10; i++) {
      const res = await scorerAuthPost(
        new NextRequest("http://localhost/api/scorer/auth", {
          method: "POST",
          headers: { "x-forwarded-for": "203.0.113.77" },
          body: JSON.stringify({ matchId: match1Id, pin: "000000" }),
        })
      );
      expect(res.status).toBe(401);
    }

    const blockedRes = await scorerAuthPost(
      new NextRequest("http://localhost/api/scorer/auth", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.77" },
        body: JSON.stringify({ matchId: match1Id, pin: "000000" }),
      })
    );
    expect(blockedRes.status).toBe(429);
  });

  it("checks failure buckets before verifyScorerPinOrToken and does not consume failure quota on valid PINs", { timeout: 15000 }, async () => {
    // Create a valid 6-digit PIN link
    mockAuth.mockResolvedValueOnce({ user: { id: ownerUserId } });
    const createRes = await scorerLinksPost(
      new NextRequest(`http://localhost/api/tournaments/${tournamentId}/scorer-links`, {
        method: "POST",
        body: JSON.stringify({
          label: "ভেরিফাইড স্কোরার",
          customPin: "654321",
          scopedMatchId: match1Id,
        }),
      }),
      { params: Promise.resolve({ id: tournamentId }) }
    );
    expect(createRes.status).toBe(201);
    const { staff } = await createRes.json();

    // Legitimate scorer logs in 12 times from shared ground Wi-Fi IP -> never consumes failure quota
    for (let i = 0; i < 12; i++) {
      const okRes = await scorerAuthPost(
        new NextRequest("http://localhost/api/scorer/auth", {
          method: "POST",
          headers: { "x-forwarded-for": "198.51.100.10" },
          body: JSON.stringify({ matchId: match1Id, pin: "654321", staffId: staff.id }),
        })
      );
      expect(okRes.status).toBe(200);
    }

    // Attacker sends 10 bad PINs for that staffId from another IP -> trips per-staff failure bucket (10)
    for (let i = 0; i < 10; i++) {
      const failRes = await scorerAuthPost(
        new NextRequest("http://localhost/api/scorer/auth", {
          method: "POST",
          headers: { "x-forwarded-for": `198.51.100.${50 + i}` },
          body: JSON.stringify({ matchId: match1Id, pin: "999999", staffId: staff.id }),
        })
      );
      expect(failRes.status).toBe(401);
    }

    // Next PIN guess for that staffId is blocked at 429 BEFORE DB verification
    const lockedRes = await scorerAuthPost(
      new NextRequest("http://localhost/api/scorer/auth", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.99" },
        body: JSON.stringify({ matchId: match1Id, pin: "111111", staffId: staff.id }),
      })
    );
    expect(lockedRes.status).toBe(429);

    // Even if match-wide bucket is exhausted by untargeted sprays, a valid staffId + signed token bypasses it
    mockAuth.mockResolvedValueOnce({ user: { id: ownerUserId } });
    const link2Res = await scorerLinksPost(
      new NextRequest(`http://localhost/api/tournaments/${tournamentId}/scorer-links`, {
        method: "POST",
        body: JSON.stringify({ label: "ব্যাকআপ স্কোরার", scopedMatchId: match1Id }),
      }),
      { params: Promise.resolve({ id: tournamentId }) }
    );
    const { staff: staff2, linkToken: token2 } = await link2Res.json();

    for (let i = 0; i < 25; i++) {
      rateLimiter.check(`scorer-pin-match:${match1Id}`, { limit: 25, windowMs: 600_000 });
    }

    const tokenBypassRes = await scorerAuthPost(
      new NextRequest("http://localhost/api/scorer/auth", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.120" },
        body: JSON.stringify({ matchId: match1Id, staffId: staff2.id, token: token2 }),
      })
    );
    expect(tokenBypassRes.status).toBe(200);
  });

  it("rejects 4-digit custom PINs and enforces >= 6 digits", async () => {
    mockAuth.mockResolvedValueOnce({ user: { id: ownerUserId } });
    const shortPinRes = await scorerLinksPost(
      new NextRequest(`http://localhost/api/tournaments/${tournamentId}/scorer-links`, {
        method: "POST",
        body: JSON.stringify({ label: "ছোট পিন", customPin: "1234", scopedMatchId: match1Id }),
      }),
      { params: Promise.resolve({ id: tournamentId }) }
    );
    expect(shortPinRes.status).toBe(400);
    expect((await shortPinRes.json()).code).toBe("INVALID_PIN_FORMAT");
  });

  it("fails closed with 500 CONFIG_ERROR in production when SCORER_PIN_SECRET is missing (even if AUTH_SECRET is set)", () => {
    const origNodeEnv = process.env.NODE_ENV;
    const origPin = process.env.SCORER_PIN_SECRET;
    const origAuth = process.env.AUTH_SECRET;
    const origNextAuth = process.env.NEXTAUTH_SECRET;

    try {
      vi.stubEnv("NODE_ENV", "production");
      delete process.env.SCORER_PIN_SECRET;
      process.env.AUTH_SECRET = "some-auth-secret-that-must-not-be-reused";
      delete process.env.NEXTAUTH_SECRET;

      expect(() => getScorerPinSecret()).toThrowError(ScorerPinError);
      try {
        getScorerPinSecret();
      } catch (err) {
        expect((err as ScorerPinError).status).toBe(500);
        expect((err as ScorerPinError).code).toBe("CONFIG_ERROR");
      }
    } finally {
      vi.unstubAllEnvs();
      if (origNodeEnv !== undefined) vi.stubEnv("NODE_ENV", origNodeEnv);
      if (origPin !== undefined) process.env.SCORER_PIN_SECRET = origPin;
      if (origAuth !== undefined) process.env.AUTH_SECRET = origAuth;
      if (origNextAuth !== undefined) process.env.NEXTAUTH_SECRET = origNextAuth;
    }
  });
});

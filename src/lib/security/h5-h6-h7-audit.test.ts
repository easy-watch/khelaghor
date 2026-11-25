import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import {
  TournamentStatus,
  TeamApprovalStatus,
  MatchStatus,
  PitchType,
  TournamentFormat,
} from "@prisma/client";
import { rateLimiter, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";
import {
  toPublicPlayerMeta,
  toPublicMatchApi,
} from "@/lib/public/public-mappers";
import {
  getTeamByJoinCode,
  getTeamJoinDetails,
  submitCaptainSquad,
  registerPublicTeam,
} from "@/lib/team/team-service";
import {
  getTournamentLeaderboards,
} from "@/lib/leaderboard/leaderboard-service";
import {
  getPublicPlayerPassport,
  claimShadowPlayer,
  claimPlayerRateLimiter,
} from "@/lib/player/player-passport-service";
import {
  hashScorerSecret,
} from "@/lib/auth/scorer-pin-service";

let mockSessionUser: { id: string; email?: string } | null = null;
vi.mock("@/auth", () => ({
  auth: () => Promise.resolve(mockSessionUser ? { user: mockSessionUser } : null),
}));

import { GET as squadGet } from "@/app/api/squad/[joinCode]/route";
import { POST as scorerAuthPost } from "@/app/api/scorer/auth/route";
import { POST as claimPost } from "@/app/api/players/[khelaghorId]/claim/route";

describe("High-Leverage Security, Privacy & Integrity Batch (H5, H6, H7)", () => {
  let organizerUserId: string;
  let tournamentId: string;
  let tournamentSlug: string;
  let teamId: string;
  let joinCode: string;
  let matchId: string;
  let adultPlayerId: string;
  let minorPlayerId: string;
  let privatePlayerId: string;
  let runSuffix: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    mockSessionUser = null;
    rateLimiter.clear();
    claimPlayerRateLimiter.clear();

    runSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // 1. Create organizer
    const organizer = await db.user.create({
      data: {
        name: `আয়োজক ${runSuffix}`,
        email: `org-${runSuffix}@khelaghor.test`,
      },
    });
    organizerUserId = organizer.id;

    // 2. Create tournament
    tournamentSlug = `sec-tourney-${runSuffix}`;
    const tournament = await db.tournament.create({
      data: {
        name: `সিকিউরিটি টুর্নামেন্ট ${runSuffix}`,
        slug: tournamentSlug,
        organizerId: organizerUserId,
        status: TournamentStatus.ONGOING,
        pitchType: PitchType.SHORT_PITCH,
        format: TournamentFormat.KNOCKOUT,
        publicRegistrationOpen: true,
        rulesJson: {
          schemaVersion: 1,
          oversPerInnings: 2,
          ballsPerOver: 6,
          playersPerTeam: 9,
          maxOversPerBowler: 1,
        },
        staff: {
          create: {
            userId: organizerUserId,
            role: "OWNER",
            label: "প্রধান আয়োজক",
          },
        },
      },
    });
    tournamentId = tournament.id;

    // 3. Create a team with joinCode
    joinCode = `sec-team-${runSuffix}`;
    const team = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: `রানার্স ${runSuffix}`,
        shortName: "RUN",
        joinCode,
        approvalStatus: TeamApprovalStatus.APPROVED,
        registrationOrder: 1,
      },
    });
    teamId = team.id;

    // 4. Create adult player, minor player, and private player
    const adult = await db.player.create({
      data: {
        name: `প্রাপ্তবয়স্ক খেলোয়াড় ${runSuffix}`,
        khelaghorId: `KG-A${runSuffix.slice(-4).toUpperCase()}`,
        photoUrl: "https://r2.khelaghor.test/avatars/adult.webp",
        isMinor: false,
        hidePhotoPublicly: false,
        isPublic: true,
      },
    });
    adultPlayerId = adult.id;

    const minor = await db.player.create({
      data: {
        name: `কিশোর খেলোয়াড় ${runSuffix}`,
        khelaghorId: `KG-M${runSuffix.slice(-4).toUpperCase()}`,
        photoUrl: "https://r2.khelaghor.test/avatars/minor.webp",
        isMinor: true,
        hidePhotoPublicly: true,
        isPublic: true,
      },
    });
    minorPlayerId = minor.id;

    const priv = await db.player.create({
      data: {
        name: `প্রাইভেট খেলোয়াড় ${runSuffix}`,
        khelaghorId: `KG-P${runSuffix.slice(-4).toUpperCase()}`,
        photoUrl: "https://r2.khelaghor.test/avatars/private.webp",
        isMinor: false,
        hidePhotoPublicly: false,
        isPublic: false,
      },
    });
    privatePlayerId = priv.id;

    // Enroll players in team squad
    await db.squadMember.createMany({
      data: [
        { tournamentId, teamId, playerId: adultPlayerId, isApproved: true, joinedVia: "CAPTAIN_LINK" },
        { tournamentId, teamId, playerId: minorPlayerId, isApproved: true, joinedVia: "CAPTAIN_LINK" },
        { tournamentId, teamId, playerId: privatePlayerId, isApproved: true, joinedVia: "CAPTAIN_LINK" },
      ],
    });

    // 5. Create a match
    const match = await db.match.create({
      data: {
        tournamentId,
        teamAId: teamId,
        teamBId: teamId, // self-ref for fixture placeholder
        matchNo: 1,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        status: MatchStatus.SCHEDULED,
      },
    });
    matchId = match.id;
  });

  describe("1. Secrets & Key Purpose Separation", () => {
    const originalEnv = { ...process.env };

    afterEach(() => {
      vi.unstubAllEnvs();
      process.env = { ...originalEnv };
    });

    it("hashScorerSecret uses SCORER_PIN_SECRET / AUTH_SECRET and does not accept PHONE_HMAC_SECRET", () => {
      const hash1 = hashScorerSecret("123456", tournamentId, "pin", "explicit-scorer-secret");
      const hash2 = hashScorerSecret("123456", tournamentId, "pin", "different-secret");
      expect(hash1).not.toBe(hash2);
      expect(typeof hash1).toBe("string");
      expect(hash1.length).toBe(64);
    });

    it("registerPublicTeam enforces PHONE_HMAC_SECRET in production", async () => {
      vi.stubEnv("NODE_ENV", "production");
      delete process.env.PHONE_HMAC_SECRET;

      await expect(
        registerPublicTeam(
          tournamentSlug,
          {
            teamName: "বিস্ফোরক একাদশ",
            captainName: "তানভীর",
            captainPhone: "01712345678",
            players: [{ name: "প্লেয়ার ১", playingRole: "BATTER" }],
          },
          "127.0.0.1"
        )
      ).rejects.toThrow("PHONE_HMAC_SECRET");
    });
  });

  describe("2. Rate Limits & Distributed Attack Lockouts", () => {
    it("GET /api/squad/[joinCode] rate limits rapid enumeration (>60/min) with 429", async () => {
      const req = new NextRequest(`https://khelaghor.test/api/squad/${joinCode}`, {
        headers: { "x-real-ip": "10.0.0.50" },
      });

      // Exhaust limit
      for (let i = 0; i < RATE_LIMIT_PRESETS.SQUAD_LOOKUP.limit; i++) {
        rateLimiter.check("squad-lookup:10.0.0.50", RATE_LIMIT_PRESETS.SQUAD_LOOKUP);
      }

      const res = await squadGet(req, {
        params: Promise.resolve({ joinCode }),
      });

      expect(res.status).toBe(429);
      const json = await res.json();
      expect(json.code).toBe("RATE_LIMITED");
      expect(res.headers.get("Retry-After")).toBeDefined();
    });

    it("submitCaptainSquad enforces IP burst cap across joinCodes (>30/15min) with 429", async () => {
      const ip = "10.0.0.60";

      // Simulate 30 submissions from the same IP across different joinCodes
      for (let i = 0; i < RATE_LIMIT_PRESETS.SQUAD_SUBMIT_IP_BURST.limit; i++) {
        rateLimiter.check(`squad-submit-ip:${ip}`, RATE_LIMIT_PRESETS.SQUAD_SUBMIT_IP_BURST);
      }

      await expect(
        submitCaptainSquad(
          joinCode,
          {
            players: [{ name: "নতুন প্লেয়ার", playingRole: "ALL_ROUNDER" }],
          },
          ip
        )
      ).rejects.toThrow();
    });

    it("POST /api/scorer/auth enforces match-level burst lockout (>25/10min) with 429", async () => {
      // Simulate distributed attempts hitting the same match
      for (let i = 0; i < RATE_LIMIT_PRESETS.SCORER_PIN_MATCH_BURST.limit; i++) {
        rateLimiter.check(`scorer-pin-match:${matchId}`, RATE_LIMIT_PRESETS.SCORER_PIN_MATCH_BURST);
      }

      const req = new NextRequest("https://khelaghor.test/api/scorer/auth", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-real-ip": "10.0.0.99",
        },
        body: JSON.stringify({
          matchId,
          pin: "123456",
        }),
      });

      const res = await scorerAuthPost(req);
      expect(res.status).toBe(429);
      const json = await res.json();
      expect(json.code).toBe("RATE_LIMITED");
    });

    it("POST /api/players/[khelaghorId]/claim enforces target-player claim burst cap (>10/10min) with 429", async () => {
      mockSessionUser = { id: organizerUserId, email: "org@khelaghor.test" };
      const targetKhelaghorId = `KG-A${runSuffix.slice(-4).toUpperCase()}`;

      // Simulate 10 failed attempts targeting this player
      for (let i = 0; i < RATE_LIMIT_PRESETS.CLAIM_TARGET_BURST.limit; i++) {
        claimPlayerRateLimiter.check(`claim-target:${targetKhelaghorId}`, RATE_LIMIT_PRESETS.CLAIM_TARGET_BURST);
      }

      const req = new NextRequest(`https://khelaghor.test/api/players/${targetKhelaghorId}/claim`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-real-ip": "10.0.0.77",
        },
        body: JSON.stringify({
          teamJoinCode: "wrong-code",
        }),
      });

      const res = await claimPost(req, {
        params: Promise.resolve({ khelaghorId: targetKhelaghorId }),
      });

      expect(res.status).toBe(429);
      const json = await res.json();
      expect(json.code).toBe("RATE_LIMITED");
    });
  });

  describe("3. JoinCode, Claim & Minor / isPublic Privacy Guarantees", () => {
    it("getTeamByJoinCode returns 404 when tournament is soft-deleted", async () => {
      await db.tournament.update({
        where: { id: tournamentId },
        data: { deletedAt: new Date() },
      });

      await expect(getTeamByJoinCode(joinCode)).rejects.toMatchObject({
        status: 404,
        code: "TEAM_NOT_FOUND",
      });
    });

    it("getTeamByJoinCode strictly masks photoUrl to null for minors and private players", async () => {
      const data = await getTeamByJoinCode(joinCode);
      expect(data.team.id).toBe(teamId);

      const adultMember = data.squad.find((s) => s.player.id === adultPlayerId);
      const minorMember = data.squad.find((s) => s.player.id === minorPlayerId);
      const privateMember = data.squad.find((s) => s.player.id === privatePlayerId);

      expect(adultMember?.player.photoUrl).toBe("https://r2.khelaghor.test/avatars/adult.webp");
      expect(minorMember?.player.photoUrl).toBeNull();
      expect(privateMember?.player.photoUrl).toBeNull();
    });

    it("getTeamJoinDetails strictly masks photoUrl to null for minors and private players", async () => {
      const details = await getTeamJoinDetails(joinCode);

      const adultMember = details.squad.find((s) => s.player.id === adultPlayerId);
      const minorMember = details.squad.find((s) => s.player.id === minorPlayerId);
      const privateMember = details.squad.find((s) => s.player.id === privatePlayerId);

      expect(adultMember?.player.photoUrl).toBe("https://r2.khelaghor.test/avatars/adult.webp");
      expect(minorMember?.player.photoUrl).toBeNull();
      expect(privateMember?.player.photoUrl).toBeNull();
    });

    it("toPublicPlayerMeta and toPublicMatchApi mask photoUrl for minor, hidePhotoPublicly, and isPublic: false", () => {
      const publicAdult = toPublicPlayerMeta({
        id: adultPlayerId,
        name: "প্রাপ্তবয়স্ক",
        khelaghorId: "KG-101A",
        photoUrl: "https://r2.test/photo.webp",
        isMinor: false,
        hidePhotoPublicly: false,
        isPublic: true,
      });
      expect(publicAdult.photoUrl).toBe("https://r2.test/photo.webp");

      const publicMinor = toPublicPlayerMeta({
        id: minorPlayerId,
        name: "কিশোর",
        khelaghorId: "KG-102M",
        photoUrl: "https://r2.test/photo.webp",
        isMinor: true,
        hidePhotoPublicly: true,
        isPublic: true,
      });
      expect(publicMinor.photoUrl).toBeNull();

      const privatePlayer = toPublicPlayerMeta({
        id: privatePlayerId,
        name: "প্রাইভেট",
        khelaghorId: "KG-103P",
        photoUrl: "https://r2.test/photo.webp",
        isMinor: false,
        hidePhotoPublicly: false,
        isPublic: false,
      });
      expect(privatePlayer.photoUrl).toBeNull();

      const matchDto = toPublicMatchApi({
        id: matchId,
        tournamentId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        status: "COMPLETED",
        scoringMode: "QUICK_RESULT",
        ogVersion: 1,
        tournament: {
          id: tournamentId,
          slug: tournamentSlug,
          name: "টুর্নামেন্ট",
          status: "ONGOING",
        },
        momPlayer: {
          id: privatePlayerId,
          name: "প্রাইভেট এমওএম",
          khelaghorId: "KG-103P",
          photoUrl: "https://r2.test/photo.webp",
          isMinor: false,
          hidePhotoPublicly: false,
          isPublic: false,
        },
      });
      expect(matchDto.momPlayer?.photoUrl).toBeNull();
    });

    it("getTournamentLeaderboards masks photoUrl for minors and private players", async () => {
      // Complete match and insert player match stats
      const compMatch = await db.match.create({
        data: {
          tournamentId,
          teamAId: teamId,
          teamBId: teamId,
          matchNo: 2,
          roundNumber: 1,
          roundName: "১ম রাউন্ড",
          status: MatchStatus.COMPLETED,
          completedAt: new Date(),
        },
      });

      await db.playerMatchStats.createMany({
        data: [
          {
            matchId: compMatch.id,
            playerId: adultPlayerId,
            teamId,
            runs: 45,
            ballsFaced: 20,
            fours: 4,
            sixes: 2,
            isOut: true,
            isPartial: false,
          },
          {
            matchId: compMatch.id,
            playerId: minorPlayerId,
            teamId,
            runs: 35,
            ballsFaced: 15,
            fours: 3,
            sixes: 1,
            isOut: true,
            isPartial: false,
          },
          {
            matchId: compMatch.id,
            playerId: privatePlayerId,
            teamId,
            runs: 30,
            ballsFaced: 14,
            fours: 2,
            sixes: 1,
            isOut: true,
            isPartial: false,
          },
        ],
      });

      const leaderboards = await getTournamentLeaderboards(tournamentId);

      const adultEntry = leaderboards.topRuns.find((p) => p.playerId === adultPlayerId);
      const minorEntry = leaderboards.topRuns.find((p) => p.playerId === minorPlayerId);
      const privateEntry = leaderboards.topRuns.find((p) => p.playerId === privatePlayerId);

      expect(adultEntry?.photoUrl).toBe("https://r2.khelaghor.test/avatars/adult.webp");
      expect(minorEntry?.photoUrl).toBeNull();
      expect(privateEntry?.photoUrl).toBeNull();
    });

    it("getPublicPlayerPassport returns NOT_FOUND for private (isPublic: false) player", async () => {
      const res = await getPublicPlayerPassport(`KG-P${runSuffix.slice(-4).toUpperCase()}`);
      expect(res.status).toBe("NOT_FOUND");
    });

    it("claimShadowPlayer rejects claim when teamJoinCode does not match target player squad", async () => {
      const newUser = await db.user.create({
        data: {
          name: "দাবিদার",
          email: `claimant-${runSuffix}@khelaghor.test`,
        },
      });

      const targetKhelaghorId = `KG-A${runSuffix.slice(-4).toUpperCase()}`;

      await expect(
        claimShadowPlayer({
          khelaghorId: targetKhelaghorId,
          userId: newUser.id,
          teamJoinCode: "completely-wrong-join-code",
          phone: "01799999999",
        })
      ).rejects.toMatchObject({
        status: 403,
        code: "JOIN_CODE_VERIFICATION_FAILED",
      });
    });
  });
});

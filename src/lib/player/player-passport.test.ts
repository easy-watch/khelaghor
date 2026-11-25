import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { generateKhelaghorId } from "@/lib/security/khelaghor-id";
import { hashPhoneHmac } from "@/lib/security/phone-hmac";
import {
  MatchStatus,
  PlayingRole,
  StaffRole,
  TournamentFormat,
  TournamentStatus,
} from "@prisma/client";
import {
  getPublicPlayerPassport,
  claimShadowPlayer,
  generateOrganizerClaimCode,
  hashClaimCode,
  PlayerPassportError,
  claimPlayerRateLimiter,
  passportLookupRateLimiter,
} from "@/lib/player/player-passport-service";

const mockAuth = vi.fn();
vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

import { POST as claimPost } from "@/app/api/players/[khelaghorId]/claim/route";
import { POST as claimCodePost } from "@/app/api/tournaments/[id]/players/[playerId]/claim-code/route";

describe("Task 5.4: Public Player Passport (/p/[khelaghorId]) & Shadow Claiming", () => {
  let organizerId: string;
  let tournamentId: string;
  let draftTournamentId: string;
  let teamAId: string;
  let teamBId: string;
  let teamJoinCode: string;
  let runId: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue(null);
    claimPlayerRateLimiter.clear();
    passportLookupRateLimiter.clear();

    if (!process.env.PHONE_HMAC_SECRET) {
      process.env.PHONE_HMAC_SECRET = "test-hmac-secret-for-vitest-only";
    }

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    runId = suffix;
    teamJoinCode = `join-${suffix}`;

    const organizer = await db.user.create({
      data: {
        name: "আয়োজক করিম",
        email: `org-p-${suffix}@khelaghor.test`,
      },
    });
    organizerId = organizer.id;

    const tournament = await db.tournament.create({
      data: {
        name: `পাসপোর্ট কাপ ${suffix}`,
        slug: `passport-cup-${suffix}`,
        status: TournamentStatus.ONGOING,
        format: TournamentFormat.KNOCKOUT,
        organizerId,
        rulesJson: { playersPerTeam: 9, oversPerInnings: 8, ballsPerOver: 6 },
      },
    });
    tournamentId = tournament.id;

    const draftTournament = await db.tournament.create({
      data: {
        name: `ড্রাফট কাপ ${suffix}`,
        slug: `draft-cup-${suffix}`,
        status: TournamentStatus.DRAFT,
        format: TournamentFormat.KNOCKOUT,
        organizerId,
        rulesJson: { playersPerTeam: 9, oversPerInnings: 8, ballsPerOver: 6 },
      },
    });
    draftTournamentId = draftTournament.id;

    const teamA = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: `টাইগার একাদশ ${suffix}`,
        shortName: "TGR",
        joinCode: teamJoinCode,
        captainPhoneHmac: hashPhoneHmac("01711111111"),
      },
    });
    teamAId = teamA.id;

    const teamB = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: `ঈগল একাদশ ${suffix}`,
        shortName: "EGL",
        joinCode: `egl-${suffix}`,
      },
    });
    teamBId = teamB.id;
  }, 15000);

  it("returns sanitized public passport with MatchLineup matchesPlayed and excludes soft-deleted & DRAFT matches", async () => {
    const khelaghorId = generateKhelaghorId(
      Math.floor(100000 + Math.random() * 800000)
    );
    const phoneHmac = hashPhoneHmac("01712345678");

    const player = await db.player.create({
      data: {
        khelaghorId,
        name: "তানভীর আহমেদ",
        playingRole: PlayingRole.ALL_ROUNDER,
        battingStyle: "RIGHT_HAND",
        bowlingStyle: "FAST",
        area: "মিরপুর-১০",
        district: "ঢাকা",
        photoUrl: "https://cdn.example.com/tanvir.webp",
        phoneHmac,
        isMinor: false,
        hidePhotoPublicly: false,
        isPublic: true,
      },
    });

    await db.squadMember.create({
      data: {
        tournamentId,
        teamId: teamAId,
        playerId: player.id,
        jerseyNo: 7,
        isCaptain: true,
        joinedVia: "INVITE_LINK",
      },
    });

    // Match 1: Completed public match (with lineup + stats + MoM)
    const match1 = await db.match.create({
      data: {
        tournamentId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        teamAId,
        teamBId,
        status: MatchStatus.COMPLETED,
        momPlayerId: player.id,
        completedAt: new Date(),
      },
    });

    await db.matchLineup.create({
      data: {
        matchId: match1.id,
        teamId: teamAId,
        playerId: player.id,
      },
    });

    await db.playerMatchStats.create({
      data: {
        matchId: match1.id,
        playerId: player.id,
        teamId: teamAId,
        runs: 48,
        ballsFaced: 24,
        fours: 4,
        sixes: 3,
        isOut: false,
        wickets: 2,
        runsConceded: 14,
        ballsBowled: 12,
      },
    });

    // Match 2: Public match with lineup ONLY (no stats row) -> matchesPlayed should be 2!
    const match2 = await db.match.create({
      data: {
        tournamentId,
        matchNo: 2,
        roundNumber: 2,
        roundName: "২য় রাউন্ড",
        teamAId,
        teamBId,
        status: MatchStatus.COMPLETED,
        completedAt: new Date(),
      },
    });

    await db.matchLineup.create({
      data: {
        matchId: match2.id,
        teamId: teamAId,
        playerId: player.id,
      },
    });

    // Match 3: Soft-deleted match -> MUST be excluded
    const deletedMatch = await db.match.create({
      data: {
        tournamentId,
        matchNo: 3,
        roundNumber: 2,
        roundName: "২য় রাউন্ড",
        teamAId,
        teamBId,
        status: MatchStatus.COMPLETED,
        momPlayerId: player.id,
        deletedAt: new Date(),
      },
    });

    await db.matchLineup.create({
      data: {
        matchId: deletedMatch.id,
        teamId: teamAId,
        playerId: player.id,
      },
    });

    await db.playerMatchStats.create({
      data: {
        matchId: deletedMatch.id,
        playerId: player.id,
        teamId: teamAId,
        runs: 100,
        ballsFaced: 30,
        wickets: 5,
        runsConceded: 5,
        ballsBowled: 12,
      },
    });

    // Match 4: DRAFT tournament match -> MUST be excluded
    const draftTeam = await db.tournamentTeam.create({
      data: {
        tournamentId: draftTournamentId,
        name: "ড্রাফট টিম",
        shortName: "DRF",
        joinCode: `drf-${runId}`,
      },
    });
    const draftMatch = await db.match.create({
      data: {
        tournamentId: draftTournamentId,
        matchNo: 1,
        roundNumber: 1,
        roundName: "১ম রাউন্ড",
        teamAId: draftTeam.id,
        status: MatchStatus.COMPLETED,
      },
    });
    await db.matchLineup.create({
      data: {
        matchId: draftMatch.id,
        teamId: draftTeam.id,
        playerId: player.id,
      },
    });

    const res = await getPublicPlayerPassport(khelaghorId);
    expect(res.status).toBe("FOUND");
    if (res.status !== "FOUND") return;

    expect(res.passport.khelaghorId).toBe(khelaghorId);
    expect(res.passport.photoUrl).toBe("https://cdn.example.com/tanvir.webp");
    expect(res.passport.careerStats.matchesPlayed).toBe(2);
    expect(res.passport.careerStats.runs).toBe(48);
    expect(res.passport.careerStats.highScore).toBe(48);
    expect(res.passport.careerStats.highScoreNotOut).toBe(true);
    expect(res.passport.careerStats.wickets).toBe(2);
    expect(res.passport.careerStats.bestBowlingWickets).toBe(2);
    expect(res.passport.careerStats.bestBowlingRuns).toBe(14);
    expect(res.passport.careerStats.momCount).toBe(1);
    expect(res.passport.recentMatches).toHaveLength(1);
    expect(res.passport.teams).toHaveLength(1);

    // Privacy check: no raw secrets/PII serialized
    const serialized = JSON.stringify(res.passport);
    expect(serialized).not.toContain(phoneHmac);
    expect(serialized).not.toContain(teamJoinCode);
    expect(serialized).not.toContain("captainPhoneHmac");
    expect(serialized).not.toContain("ড্রাফট কাপ");
  });

  it("strictly redacts photoUrl when isMinor is true or hidePhotoPublicly is true", async () => {
    const minorId = generateKhelaghorId(
      Math.floor(100000 + Math.random() * 800000)
    );
    await db.player.create({
      data: {
        khelaghorId: minorId,
        name: "কিশোর সাকিব",
        photoUrl: "https://cdn.example.com/minor-secret.webp",
        isMinor: true,
        hidePhotoPublicly: false,
        isPublic: true,
      },
    });

    const hiddenId = generateKhelaghorId(
      Math.floor(100000 + Math.random() * 800000)
    );
    await db.player.create({
      data: {
        khelaghorId: hiddenId,
        name: "প্রাইভেট রিয়াদ",
        photoUrl: "https://cdn.example.com/hidden-secret.webp",
        isMinor: false,
        hidePhotoPublicly: true,
        isPublic: true,
      },
    });

    const minorRes = await getPublicPlayerPassport(minorId);
    expect(minorRes.status).toBe("FOUND");
    if (minorRes.status === "FOUND") {
      expect(minorRes.passport.photoUrl).toBeNull();
      expect(JSON.stringify(minorRes.passport)).not.toContain("minor-secret.webp");
    }

    const hiddenRes = await getPublicPlayerPassport(hiddenId);
    expect(hiddenRes.status).toBe("FOUND");
    if (hiddenRes.status === "FOUND") {
      expect(hiddenRes.passport.photoUrl).toBeNull();
      expect(JSON.stringify(hiddenRes.passport)).not.toContain("hidden-secret.webp");
    }
  });

  it("returns NOT_FOUND for private (isPublic: false) or deleted unmerged players", async () => {
    const privateId = generateKhelaghorId(
      Math.floor(100000 + Math.random() * 800000)
    );
    await db.player.create({
      data: {
        khelaghorId: privateId,
        name: "গোপন খেলোয়াড়",
        isPublic: false,
      },
    });

    const deletedId = generateKhelaghorId(
      Math.floor(100000 + Math.random() * 800000)
    );
    await db.player.create({
      data: {
        khelaghorId: deletedId,
        name: "মুছে ফেলা খেলোয়াড়",
        isPublic: true,
        deletedAt: new Date(),
      },
    });

    expect((await getPublicPlayerPassport(privateId)).status).toBe("NOT_FOUND");
    expect((await getPublicPlayerPassport(deletedId)).status).toBe("NOT_FOUND");
  });

  it("resolves merged secondary player to canonical primary khelaghorId", async () => {
    const primaryId = generateKhelaghorId(
      Math.floor(100000 + Math.random() * 800000)
    );
    const secondaryId = generateKhelaghorId(
      Math.floor(100000 + Math.random() * 800000)
    );

    const primary = await db.player.create({
      data: {
        khelaghorId: primaryId,
        name: "মূল খেলোয়াড়",
        isPublic: true,
      },
    });

    await db.player.create({
      data: {
        khelaghorId: secondaryId,
        name: "ডুপ্লিকেট খেলোয়াড়",
        isPublic: true,
        mergedIntoPlayerId: primary.id,
        deletedAt: new Date(),
      },
    });

    const res = await getPublicPlayerPassport(secondaryId);
    expect(res).toEqual({
      status: "MERGED",
      canonicalKhelaghorId: primaryId,
    });
  });

  it("claims shadow profile with phone verification and blocks unauthorized / conflicting claims", async () => {
    const shadowId = generateKhelaghorId(
      Math.floor(100000 + Math.random() * 800000)
    );
    await db.player.create({
      data: {
        khelaghorId: shadowId,
        name: "শ্যাডো মুশফিক",
        phoneHmac: hashPhoneHmac("01812345678"),
        isClaimed: false,
        userId: null,
      },
    });

    const claimer = await db.user.create({
      data: {
        name: "মুশফিকুর রহিম",
        email: `mushfiq-${runId}@khelaghor.test`,
      },
    });

    const otherUser = await db.user.create({
      data: {
        name: "অন্য ব্যবহারকারী",
        email: `other-${runId}@khelaghor.test`,
      },
    });

    // 1. Unauthenticated -> 401
    const unauthReq = new NextRequest(
      `http://localhost/api/players/${shadowId}/claim`,
      { method: "POST", body: JSON.stringify({ phone: "01812345678" }) }
    );
    const unauthRes = await claimPost(unauthReq, {
      params: Promise.resolve({ khelaghorId: shadowId }),
    });
    expect(unauthRes.status).toBe(401);

    // 2. Wrong phone -> 403 PHONE_VERIFICATION_FAILED
    mockAuth.mockResolvedValue({ user: { id: claimer.id } });
    const wrongPhoneReq = new NextRequest(
      `http://localhost/api/players/${shadowId}/claim`,
      { method: "POST", body: JSON.stringify({ phone: "01999999999" }) }
    );
    const wrongPhoneRes = await claimPost(wrongPhoneReq, {
      params: Promise.resolve({ khelaghorId: shadowId }),
    });
    expect(wrongPhoneRes.status).toBe(403);
    expect((await wrongPhoneRes.json()).code).toBe("PHONE_VERIFICATION_FAILED");

    // 3. Valid phone -> 200 & atomically claimed
    const okReq = new NextRequest(
      `http://localhost/api/players/${shadowId}/claim`,
      { method: "POST", body: JSON.stringify({ phone: "01812345678" }) }
    );
    const okRes = await claimPost(okReq, {
      params: Promise.resolve({ khelaghorId: shadowId }),
    });
    expect(okRes.status).toBe(200);
    const okData = await okRes.json();
    expect(okData.success).toBe(true);
    expect(okData.player.isClaimed).toBe(true);

    const updatedPlayer = await db.player.findUnique({
      where: { khelaghorId: shadowId },
    });
    expect(updatedPlayer?.userId).toBe(claimer.id);
    expect(updatedPlayer?.isClaimed).toBe(true);

    // 4. Second claim attempt by another user -> 409 ALREADY_CLAIMED
    mockAuth.mockResolvedValue({ user: { id: otherUser.id } });
    const conflictReq = new NextRequest(
      `http://localhost/api/players/${shadowId}/claim`,
      { method: "POST", body: JSON.stringify({ phone: "01812345678" }) }
    );
    const conflictRes = await claimPost(conflictReq, {
      params: Promise.resolve({ khelaghorId: shadowId }),
    });
    expect(conflictRes.status).toBe(409);
    expect((await conflictRes.json()).code).toBe("ALREADY_CLAIMED");

    // 5. User who already owns a player cannot claim another shadow profile -> 400 USER_ALREADY_HAS_PLAYER
    const secondShadowId = generateKhelaghorId(
      Math.floor(100000 + Math.random() * 800000)
    );
    await db.player.create({
      data: {
        khelaghorId: secondShadowId,
        name: "দ্বিতীয় শ্যাডো",
        phoneHmac: hashPhoneHmac("01755555555"),
        isClaimed: false,
        userId: null,
      },
    });

    await expect(
      claimShadowPlayer({
        khelaghorId: secondShadowId,
        userId: claimer.id,
        phone: "01755555555",
      })
    ).rejects.toMatchObject({
      status: 400,
      code: "USER_ALREADY_HAS_PLAYER",
    });
  });

  it("claims phone-less shadow profile with matching teamJoinCode and verified phone", async () => {
    const shadowId = generateKhelaghorId(
      Math.floor(100000 + Math.random() * 800000)
    );
    const player = await db.player.create({
      data: {
        khelaghorId: shadowId,
        name: "ক্যাপ্টেন এন্ট্রি খেলোয়াড়",
        phoneHmac: null,
        isClaimed: false,
        userId: null,
      },
    });

    await db.squadMember.create({
      data: {
        tournamentId,
        teamId: teamAId,
        playerId: player.id,
        joinedVia: "CAPTAIN_LINK",
      },
    });

    const user = await db.user.create({
      data: {
        name: "সঠিক খেলোয়াড়",
        email: `valid-join-${runId}@khelaghor.test`,
      },
    });

    // Missing joinCode or phone -> 403 VERIFICATION_REQUIRED
    await expect(
      claimShadowPlayer({
        khelaghorId: shadowId,
        userId: user.id,
      })
    ).rejects.toMatchObject({
      status: 403,
      code: "VERIFICATION_REQUIRED",
    });

    // TeamJoinCode alone without phone -> 403 VERIFICATION_REQUIRED
    await expect(
      claimShadowPlayer({
        khelaghorId: shadowId,
        userId: user.id,
        teamJoinCode,
      })
    ).rejects.toMatchObject({
      status: 403,
      code: "VERIFICATION_REQUIRED",
    });

    // Wrong joinCode with phone -> 403 JOIN_CODE_VERIFICATION_FAILED
    await expect(
      claimShadowPlayer({
        khelaghorId: shadowId,
        userId: user.id,
        teamJoinCode: "wrong-code-123",
        phone: "01711111111",
      })
    ).rejects.toMatchObject({
      status: 403,
      code: "JOIN_CODE_VERIFICATION_FAILED",
    });

    // Valid teamJoinCode + verified phone -> succeeds
    const result = await claimShadowPlayer({
      khelaghorId: shadowId,
      userId: user.id,
      teamJoinCode,
      phone: "01711111111",
    });
    expect(result.success).toBe(true);
    expect(result.player.isClaimed).toBe(true);
  });

  it("blocks self-claiming isMinor: true profiles via shared teamJoinCode", async () => {
    const minorShadowId = generateKhelaghorId(
      Math.floor(100000 + Math.random() * 800000)
    );
    const minorPlayer = await db.player.create({
      data: {
        khelaghorId: minorShadowId,
        name: "কিশোর খেলোয়াড়",
        phoneHmac: null,
        isMinor: true,
        isClaimed: false,
        userId: null,
      },
    });

    await db.squadMember.create({
      data: {
        tournamentId,
        teamId: teamAId,
        playerId: minorPlayer.id,
        joinedVia: "CAPTAIN_LINK",
      },
    });

    const user = await db.user.create({
      data: {
        name: "কিশোর দাবিদার",
        email: `minor-claim-${runId}@khelaghor.test`,
      },
    });

    await expect(
      claimShadowPlayer({
        khelaghorId: minorShadowId,
        userId: user.id,
        teamJoinCode,
        phone: "01722222222",
      })
    ).rejects.toMatchObject({
      status: 403,
      code: "MINOR_SELF_CLAIM_BLOCKED",
    });
  });

  it("claims shadow profile using organizer-issued claimCode", async () => {
    const shadowId = generateKhelaghorId(
      Math.floor(100000 + Math.random() * 800000)
    );
    const player = await db.player.create({
      data: {
        khelaghorId: shadowId,
        name: "কোড দিয়ে ক্লেইম খেলোয়াড়",
        phoneHmac: null,
        isClaimed: false,
        userId: null,
      },
    });

    await db.squadMember.create({
      data: {
        tournamentId,
        teamId: teamAId,
        playerId: player.id,
        joinedVia: "ORGANIZER_MANUAL",
      },
    });

    // Organizer issues claim code
    const { claimCode } = await generateOrganizerClaimCode({
      playerId: player.id,
      organizerUserId: organizerId,
    });
    expect(claimCode).toMatch(/^CLAIM-[A-F0-9]{6}$/);

    const user = await db.user.create({
      data: {
        name: "কোড ব্যবহারকারী খেলোয়াড়",
        email: `code-claim-${runId}@khelaghor.test`,
      },
    });

    // Invalid code -> 403 INVALID_CLAIM_CODE
    await expect(
      claimShadowPlayer({
        khelaghorId: shadowId,
        userId: user.id,
        claimCode: "CLAIM-WRONG1",
      })
    ).rejects.toMatchObject({
      status: 403,
      code: "INVALID_CLAIM_CODE",
    });

    // Valid claimCode -> succeeds
    const result = await claimShadowPlayer({
      khelaghorId: shadowId,
      userId: user.id,
      claimCode,
    });
    expect(result.success).toBe(true);
    expect(result.player.isClaimed).toBe(true);

    // Re-claim attempt -> 409 ALREADY_CLAIMED
    await expect(
      claimShadowPlayer({
        khelaghorId: shadowId,
        userId: user.id,
        claimCode,
      })
    ).rejects.toMatchObject({
      status: 409,
      code: "ALREADY_CLAIMED",
    });
  });

  it("POST /api/tournaments/[id]/players/[playerId]/claim-code enforces staff auth, blocks minors, and issues claim code", async () => {
    // Ensure organizer has TournamentStaff OWNER row
    await db.tournamentStaff.create({
      data: {
        tournamentId,
        userId: organizerId,
        label: "আয়োজক",
        role: StaffRole.OWNER,
        isActive: true,
      },
    });

    const adultShadow = await db.player.create({
      data: {
        khelaghorId: generateKhelaghorId(Math.floor(100000 + Math.random() * 800000)),
        name: "প্রাপ্তবয়স্ক শ্যাডো",
        isMinor: false,
        isClaimed: false,
      },
    });
    await db.squadMember.create({
      data: { tournamentId, teamId: teamAId, playerId: adultShadow.id },
    });

    const minorShadow = await db.player.create({
      data: {
        khelaghorId: generateKhelaghorId(Math.floor(100000 + Math.random() * 800000)),
        name: "কিশোর শ্যাডো",
        isMinor: true,
        isClaimed: false,
      },
    });
    await db.squadMember.create({
      data: { tournamentId, teamId: teamAId, playerId: minorShadow.id },
    });

    // 1. Unauthenticated -> 401
    mockAuth.mockResolvedValueOnce(null);
    const unauthRes = await claimCodePost(
      new NextRequest(`http://localhost/api/tournaments/${tournamentId}/players/${adultShadow.id}/claim-code`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: tournamentId, playerId: adultShadow.id }) }
    );
    expect(unauthRes.status).toBe(401);

    // 2. Non-staff outsider -> 403
    const outsider = await db.user.create({
      data: { name: "বহিরাগত", email: `outsider-cc-${runId}@khelaghor.test` },
    });
    mockAuth.mockResolvedValueOnce({ user: { id: outsider.id } });
    const outsiderRes = await claimCodePost(
      new NextRequest(`http://localhost/api/tournaments/${tournamentId}/players/${adultShadow.id}/claim-code`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: tournamentId, playerId: adultShadow.id }) }
    );
    expect(outsiderRes.status).toBe(403);

    // 3. Minor player -> 403 MINOR_SELF_CLAIM_BLOCKED
    mockAuth.mockResolvedValueOnce({ user: { id: organizerId } });
    const minorRes = await claimCodePost(
      new NextRequest(`http://localhost/api/tournaments/${tournamentId}/players/${minorShadow.id}/claim-code`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: tournamentId, playerId: minorShadow.id }) }
    );
    expect(minorRes.status).toBe(403);
    expect((await minorRes.json()).code).toBe("MINOR_SELF_CLAIM_BLOCKED");

    // 4. Valid staff for unclaimed adult -> 200 with claimCode
    mockAuth.mockResolvedValueOnce({ user: { id: organizerId } });
    const okRes = await claimCodePost(
      new NextRequest(`http://localhost/api/tournaments/${tournamentId}/players/${adultShadow.id}/claim-code`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: tournamentId, playerId: adultShadow.id }) }
    );
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.success).toBe(true);
    expect(okJson.claimCode).toMatch(/^CLAIM-[A-F0-9]{6}$/);
  });

  it("hashClaimCode fails closed with 500 CONFIG_ERROR in production when secrets are missing", () => {
    const origNodeEnv = process.env.NODE_ENV;
    const origClaim = process.env.CLAIM_CODE_SECRET;
    const origPhone = process.env.PHONE_HMAC_SECRET;

    try {
      vi.stubEnv("NODE_ENV", "production");
      delete process.env.CLAIM_CODE_SECRET;
      delete process.env.PHONE_HMAC_SECRET;

      expect(() => hashClaimCode("CLAIM-123456")).toThrowError(PlayerPassportError);
      try {
        hashClaimCode("CLAIM-123456");
      } catch (err) {
        expect((err as PlayerPassportError).status).toBe(500);
        expect((err as PlayerPassportError).code).toBe("CONFIG_ERROR");
      }
    } finally {
      vi.unstubAllEnvs();
      if (origNodeEnv !== undefined) vi.stubEnv("NODE_ENV", origNodeEnv);
      if (origClaim !== undefined) process.env.CLAIM_CODE_SECRET = origClaim;
      if (origPhone !== undefined) process.env.PHONE_HMAC_SECRET = origPhone;
    }
  });
});

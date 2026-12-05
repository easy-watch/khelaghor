import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import {
  getMatchCardKey,
  getTournamentBannerKey,
  getPlayerAvatarKey,
  getPublicR2Url,
  getFallbackOgImageUrl,
  createPresignedUploadUrl,
  uploadBufferToR2,
  deleteObjectFromR2,
  getR2Client,
  getR2PublicBaseUrl,
  extractR2KeyFromUrl,
  deleteR2AssetByUrl,
  verifyUploadedObjectMetadata,
} from "./r2";
import {
  handleMatchOgPresign,
  handleSaveMatchOgImage,
  handleSaveTournamentOgImage,
} from "./og-presign";
import { generateETag, checkETagMatches, createCachedResponse } from "../http/etag";
import { db } from "../db";
import { StaffRole } from "@prisma/client";
import { GET as getPublicTournament } from "@/app/api/public/tournaments/[slug]/route";
import { NextRequest } from "next/server";

describe("Task 1.4: Staff-Only R2 Storage & CDN Cache Helper", () => {
  let seededTournamentId: string;
  let seededMatchId: string;
  let ownerUserId: string;
  let scorerUserId: string;
  let nonStaffUserId: string;

  beforeAll(async () => {
    // 1. Locate seeded tournament from Task 1.2
    const tournament = await db.tournament.findUnique({
      where: { slug: "bijoy-dibosh-night-cup-2026" },
      include: {
        staff: true,
        matches: { take: 1 },
      },
    });

    if (!tournament || tournament.matches.length === 0) {
      throw new Error("Seeded tournament or matches not found. Ensure db is seeded.");
    }

    seededTournamentId = tournament.id;
    seededMatchId = tournament.matches[0].id;

    // The owner user from seed
    const ownerStaff = tournament.staff.find((s) => s.role === StaffRole.OWNER);
    if (!ownerStaff?.userId) {
      throw new Error("Seeded owner staff user not found.");
    }
    ownerUserId = ownerStaff.userId;

    // Create a scorer staff member for testing
    const scorerUser = await db.user.upsert({
      where: { email: "scorer-test@khelaghor.test" },
      update: { name: "টেস্ট স্কোরার" },
      create: {
        email: "scorer-test@khelaghor.test",
        name: "টেস্ট স্কোরার",
      },
    });
    scorerUserId = scorerUser.id;

    await db.tournamentStaff.upsert({
      where: {
        tournamentId_userId: {
          tournamentId: seededTournamentId,
          userId: scorerUserId,
        },
      },
      update: { role: StaffRole.SCORER, isActive: true },
      create: {
        tournamentId: seededTournamentId,
        userId: scorerUserId,
        label: "ফিল্ড স্কোরার",
        role: StaffRole.SCORER,
        isActive: true,
      },
    });

    // Create a non-staff user
    const outsider = await db.user.upsert({
      where: { email: "outsider@khelaghor.test" },
      update: { name: "সাধারণ দর্শক" },
      create: {
        email: "outsider@khelaghor.test",
        name: "সাধারণ দর্শক",
      },
    });
    nonStaffUserId = outsider.id;
  });

  describe("1. Key Formatting & Fallback Asset", () => {
    it("generates versioned match card key strictly formatted as og/t/{tid}/m/{mid}-v{v}.webp", () => {
      const key = getMatchCardKey("tourney-123", "match-456", 1);
      expect(key).toBe("og/t/tourney-123/m/match-456-v1.webp");

      const keyV2 = getMatchCardKey("tourney-123", "match-456", 2);
      expect(keyV2).toBe("og/t/tourney-123/m/match-456-v2.webp");
    });

    it("generates tournament banner and player avatar keys", () => {
      expect(getTournamentBannerKey("tourney-1", 1)).toBe("og/t/tourney-1/banner-v1.webp");
      expect(getPlayerAvatarKey("player-1", 1)).toBe("players/player-1/avatar-v1.webp");
    });

    it("resolves key to public CDN R2 URL correctly", () => {
      const publicUrl = getPublicR2Url("og/t/tourney-1/m/match-1-v1.webp");
      expect(publicUrl).toContain("https://");
      expect(publicUrl).toContain("og/t/tourney-1/m/match-1-v1.webp");
      expect(publicUrl).not.toContain("//og");
    });

    it("returns static fallback OG banner path and verifies physical asset exists", () => {
      const fallbackUrl = getFallbackOgImageUrl();
      expect(fallbackUrl).toBe("/og-fallback.webp");

      const physicalPath = path.join(process.cwd(), "public", "og-fallback.webp");
      expect(fs.existsSync(physicalPath)).toBe(true);

      const stats = fs.statSync(physicalPath);
      expect(stats.size).toBeGreaterThan(1024); // Greater than 1 KB

      // Verify WebP magic bytes: RIFF .... WEBP
      const buffer = fs.readFileSync(physicalPath);
      const header = buffer.subarray(0, 4).toString("ascii");
      const format = buffer.subarray(8, 12).toString("ascii");
      expect(header).toBe("RIFF");
      expect(format).toBe("WEBP");
    });
  });

  describe("2. Staff-Only Presigned Upload Authorization Gating", () => {
    it("rejects unauthenticated requests with 401 UNAUTHENTICATED", async () => {
      const result = await handleMatchOgPresign({
        tournamentId: seededTournamentId,
        matchId: seededMatchId,
        userId: null,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.status).toBe(401);
        expect(result.code).toBe("UNAUTHENTICATED");
      }
    });

    it("rejects non-staff user requests with 403 NOT_STAFF", async () => {
      const result = await handleMatchOgPresign({
        tournamentId: seededTournamentId,
        matchId: seededMatchId,
        userId: nonStaffUserId,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.status).toBe(403);
        expect(result.code).toBe("NOT_STAFF");
      }
    });

    it("rejects inactive staff with 403 STAFF_INACTIVE", async () => {
      // Temporarily mark scorer as inactive
      await db.tournamentStaff.update({
        where: {
          tournamentId_userId: {
            tournamentId: seededTournamentId,
            userId: scorerUserId,
          },
        },
        data: { isActive: false },
      });

      const result = await handleMatchOgPresign({
        tournamentId: seededTournamentId,
        matchId: seededMatchId,
        userId: scorerUserId,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.status).toBe(403);
        expect(result.code).toBe("STAFF_INACTIVE");
      }

      // Re-enable staff member
      await db.tournamentStaff.update({
        where: {
          tournamentId_userId: {
            tournamentId: seededTournamentId,
            userId: scorerUserId,
          },
        },
        data: { isActive: true },
      });
    });

    it("returns 404 for invalid matchId or match not in tournament", async () => {
      const result = await handleMatchOgPresign({
        tournamentId: seededTournamentId,
        matchId: "non-existent-match-id",
        userId: ownerUserId,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.status).toBe(404);
        expect(result.code).toBe("MATCH_NOT_FOUND");
      }
    });

    it("allows authenticated OWNER to generate presigned upload URL", async () => {
      const result = await handleMatchOgPresign({
        tournamentId: seededTournamentId,
        matchId: seededMatchId,
        userId: ownerUserId,
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.key).toBe(getMatchCardKey(seededTournamentId, seededMatchId, 1));
        expect(result.uploadUrl).toContain("https://");
        expect(result.uploadUrl).toContain("X-Amz-Signature");
        expect(result.publicUrl).toContain(result.key);
        expect(result.ogVersion).toBe(1);
        expect(result.expiresIn).toBe(300);
      }
    });

    it("allows authenticated SCORER to generate presigned upload URL", async () => {
      const result = await handleMatchOgPresign({
        tournamentId: seededTournamentId,
        matchId: seededMatchId,
        userId: scorerUserId,
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.key).toBe(getMatchCardKey(seededTournamentId, seededMatchId, 1));
        expect(result.uploadUrl).toContain("https://");
      }
    });
  });

  describe("3. Cloudflare R2 Direct Upload & Presigned PUT", () => {
    it.skipIf(process.env.RUN_R2_INTEGRATION_TESTS !== "true")("authenticated OWNER can upload test WebP to R2 and clean up", async () => {
      const testKey = `test/og-card-test-${Date.now()}.webp`;
      // Minimal valid 1x1 WebP
      const testWebp = Buffer.from(
        "RIFF\x1a\x00\x00\x00WEBPVP8 \x0e\x00\x00\x00\xb0\x01\x00\x9d\x01\x2a\x01\x00\x01\x00\x00",
        "binary"
      );

      // 1. Upload buffer to R2
      const uploaded = await uploadBufferToR2(testKey, testWebp, "image/webp");
      expect(uploaded.key).toBe(testKey);
      expect(uploaded.publicUrl).toContain(testKey);

      // 2. Clean up test object
      await deleteObjectFromR2(testKey);
    });

    it("verifies stored R2 content type and size metadata", async () => {
      const send = vi.fn().mockResolvedValue({
        ContentType: "image/webp",
        ContentLength: 128,
      });
      const client = { send } as unknown as Parameters<typeof verifyUploadedObjectMetadata>[2];

      await expect(
        verifyUploadedObjectMetadata("players/p1/avatar.webp", {
          contentType: "image/webp",
          contentLength: 128,
        }, client)
      ).resolves.toBe(true);
      await expect(
        verifyUploadedObjectMetadata("players/p1/avatar.webp", {
          contentType: "image/png",
        }, client)
      ).resolves.toBe(false);

      send.mockResolvedValueOnce({ ContentType: "image/webp", ContentLength: 501 * 1024 });
      await expect(
        verifyUploadedObjectMetadata("players/p1/oversized.webp", {}, client)
      ).resolves.toBe(false);
    });

    it.skipIf(process.env.RUN_R2_INTEGRATION_TESTS !== "true")("presigned upload URL allows direct HTTP PUT upload to R2", async () => {
      const testKey = `test/presigned-put-${Date.now()}.webp`;
      const presigned = await createPresignedUploadUrl({
        key: testKey,
        contentType: "image/webp",
        expiresInSeconds: 120,
      });

      const testWebp = Buffer.from(
        "RIFF\x1a\x00\x00\x00WEBPVP8 \x0e\x00\x00\x00\xb0\x01\x00\x9d\x01\x2a\x01\x00\x01\x00\x00",
        "binary"
      );

      const putRes = await fetch(presigned.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "image/webp" },
        body: testWebp,
      });

      expect(putRes.status).toBe(200);

      // Clean up test object
      await deleteObjectFromR2(testKey);
    });
  });

  describe("4. CDN Cache-Control & ETag (304 Not Modified) Helper", () => {
    const sampleData = {
      tournament: "বিজয় দিবস নাইট কাপ",
      matches: 24,
      updatedAt: "2026-11-24T12:00:00Z",
    };

    it("generates consistent quoted SHA-1 ETag", () => {
      const etag1 = generateETag(sampleData);
      const etag2 = generateETag(sampleData);
      expect(etag1).toBe(etag2);
      expect(etag1.startsWith('"')).toBe(true);
      expect(etag1.endsWith('"')).toBe(true);
    });

    it("matches ETags including weak ETags and comma-separated lists", () => {
      const etag = '"abc123hash"';
      expect(checkETagMatches('"abc123hash"', etag)).toBe(true);
      expect(checkETagMatches('W/"abc123hash"', etag)).toBe(true);
      expect(checkETagMatches('"other", "abc123hash"', etag)).toBe(true);
      expect(checkETagMatches("*", etag)).toBe(true);
      expect(checkETagMatches('"different"', etag)).toBe(false);
      expect(checkETagMatches(null, etag)).toBe(false);
    });

    it("createCachedResponse returns 200 with ETag and Cache-Control when no If-None-Match", () => {
      const response = createCachedResponse(sampleData, undefined, {
        sMaxAge: 5,
        maxAge: 0,
        staleWhileRevalidate: 30,
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("ETag")).toBeTruthy();
      expect(response.headers.get("Cache-Control")).toBe(
        "public, max-age=0, s-maxage=5, stale-while-revalidate=30"
      );
    });

    it("createCachedResponse returns 304 Not Modified when If-None-Match matches", () => {
      const etag = generateETag(sampleData);
      const req = new Request("https://khelaghor.test/api/public/tournaments/test", {
        headers: { "if-none-match": etag },
      });

      const response = createCachedResponse(sampleData, req, {
        sMaxAge: 5,
        maxAge: 0,
        staleWhileRevalidate: 30,
      });

      expect(response.status).toBe(304);
      expect(response.headers.get("ETag")).toBe(etag);
      expect(response.headers.get("Cache-Control")).toContain("s-maxage=5");
    });

    it("public tournament route returns valid ETag and 304 Not Modified on cache revalidation", async () => {
      // 1. First public request without ETag
      const req1 = new NextRequest("http://localhost:3000/api/public/tournaments/bijoy-dibosh-night-cup-2026");
      const res1 = await getPublicTournament(req1, {
        params: Promise.resolve({ slug: "bijoy-dibosh-night-cup-2026" }),
      });

      expect(res1.status).toBe(200);
      const etag = res1.headers.get("ETag");
      expect(etag).toBeTruthy();
      expect(res1.headers.get("Cache-Control")).toContain("s-maxage=5");

      // 2. Second request with If-None-Match matching returned ETag
      const req2 = new NextRequest("http://localhost:3000/api/public/tournaments/bijoy-dibosh-night-cup-2026", {
        headers: { "if-none-match": etag! },
      });
      const res2 = await getPublicTournament(req2, {
        params: Promise.resolve({ slug: "bijoy-dibosh-night-cup-2026" }),
      });

      expect(res2.status).toBe(304);
      expect(res2.headers.get("ETag")).toBe(etag);
    });

    it("public tournament route returns 404 for unknown slug", async () => {
      const req = new NextRequest("http://localhost:3000/api/public/tournaments/unknown-slug");
      const res = await getPublicTournament(req, {
        params: Promise.resolve({ slug: "unknown-slug" }),
      });
      expect(res.status).toBe(404);
    });
  });

  describe("5. Production Fail-Closed Config, Origin Verification & Arbitrary URL Rejection", () => {
    const originalEnv = { ...process.env };

    afterEach(() => {
      vi.unstubAllEnvs();
      process.env = { ...originalEnv };
    });

    it("fails closed in production when required R2 env vars are missing", () => {
      vi.stubEnv("NODE_ENV", "production");
      delete process.env.R2_ACCESS_KEY_ID;
      delete process.env.R2_SECRET_ACCESS_KEY;
      delete process.env.R2_ACCOUNT_ID;
      delete process.env.R2_ENDPOINT;
      delete process.env.R2_PUBLIC_BASE_URL;

      expect(() => getR2PublicBaseUrl()).toThrow();
      expect(() => getR2Client()).toThrow();
    });

    it("extractR2KeyFromUrl rejects mismatched origins and prevents cross-tenant deletion", async () => {
      const evilUrl = `https://evil.com/og/t/${seededTournamentId}/banner-v1.webp`;
      expect(extractR2KeyFromUrl(evilUrl)).toBeNull();

      const deleted = await deleteR2AssetByUrl(evilUrl);
      expect(deleted).toBe(false);

      const validUrl = getPublicR2Url(`og/t/${seededTournamentId}/banner-v1.webp`);
      expect(extractR2KeyFromUrl(validUrl)).toBe(
        `og/t/${seededTournamentId}/banner-v1.webp`
      );
    });

    it("handleSaveTournamentOgImage and handleSaveMatchOgImage reject arbitrary external URLs and foreign prefixes with 400", async () => {
      const evilTournamentRes = await handleSaveTournamentOgImage({
        tournamentId: seededTournamentId,
        userId: ownerUserId,
        ogImageUrl: `https://evil.com/og/t/${seededTournamentId}/banner-v1.webp`,
      });
      expect(evilTournamentRes.success).toBe(false);
      if (!evilTournamentRes.success) {
        expect(evilTournamentRes.status).toBe(400);
        expect(evilTournamentRes.code).toBe("INVALID_OG_IMAGE_URL");
      }

      const foreignTournamentRes = await handleSaveTournamentOgImage({
        tournamentId: seededTournamentId,
        userId: ownerUserId,
        ogImageUrl: getPublicR2Url("og/t/victim-other-tid/banner-v1.webp"),
      });
      expect(foreignTournamentRes.success).toBe(false);
      if (!foreignTournamentRes.success) {
        expect(foreignTournamentRes.status).toBe(400);
        expect(foreignTournamentRes.code).toBe("INVALID_OG_IMAGE_URL");
      }

      const evilMatchRes = await handleSaveMatchOgImage({
        tournamentId: seededTournamentId,
        matchId: seededMatchId,
        userId: ownerUserId,
        ogImageUrl: `https://evil.com/og/t/${seededTournamentId}/m/${seededMatchId}-v1.webp`,
      });
      expect(evilMatchRes.success).toBe(false);
      if (!evilMatchRes.success) {
        expect(evilMatchRes.status).toBe(400);
        expect(evilMatchRes.code).toBe("INVALID_OG_IMAGE_URL");
      }

      const foreignMatchRes = await handleSaveMatchOgImage({
        tournamentId: seededTournamentId,
        matchId: seededMatchId,
        userId: ownerUserId,
        ogImageUrl: getPublicR2Url(`og/t/${seededTournamentId}/m/other-match-id-v1.webp`),
      });
      expect(foreignMatchRes.success).toBe(false);
      if (!foreignMatchRes.success) {
        expect(foreignMatchRes.status).toBe(400);
        expect(foreignMatchRes.code).toBe("INVALID_OG_IMAGE_URL");
      }
    });
  });
});

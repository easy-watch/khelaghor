import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { db } from "@/lib/db";
import { StaffRole } from "@prisma/client";
import {
  handlePlayerPhotoPresign,
  handleSavePlayerPhoto,
  checkPlayerPhotoAuthority,
} from "./player-photo";
import { getTeamJoinDetails } from "@/lib/team/team-service";
import { getPublicR2Url } from "./r2";
import * as r2Storage from "./r2";

describe("Task 5.2: Player Photo Storage, Presign & Child Protection Invariants", () => {
  // Test entities
  let tournamentId: string;
  let tournamentSlug: string;
  let teamId: string;
  let teamJoinCode: string;

  let ownerUserId: string;
  let scorerUserId: string;
  let strangerUserId: string;

  let claimedPlayerUserId: string;
  let claimedPlayerId: string;

  let shadowPlayerId: string;
  let minorPlayerId: string;
  let softDeletedPlayerId: string;

  beforeAll(async () => {
    // 1. Create Users
    const owner = await db.user.create({
      data: {
        email: `photo-owner-${Date.now()}@khelaghor.test`,
        name: "টুর্নামেন্ট আয়োজক",
      },
    });
    ownerUserId = owner.id;

    const scorer = await db.user.create({
      data: {
        email: `photo-scorer-${Date.now()}@khelaghor.test`,
        name: "অফিসিয়াল স্কোরার",
      },
    });
    scorerUserId = scorer.id;

    const stranger = await db.user.create({
      data: {
        email: `photo-stranger-${Date.now()}@khelaghor.test`,
        name: "বহিরাগত ইউজার",
      },
    });
    strangerUserId = stranger.id;

    const claimedUser = await db.user.create({
      data: {
        email: `photo-claimed-${Date.now()}@khelaghor.test`,
        name: "স্বত্বাধিকারী ক্রিকেটার",
      },
    });
    claimedPlayerUserId = claimedUser.id;

    // 2. Create Tournament
    tournamentSlug = `photo-tourney-${Date.now()}`;
    const tournament = await db.tournament.create({
      data: {
        name: "ফটো আপলোড টেস্ট টুর্নামেন্ট",
        slug: tournamentSlug,
        organizerId: ownerUserId,
        rulesJson: { playersPerTeam: 9, oversPerInnings: 8 },
        status: "ONGOING",
      },
    });
    tournamentId = tournament.id;

    // 3. Assign Staff Roles
    await db.tournamentStaff.createMany({
      data: [
        {
          tournamentId,
          userId: ownerUserId,
          label: "প্রধান আয়োজক",
          role: StaffRole.OWNER,
        },
        {
          tournamentId,
          userId: scorerUserId,
          label: "ফিল্ড স্কোরার",
          role: StaffRole.SCORER,
        },
      ],
    });

    // 4. Create Tournament Team
    teamJoinCode = `photo-team-${Date.now()}`;
    const team = await db.tournamentTeam.create({
      data: {
        tournamentId,
        name: "ফটো টেস্ট রাইডার্স",
        shortName: "FTR",
        joinCode: teamJoinCode,
      },
    });
    teamId = team.id;

    // 5. Create Players
    // Player A: Claimed player owned by claimedPlayerUserId
    const pClaimed = await db.player.create({
      data: {
        name: "স্বত্বাধিকারী ক্রিকেটার",
        userId: claimedPlayerUserId,
        isClaimed: true,
        khelaghorId: `KG-CLAIM-${Date.now()}`,
        isMinor: false,
        hidePhotoPublicly: false,
      },
    });
    claimedPlayerId = pClaimed.id;

    // Player B: Shadow player enrolled in team
    const pShadow = await db.player.create({
      data: {
        name: "শ্যাডো ক্রিকেটার",
        khelaghorId: `KG-SHADOW-${Date.now()}`,
        isMinor: false,
        hidePhotoPublicly: false,
      },
    });
    shadowPlayerId = pShadow.id;

    // Player C: Under-18 Minor Player enrolled in team
    const pMinor = await db.player.create({
      data: {
        name: "জুনিয়র অনূর্ধ্ব-১৮ ক্রিকেটার",
        khelaghorId: `KG-MINOR-${Date.now()}`,
        isMinor: true,
        hidePhotoPublicly: true,
      },
    });
    minorPlayerId = pMinor.id;

    // Player D: Soft-deleted Player
    const pDeleted = await db.player.create({
      data: {
        name: "মুছে ফেলা ক্রিকেটার",
        khelaghorId: `KG-DEL-${Date.now()}`,
        deletedAt: new Date(),
      },
    });
    softDeletedPlayerId = pDeleted.id;

    // 6. Enroll players in team squad
    await db.squadMember.createMany({
      data: [
        {
          tournamentId,
          teamId,
          playerId: claimedPlayerId,
          jerseyNo: 7,
          isCaptain: true,
          joinedVia: "CAPTAIN_LINK",
        },
        {
          tournamentId,
          teamId,
          playerId: shadowPlayerId,
          jerseyNo: 18,
          isCaptain: false,
          joinedVia: "INVITE_LINK",
        },
        {
          tournamentId,
          teamId,
          playerId: minorPlayerId,
          jerseyNo: 99,
          isCaptain: false,
          joinedVia: "INVITE_LINK",
        },
      ],
    });
  });

  afterAll(async () => {
    // Cleanup created test records
    await db.squadMember.deleteMany({ where: { tournamentId } });
    await db.tournamentStaff.deleteMany({ where: { tournamentId } });
    await db.tournamentTeam.deleteMany({ where: { tournamentId } });
    await db.tournament.delete({ where: { id: tournamentId } });
    await db.player.deleteMany({
      where: {
        id: {
          in: [
            claimedPlayerId,
            shadowPlayerId,
            minorPlayerId,
            softDeletedPlayerId,
          ],
        },
      },
    });
    await db.user.deleteMany({
      where: {
        id: {
          in: [
            ownerUserId,
            scorerUserId,
            strangerUserId,
            claimedPlayerUserId,
          ],
        },
      },
    });
  });

  describe("1. MIME Type & File Size Validation", () => {
    it("rejects unsupported MIME types with 400 INVALID_MIME_TYPE", async () => {
      const res = await handlePlayerPhotoPresign({
        playerId: claimedPlayerId,
        contentType: "image/gif",
        fileSize: 100 * 1024,
        userId: claimedPlayerUserId,
      });

      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.status).toBe(400);
        expect(res.code).toBe("INVALID_MIME_TYPE");
        expect(res.error).toContain("WebP, JPEG বা PNG");
      }
    });

    it("rejects file sizes exceeding 500 KB limit with 400 FILE_TOO_LARGE", async () => {
      const res = await handlePlayerPhotoPresign({
        playerId: claimedPlayerId,
        contentType: "image/webp",
        fileSize: 501 * 1024, // 501 KB
        userId: claimedPlayerUserId,
      });

      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.status).toBe(400);
        expect(res.code).toBe("FILE_TOO_LARGE");
        expect(res.error).toContain("সর্বোচ্চ ৫০০ KB");
      }
    });

    it("rejects 0 or negative file sizes", async () => {
      const res = await handlePlayerPhotoPresign({
        playerId: claimedPlayerId,
        contentType: "image/webp",
        fileSize: 0,
        userId: claimedPlayerUserId,
      });

      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.status).toBe(400);
        expect(res.code).toBe("FILE_TOO_LARGE");
      }
    });

    it("accepts valid image/webp within 500 KB and generates presigned PUT URL", async () => {
      const res = await handlePlayerPhotoPresign({
        playerId: claimedPlayerId,
        contentType: "image/webp",
        fileSize: 95 * 1024,
        userId: claimedPlayerUserId,
      });

      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.uploadUrl).toContain("https://");
        expect(res.publicUrl).toContain(`players/${claimedPlayerId}/avatar-`);
        expect(res.publicUrl).toContain(".webp");
        expect(res.key).toMatch(new RegExp(`^players/${claimedPlayerId}/avatar-\\d+\\.webp$`));
        expect(res.expiresIn).toBe(300);
      }
    });

    it("accepts valid image/jpeg and image/png with appropriate extensions", async () => {
      const resJpeg = await handlePlayerPhotoPresign({
        playerId: claimedPlayerId,
        contentType: "image/jpeg",
        fileSize: 120 * 1024,
        userId: claimedPlayerUserId,
      });
      expect(resJpeg.success).toBe(true);
      if (resJpeg.success) {
        expect(resJpeg.key).toContain(".jpg");
      }

      const resPng = await handlePlayerPhotoPresign({
        playerId: claimedPlayerId,
        contentType: "image/png",
        fileSize: 140 * 1024,
        userId: claimedPlayerUserId,
      });
      expect(resPng.success).toBe(true);
      if (resPng.success) {
        expect(resPng.key).toContain(".png");
      }
    });
  });

  describe("2. Ownership & Authority Gating", () => {
    it("allows claimed player to generate presigned upload for their own profile", async () => {
      const auth = await checkPlayerPhotoAuthority({
        playerId: claimedPlayerId,
        userId: claimedPlayerUserId,
      });

      expect(auth.authorized).toBe(true);
      expect(auth.reason).toBe("SELF");
    });

    it("allows active TournamentStaff OWNER to upload/update photo for a squad player", async () => {
      const auth = await checkPlayerPhotoAuthority({
        playerId: shadowPlayerId,
        userId: ownerUserId,
      });

      expect(auth.authorized).toBe(true);
      expect(auth.reason).toBe("STAFF");
    });

    it("allows active TournamentStaff SCORER to upload/update photo for a squad player", async () => {
      const auth = await checkPlayerPhotoAuthority({
        playerId: shadowPlayerId,
        userId: scorerUserId,
      });

      expect(auth.authorized).toBe(true);
      expect(auth.reason).toBe("STAFF");
    });

    it("allows team captain / onboarding flow with valid teamJoinCode to upload photo", async () => {
      const auth = await checkPlayerPhotoAuthority({
        playerId: shadowPlayerId,
        teamJoinCode,
      });

      expect(auth.authorized).toBe(true);
      expect(auth.reason).toBe("CAPTAIN_OR_JOIN");
    });

    it("rejects unauthenticated request with 401 UNAUTHENTICATED", async () => {
      const auth = await checkPlayerPhotoAuthority({
        playerId: shadowPlayerId,
        userId: null,
        teamJoinCode: null,
      });

      expect(auth.authorized).toBe(false);
      expect(auth.status).toBe(401);
      expect(auth.code).toBe("UNAUTHENTICATED");
    });

    it("rejects unauthorized stranger user with 403 UNAUTHORIZED_PHOTO_UPDATE", async () => {
      const auth = await checkPlayerPhotoAuthority({
        playerId: shadowPlayerId,
        userId: strangerUserId,
      });

      expect(auth.authorized).toBe(false);
      expect(auth.status).toBe(403);
      expect(auth.code).toBe("UNAUTHORIZED_PHOTO_UPDATE");
    });

    it("Batch 2: rejects teamJoinCode photo authority for claimed players", async () => {
      const auth = await checkPlayerPhotoAuthority({
        playerId: claimedPlayerId,
        teamJoinCode,
      });

      expect(auth.authorized).toBe(false);
      expect(auth.status).toBe(403);
      expect(auth.code).toBe("UNAUTHORIZED_PHOTO_UPDATE");
    });

    it("Batch 2: rejects teamJoinCode photo authority when team squadLocked is true", async () => {
      await db.tournamentTeam.update({
        where: { id: teamId },
        data: { squadLocked: true },
      });
      try {
        const auth = await checkPlayerPhotoAuthority({
          playerId: shadowPlayerId,
          teamJoinCode,
        });

        expect(auth.authorized).toBe(false);
        expect(auth.status).toBe(403);
        expect(auth.code).toBe("UNAUTHORIZED_PHOTO_UPDATE");
      } finally {
        await db.tournamentTeam.update({
          where: { id: teamId },
          data: { squadLocked: false },
        });
      }
    });
  });

  describe("3. Soft-Delete Safety (deletedAt: null Guards)", () => {
    it("returns 404 PLAYER_NOT_FOUND for soft-deleted player", async () => {
      const auth = await checkPlayerPhotoAuthority({
        playerId: softDeletedPlayerId,
        userId: ownerUserId,
      });

      expect(auth.authorized).toBe(false);
      expect(auth.status).toBe(404);
      expect(auth.code).toBe("PLAYER_NOT_FOUND");
    });

    it("presign fails with 404 for soft-deleted player", async () => {
      const res = await handlePlayerPhotoPresign({
        playerId: softDeletedPlayerId,
        contentType: "image/webp",
        fileSize: 100 * 1024,
        userId: ownerUserId,
      });

      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.status).toBe(404);
        expect(res.code).toBe("PLAYER_NOT_FOUND");
      }
    });

    it("save photo fails with 404 for soft-deleted player", async () => {
      const res = await handleSavePlayerPhoto({
        playerId: softDeletedPlayerId,
        photoUrl: "https://r2.khelaghor.test/test.webp",
        userId: ownerUserId,
      });

      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.status).toBe(404);
        expect(res.code).toBe("PLAYER_NOT_FOUND");
      }
    });
  });

  describe("4. Child Protection Guard (isMinor & hidePhotoPublicly Invariants)", () => {
    it("rejects photos that are not present in R2 before persisting their URL", async () => {
      vi.spyOn(r2Storage, "verifyUploadedObjectMetadata").mockResolvedValueOnce(false);
      const testPhotoUrl = getPublicR2Url(`players/${minorPlayerId}/missing.webp`);
      const saveRes = await handleSavePlayerPhoto({
        playerId: minorPlayerId,
        photoUrl: testPhotoUrl,
        userId: ownerUserId,
      });

      expect(saveRes.success).toBe(false);
      if (!saveRes.success) {
        expect(saveRes.status).toBe(400);
        expect(saveRes.code).toBe("UPLOADED_OBJECT_INVALID");
      }
    });

    it("persisting photo for an Under-18 player guarantees hidePhotoPublicly remains true", async () => {
      vi.spyOn(r2Storage, "verifyUploadedObjectMetadata").mockResolvedValueOnce(true);
      const testPhotoUrl = getPublicR2Url(`players/${minorPlayerId}/avatar-1.webp`);

      const saveRes = await handleSavePlayerPhoto({
        playerId: minorPlayerId,
        photoUrl: testPhotoUrl,
        userId: ownerUserId,
      });

      expect(saveRes.success).toBe(true);
      if (saveRes.success) {
        expect(saveRes.player.isMinor).toBe(true);
        expect(saveRes.player.hidePhotoPublicly).toBe(true);
        expect(saveRes.player.photoUrl).toBe(testPhotoUrl);
      }

      // Verify directly from DB
      const dbPlayer = await db.player.findUnique({
        where: { id: minorPlayerId },
      });
      expect(dbPlayer?.isMinor).toBe(true);
      expect(dbPlayer?.hidePhotoPublicly).toBe(true);
      expect(dbPlayer?.photoUrl).toBe(testPhotoUrl);
    });

    it("getTeamJoinDetails masks photoUrl to null for Under-18 players", async () => {
      vi.spyOn(r2Storage, "verifyUploadedObjectMetadata").mockResolvedValue(true);
      // First save an adult photo for shadowPlayer
      const adultPhotoUrl = getPublicR2Url(`players/${shadowPlayerId}/avatar-1.webp`);
      await handleSavePlayerPhoto({
        playerId: shadowPlayerId,
        photoUrl: adultPhotoUrl,
        userId: ownerUserId,
      });

      // Call public team join details (used on unauthenticated /join/[joinCode])
      const details = await getTeamJoinDetails(teamJoinCode);

      // Find the minor and adult player in the active squad
      const minorInSquad = details.squad.find(
        (s) => s.player.id === minorPlayerId
      );
      const adultInSquad = details.squad.find(
        (s) => s.player.id === shadowPlayerId
      );

      expect(minorInSquad).toBeDefined();
      expect(adultInSquad).toBeDefined();

      // Under-18 player's photoUrl MUST be sanitized to null
      expect(minorInSquad?.player.isMinor).toBe(true);
      expect(minorInSquad?.player.photoUrl).toBeNull();

      // Adult player's photoUrl is preserved
      expect(adultInSquad?.player.isMinor).toBe(false);
      expect(adultInSquad?.player.photoUrl).toBe(adultPhotoUrl);
    });

    it("allows clearing a photo (photoUrl = null)", async () => {
      const clearRes = await handleSavePlayerPhoto({
        playerId: shadowPlayerId,
        photoUrl: null,
        userId: ownerUserId,
      });

      expect(clearRes.success).toBe(true);
      if (clearRes.success) {
        expect(clearRes.player.photoUrl).toBeNull();
      }

      const dbPlayer = await db.player.findUnique({
        where: { id: shadowPlayerId },
      });
      expect(dbPlayer?.photoUrl).toBeNull();
    });
  });

  describe("5. Arbitrary URL Injection & Cross-Tenant Prefix Prevention", () => {
    it("rejects arbitrary external URLs with 400 INVALID_PHOTO_URL", async () => {
      const res = await handleSavePlayerPhoto({
        playerId: shadowPlayerId,
        photoUrl: `https://evil.com/players/${shadowPlayerId}/avatar-1.webp`,
        userId: ownerUserId,
      });

      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.status).toBe(400);
        expect(res.code).toBe("INVALID_PHOTO_URL");
      }
    });

    it("rejects foreign player key prefixes and path traversal on our R2 origin with 400 INVALID_PHOTO_URL", async () => {
      const foreignRes = await handleSavePlayerPhoto({
        playerId: shadowPlayerId,
        photoUrl: getPublicR2Url(`players/${minorPlayerId}/avatar-1.webp`),
        userId: ownerUserId,
      });

      expect(foreignRes.success).toBe(false);
      if (!foreignRes.success) {
        expect(foreignRes.status).toBe(400);
        expect(foreignRes.code).toBe("INVALID_PHOTO_URL");
      }

      const traversalRes = await handleSavePlayerPhoto({
        playerId: shadowPlayerId,
        photoUrl: getPublicR2Url(`players/${shadowPlayerId}/../${minorPlayerId}/avatar-1.webp`),
        userId: ownerUserId,
      });

      expect(traversalRes.success).toBe(false);
      if (!traversalRes.success) {
        expect(traversalRes.status).toBe(400);
        expect(traversalRes.code).toBe("INVALID_PHOTO_URL");
      }
    });
  });
});

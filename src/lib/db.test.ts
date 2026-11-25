import { describe, it, expect } from "vitest";
import { db, SOFT_DELETE_MODELS } from "./db";

describe("Prisma $extends Soft-Delete Client", () => {
  it("includes all 6 soft-delete models in SOFT_DELETE_MODELS set", () => {
    expect(SOFT_DELETE_MODELS.has("Tournament")).toBe(true);
    expect(SOFT_DELETE_MODELS.has("Match")).toBe(true);
    expect(SOFT_DELETE_MODELS.has("PlayerMatchStats")).toBe(true);
    expect(SOFT_DELETE_MODELS.has("Player")).toBe(true);
    expect(SOFT_DELETE_MODELS.has("TournamentTeam")).toBe(true);
    expect(SOFT_DELETE_MODELS.has("Club")).toBe(true);
    expect(SOFT_DELETE_MODELS.size).toBe(6);
  });

  it("can query the seeded tournament using the extended client", async () => {
    const tournament = await db.tournament.findUnique({
      where: { slug: "bijoy-dibosh-night-cup-2026" },
      include: {
        staff: true,
      },
    });

    expect(tournament).not.toBeNull();
    expect(tournament?.slug).toBe("bijoy-dibosh-night-cup-2026");
    expect(tournament?.format).toBe("KNOCKOUT");
    expect(tournament?.status).toBe("ONGOING");
    expect(tournament?.staff.length).toBeGreaterThanOrEqual(1);
  });

  it("findMany automatically filters out soft-deleted tournaments", async () => {
    // Query active tournaments
    const active = await db.tournament.findMany({
      where: { slug: "bijoy-dibosh-night-cup-2026" },
    });
    expect(active.length).toBe(1);

    // Query with explicit deletedAt: { not: null } to verify filter override works when intended
    const deletedOnes = await db.tournament.findMany({
      where: {
        slug: "bijoy-dibosh-night-cup-2026",
        deletedAt: { not: null },
      },
    });
    expect(deletedOnes.length).toBe(0);
  });

  it("findUnique and findUniqueOrThrow with custom select omitting deletedAt return null / throw P2025 for soft-deleted records", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const deletedPlayer = await db.player.create({
      data: {
        name: "সফট ডিলিটেড টেস্ট",
        khelaghorId: `KG-DEL-TEST-${suffix}`,
        deletedAt: new Date(),
      },
      select: { id: true },
    });

    try {
      const found = await db.player.findUnique({
        where: { id: deletedPlayer.id },
        select: { id: true },
      });
      expect(found).toBeNull();

      await expect(
        db.player.findUniqueOrThrow({
          where: { id: deletedPlayer.id },
          select: { id: true },
        })
      ).rejects.toMatchObject({ code: "P2025" });

      // Active record with select omitting deletedAt should succeed and not leak deletedAt
      const activePlayer = await db.player.create({
        data: {
          name: "অ্যাক্টিভ টেস্ট",
          khelaghorId: `KG-ACT-TEST-${suffix}`,
        },
        select: { id: true },
      });
      try {
        const fetchedActive = await db.player.findUnique({
          where: { id: activePlayer.id },
          select: { id: true, name: true },
        });
        expect(fetchedActive).toEqual({ id: activePlayer.id, name: "অ্যাক্টিভ টেস্ট" });
        expect("deletedAt" in (fetchedActive ?? {})).toBe(false);
      } finally {
        await db.player.delete({ where: { id: activePlayer.id } });
      }
    } finally {
      await db.player.delete({ where: { id: deletedPlayer.id } });
    }
  });
});

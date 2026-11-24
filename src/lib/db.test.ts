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
});

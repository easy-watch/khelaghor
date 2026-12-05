import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));

vi.mock("@/lib/db", () => ({
  db: { user: { findUnique } },
}));

import { canCreateTournament } from "./tournament-permission";

describe("canCreateTournament", () => {
  beforeEach(() => {
    findUnique.mockReset();
    vi.stubEnv("FOUNDER_EMAILS", "founder@example.com");
    vi.stubEnv("ADMIN_EMAILS", "");
  });

  it("rejects unauthenticated sessions without querying the database", async () => {
    await expect(canCreateTournament(null)).resolves.toBe(false);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("allows configured founders without a permission row", async () => {
    await expect(
      canCreateTournament({ user: { id: "founder-id", email: "FOUNDER@example.com" } })
    ).resolves.toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("allows an approved organizer", async () => {
    findUnique.mockResolvedValue({ canCreateTournament: true });
    await expect(
      canCreateTournament({ user: { id: "organizer-id", email: "organizer@example.com" } })
    ).resolves.toBe(true);
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "organizer-id" },
      select: { canCreateTournament: true },
    });
  });

  it("rejects unapproved and missing database users", async () => {
    findUnique.mockResolvedValue({ canCreateTournament: false });
    await expect(
      canCreateTournament({ user: { id: "organizer-id", email: "organizer@example.com" } })
    ).resolves.toBe(false);

    findUnique.mockResolvedValue(null);
    await expect(
      canCreateTournament({ user: { id: "missing-id", email: "organizer@example.com" } })
    ).resolves.toBe(false);
  });
});

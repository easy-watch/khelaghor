import { beforeEach, describe, expect, it, vi } from "vitest";

const { tournamentFindMany } = vi.hoisted(() => ({
  tournamentFindMany: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: { tournament: { findMany: tournamentFindMany } },
}));

import { getOrganizerTournaments } from "./tournament-service";

describe("getOrganizerTournaments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tournamentFindMany.mockResolvedValue([]);
  });

  it("limits native organizer lists to active OWNER staff", async () => {
    await getOrganizerTournaments("owner-1", { ownerOnly: true });

    expect(tournamentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deletedAt: null,
          staff: {
            some: {
              userId: "owner-1",
              isActive: true,
              role: "OWNER",
            },
          },
        }),
      }),
    );
  });

  it("preserves the website list's active-staff behavior by default", async () => {
    await getOrganizerTournaments("staff-1");

    expect(tournamentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          staff: {
            some: {
              userId: "staff-1",
              isActive: true,
              role: undefined,
            },
          },
        }),
      }),
    );
  });
});

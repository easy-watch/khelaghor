import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  checkStaffAuthority,
  requireStaffAuthority,
  StaffAuthorizationError,
} from "./staff";
import { db } from "@/lib/db";
import { StaffRole, Tournament, TournamentStaff } from "@prisma/client";

describe("TournamentStaff Authority Enforcement", () => {
  const TOURNAMENT_ID = "test-tournament-123";
  const OWNER_USER_ID = "user-owner-1";
  const SCORER_USER_ID = "user-scorer-2";
  const INACTIVE_STAFF_ID = "user-inactive-3";
  const NON_STAFF_USER_ID = "user-random-4";
  const ORGANIZER_CREATOR_ID = "user-creator-audit-only";

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 401 UNAUTHENTICATED when userId is missing", async () => {
    const result = await checkStaffAuthority({
      tournamentId: TOURNAMENT_ID,
      userId: null,
    });

    expect(result.authorized).toBe(false);
    expect(result.error?.status).toBe(401);
    expect(result.error?.code).toBe("UNAUTHENTICATED");

    await expect(
      requireStaffAuthority(TOURNAMENT_ID, null)
    ).rejects.toThrow(StaffAuthorizationError);
  });

  it("returns 404 when tournament does not exist or is soft-deleted", async () => {
    vi.spyOn(db.tournament, "findUnique").mockResolvedValueOnce(null);

    const result = await checkStaffAuthority({
      tournamentId: "missing-tourney",
      userId: OWNER_USER_ID,
    });

    expect(result.authorized).toBe(false);
    expect(result.error?.status).toBe(404);
    expect(result.error?.code).toBe("TOURNAMENT_NOT_FOUND");
  });

  it("returns 403 NOT_STAFF when user has no TournamentStaff entry", async () => {
    vi.spyOn(db.tournament, "findUnique").mockResolvedValueOnce({
      id: TOURNAMENT_ID,
      deletedAt: null,
    } as unknown as Tournament);

    vi.spyOn(db.tournamentStaff, "findUnique").mockResolvedValueOnce(null);

    const result = await checkStaffAuthority({
      tournamentId: TOURNAMENT_ID,
      userId: NON_STAFF_USER_ID,
    });

    expect(result.authorized).toBe(false);
    expect(result.error?.status).toBe(403);
    expect(result.error?.code).toBe("NOT_STAFF");
  });

  it("STRICT INVARIANT: Tournament.organizerId alone NEVER grants authority without TournamentStaff", async () => {
    // Mock tournament created by ORGANIZER_CREATOR_ID
    vi.spyOn(db.tournament, "findUnique").mockResolvedValueOnce({
      id: TOURNAMENT_ID,
      organizerId: ORGANIZER_CREATOR_ID,
      deletedAt: null,
    } as unknown as Tournament);

    // But organizer has no active staff row (e.g. transferred or removed)
    vi.spyOn(db.tournamentStaff, "findUnique").mockResolvedValueOnce(null);

    const result = await checkStaffAuthority({
      tournamentId: TOURNAMENT_ID,
      userId: ORGANIZER_CREATOR_ID,
    });

    expect(result.authorized).toBe(false);
    expect(result.error?.status).toBe(403);
    expect(result.error?.code).toBe("NOT_STAFF");
  });

  it("returns 403 STAFF_INACTIVE when staff row isActive is false", async () => {
    vi.spyOn(db.tournament, "findUnique").mockResolvedValueOnce({
      id: TOURNAMENT_ID,
      deletedAt: null,
    } as unknown as Tournament);

    vi.spyOn(db.tournamentStaff, "findUnique").mockResolvedValueOnce({
      id: "staff-3",
      tournamentId: TOURNAMENT_ID,
      userId: INACTIVE_STAFF_ID,
      role: StaffRole.SCORER,
      isActive: false,
    } as unknown as TournamentStaff);

    const result = await checkStaffAuthority({
      tournamentId: TOURNAMENT_ID,
      userId: INACTIVE_STAFF_ID,
    });

    expect(result.authorized).toBe(false);
    expect(result.error?.status).toBe(403);
    expect(result.error?.code).toBe("STAFF_INACTIVE");
  });

  it("returns 403 INSUFFICIENT_ROLE when SCORER attempts OWNER-only action", async () => {
    vi.spyOn(db.tournament, "findUnique").mockResolvedValueOnce({
      id: TOURNAMENT_ID,
      deletedAt: null,
    } as unknown as Tournament);

    vi.spyOn(db.tournamentStaff, "findUnique").mockResolvedValueOnce({
      id: "staff-2",
      tournamentId: TOURNAMENT_ID,
      userId: SCORER_USER_ID,
      role: StaffRole.SCORER,
      isActive: true,
    } as unknown as TournamentStaff);

    const result = await checkStaffAuthority({
      tournamentId: TOURNAMENT_ID,
      userId: SCORER_USER_ID,
      requiredRole: "OWNER",
    });

    expect(result.authorized).toBe(false);
    expect(result.error?.status).toBe(403);
    expect(result.error?.code).toBe("INSUFFICIENT_ROLE");
  });

  it("authorizes SCORER for SCORER-level match day tasks", async () => {
    vi.spyOn(db.tournament, "findUnique").mockResolvedValueOnce({
      id: TOURNAMENT_ID,
      deletedAt: null,
    } as unknown as Tournament);

    vi.spyOn(db.tournamentStaff, "findUnique").mockResolvedValueOnce({
      id: "staff-2",
      tournamentId: TOURNAMENT_ID,
      userId: SCORER_USER_ID,
      role: StaffRole.SCORER,
      isActive: true,
    } as unknown as TournamentStaff);

    const result = await checkStaffAuthority({
      tournamentId: TOURNAMENT_ID,
      userId: SCORER_USER_ID,
      requiredRole: "SCORER",
    });

    expect(result.authorized).toBe(true);
    expect(result.staff?.role).toBe(StaffRole.SCORER);
  });

  it("authorizes OWNER for both OWNER and SCORER operations (superset role)", async () => {
    vi.spyOn(db.tournament, "findUnique").mockResolvedValue({
      id: TOURNAMENT_ID,
      deletedAt: null,
    } as unknown as Tournament);

    vi.spyOn(db.tournamentStaff, "findUnique").mockResolvedValue({
      id: "staff-1",
      tournamentId: TOURNAMENT_ID,
      userId: OWNER_USER_ID,
      role: StaffRole.OWNER,
      isActive: true,
    } as unknown as TournamentStaff);

    const ownerCheck = await checkStaffAuthority({
      tournamentId: TOURNAMENT_ID,
      userId: OWNER_USER_ID,
      requiredRole: "OWNER",
    });
    expect(ownerCheck.authorized).toBe(true);

    const scorerCheck = await checkStaffAuthority({
      tournamentId: TOURNAMENT_ID,
      userId: OWNER_USER_ID,
      requiredRole: "SCORER",
    });
    expect(scorerCheck.authorized).toBe(true);
  });
});

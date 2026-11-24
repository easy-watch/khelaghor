import { db } from "@/lib/db";
import { StaffRole, TournamentStaff } from "@prisma/client";
import { bn } from "@/lib/i18n/bn";

export type RequiredStaffRole = "OWNER" | "SCORER";

export class StaffAuthorizationError extends Error {
  readonly status: 401 | 403 | 404;
  readonly code:
    | "UNAUTHENTICATED"
    | "TOURNAMENT_NOT_FOUND"
    | "NOT_STAFF"
    | "STAFF_INACTIVE"
    | "INSUFFICIENT_ROLE";

  constructor(
    message: string,
    status: 401 | 403 | 404,
    code: StaffAuthorizationError["code"]
  ) {
    super(message);
    this.name = "StaffAuthorizationError";
    this.status = status;
    this.code = code;
  }
}

export interface CheckStaffAuthorityOptions {
  tournamentId: string;
  userId: string | null | undefined;
  requiredRole?: RequiredStaffRole;
}

export interface CheckStaffAuthorityResult {
  authorized: boolean;
  staff?: TournamentStaff;
  error?: StaffAuthorizationError;
}

/**
 * Checks whether a given user has staff authority (OWNER or SCORER) for a tournament.
 *
 * ARCHITECTURAL INVARIANT:
 * NEVER rely solely on `Tournament.organizerId` for authorization.
 * `organizerId` is an immutable creator audit field only.
 * ALL operational authority comes exclusively from an active `TournamentStaff` row.
 */
export async function checkStaffAuthority(
  options: CheckStaffAuthorityOptions
): Promise<CheckStaffAuthorityResult> {
  const { tournamentId, userId, requiredRole = "SCORER" } = options;

  if (!userId) {
    return {
      authorized: false,
      error: new StaffAuthorizationError(
        bn.auth.loginRequired,
        401,
        "UNAUTHENTICATED"
      ),
    };
  }

  // Verify tournament exists and is not soft-deleted
  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId },
    select: { id: true, deletedAt: true },
  });

  if (!tournament || tournament.deletedAt !== null) {
    return {
      authorized: false,
      error: new StaffAuthorizationError(
        bn.common.empty,
        404,
        "TOURNAMENT_NOT_FOUND"
      ),
    };
  }

  // Query TournamentStaff authority
  const staff = await db.tournamentStaff.findUnique({
    where: {
      tournamentId_userId: {
        tournamentId,
        userId,
      },
    },
  });

  if (!staff) {
    return {
      authorized: false,
      error: new StaffAuthorizationError(
        bn.auth.unauthorizedStaff,
        403,
        "NOT_STAFF"
      ),
    };
  }

  if (!staff.isActive) {
    return {
      authorized: false,
      error: new StaffAuthorizationError(
        bn.auth.inactiveStaff,
        403,
        "STAFF_INACTIVE"
      ),
    };
  }

  // Hierarchy check:
  // - OWNER satisfies both OWNER and SCORER
  // - SCORER satisfies only SCORER
  if (requiredRole === "OWNER" && staff.role !== StaffRole.OWNER) {
    return {
      authorized: false,
      staff,
      error: new StaffAuthorizationError(
        bn.auth.forbiddenOwnerOnly,
        403,
        "INSUFFICIENT_ROLE"
      ),
    };
  }

  return {
    authorized: true,
    staff,
  };
}

/**
 * Enforces staff authority, throwing a StaffAuthorizationError if not authorized.
 * Useful in server actions and API route handlers.
 */
export async function requireStaffAuthority(
  tournamentId: string,
  userId: string | null | undefined,
  requiredRole: RequiredStaffRole = "SCORER"
): Promise<TournamentStaff> {
  const result = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole,
  });

  if (!result.authorized || !result.staff) {
    throw result.error;
  }

  return result.staff;
}

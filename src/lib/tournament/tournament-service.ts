import { db } from "@/lib/db";
import { StaffRole, PitchType, TournamentStatus } from "@prisma/client";
import {
  CreateTournamentSubmitSchema,
} from "./tournament-schema";
import { generateUniqueTournamentSlug } from "./slug";
import { checkStaffAuthority } from "@/lib/auth/staff";
import { bn } from "@/lib/i18n/bn";
import { recordAnalyticsEvent } from "@/lib/analytics/analytics-service";

export class TournamentServiceError extends Error {
  readonly status: 400 | 401 | 403 | 404;
  readonly code: string;

  constructor(message: string, status: 400 | 401 | 403 | 404, code: string) {
    super(message);
    this.name = "TournamentServiceError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Creates a new Knockout Tournament with validated rules, unique slug,
 * and automatically assigns the creator as TournamentStaff.OWNER.
 *
 * ARCHITECTURAL INVARIANTS:
 * 1. Validated strictly via `TournamentRulesSchema` (rejects infeasible bowler quotas).
 * 2. Creator is assigned as `TournamentStaff.OWNER` in the same transaction.
 * 3. Default format is locked to `KNOCKOUT`.
 */
export async function createTournament(
  rawData: unknown,
  userId: string | null | undefined
) {
  if (!userId) {
    throw new TournamentServiceError(
      bn.auth.loginRequired,
      401,
      "UNAUTHENTICATED"
    );
  }

  // 1. Validate complete submission with refined TournamentRulesSchema
  const parsed = CreateTournamentSubmitSchema.safeParse(rawData);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new TournamentServiceError(
      firstIssue?.message || "Invalid tournament data",
      400,
      "VALIDATION_ERROR"
    );
  }

  const data = parsed.data;

  // 2. Resolve guaranteed unique slug
  const slug = await generateUniqueTournamentSlug(data.name, data.customSlug);

  // 3. Atomically create Tournament + TournamentStaff.OWNER
  const result = await db.$transaction(async (tx) => {
    const tournament = await tx.tournament.create({
      data: {
        slug,
        organizerId: userId,
        name: data.name,
        venue: data.venue ?? null,
        district: data.district ?? null,
        upazila: data.upazila ?? null,
        startDate: data.startDate ? new Date(data.startDate) : null,
        pitchType: data.pitchType as PitchType,
        format: "KNOCKOUT",
        status: data.status as TournamentStatus,
        publicRegistrationOpen: data.publicRegistrationOpen,
        rulesSchemaVersion: 1,
        rulesJson: data.rules,
        ogVersion: 1,
        staff: {
          create: {
            userId,
            role: StaffRole.OWNER,
            label: "প্রধান আয়োজক",
            isActive: true,
          },
        },
      },
      include: {
        staff: true,
      },
    });

    return tournament;
  });

  // 4. Record tournament_created event (fail-safe: will never break tournament creation)
  await recordAnalyticsEvent({
    eventName: "tournament_created",
    actorUserId: userId,
    tournamentId: result.id,
    metaJson: {
      name: result.name,
      format: result.format,
      pitchType: result.pitchType,
    },
  });

  return result;
}

/**
 * Soft-deletes a tournament and frees its human-readable slug by mutating it:
 * `slug = `${slug}-deleted-${Date.now()}``
 *
 * ARCHITECTURAL INVARIANTS:
 * 1. Gated exclusively to `TournamentStaff.OWNER`.
 * 2. NEVER hard-deletes or cascade-deletes the tournament.
 * 3. Frees the original slug so it can be reused.
 */
export async function softDeleteTournament(
  tournamentId: string,
  userId: string | null | undefined
) {
  if (!userId) {
    throw new TournamentServiceError(
      bn.auth.loginRequired,
      401,
      "UNAUTHENTICATED"
    );
  }

  // 1. Only TournamentStaff.OWNER can soft-delete a tournament
  const staffCheck = await checkStaffAuthority({
    tournamentId,
    userId,
    requiredRole: "OWNER",
  });

  if (!staffCheck.authorized) {
    throw new TournamentServiceError(
      staffCheck.error?.message || bn.auth.forbiddenOwnerOnly,
      staffCheck.error?.status || 403,
      staffCheck.error?.code || "FORBIDDEN"
    );
  }

  // 2. Fetch active tournament
  const tournament = await db.tournament.findUnique({
    where: { id: tournamentId },
    select: { id: true, slug: true, deletedAt: true },
  });

  if (!tournament || tournament.deletedAt !== null) {
    throw new TournamentServiceError(
      "Tournament not found or already deleted",
      404,
      "TOURNAMENT_NOT_FOUND"
    );
  }

  const originalSlug = tournament.slug;
  const mutatedSlug = `${originalSlug}-deleted-${Date.now()}`;

  // 3. Mutate slug and mark deletedAt
  const updated = await db.tournament.update({
    where: { id: tournamentId },
    data: {
      deletedAt: new Date(),
      slug: mutatedSlug,
    },
    select: {
      id: true,
      slug: true,
      deletedAt: true,
    },
  });

  return {
    success: true,
    mutatedSlug: updated.slug,
    freedSlug: originalSlug,
  };
}

/**
 * Retrieves all tournaments managed by the authenticated organizer.
 */
export async function getOrganizerTournaments(userId: string) {
  return db.tournament.findMany({
    where: {
      deletedAt: null,
      staff: {
        some: {
          userId,
          isActive: true,
        },
      },
    },
    select: {
      id: true,
      slug: true,
      name: true,
      venue: true,
      status: true,
      format: true,
      pitchType: true,
      startDate: true,
      publicRegistrationOpen: true,
      createdAt: true,
      _count: {
        select: {
          teams: true,
          matches: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

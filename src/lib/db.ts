import { PrismaClient, Prisma } from "@prisma/client";

/**
 * ==============================================================================
 * CRITICAL PRISMA $extends SOFT-DELETE ARCHITECTURAL CONTRACT & LIMITATIONS
 * ==============================================================================
 *
 * 1. SCOPE OF AUTO-FILTER:
 *    The extension below automatically injects `deletedAt: null` into TOP-LEVEL:
 *    - `findFirst`, `findFirstOrThrow`
 *    - `findMany`
 *    - `count`
 *    - `findUnique`, `findUniqueOrThrow` (verifies returned record has deletedAt === null)
 *
 * 2. CRITICAL LIMITATION — WHERE $extends DOES NOT WORK:
 *    Prisma client extensions do NOT intercept or auto-filter:
 *    - Nested relations in `include` or `select`:
 *        ❌ BAD:  db.tournament.findUnique({ where: { slug }, include: { matches: true } })
 *                 --> matches will include soft-deleted rows!
 *        ✅ GOOD: db.tournament.findUnique({
 *                   where: { slug },
 *                   include: { matches: { where: { deletedAt: null } } }
 *                 })
 *    - Aggregations and group-by queries (`aggregate`, `groupBy`):
 *        ❌ BAD:  db.playerMatchStats.groupBy({ by: ["playerId"], _sum: { runs: true } })
 *                 --> aggregates soft-deleted stats and deleted matches!
 *        ✅ GOOD: db.playerMatchStats.groupBy({
 *                   by: ["playerId"],
 *                   where: { deletedAt: null, match: { deletedAt: null } },
 *                   _sum: { runs: true }
 *                 })
 *    - Raw SQL queries (`$queryRaw`, `$executeRaw`).
 *
 * 3. TOURNAMENT SLUG REUSE ON SOFT DELETE:
 *    When soft-deleting a Tournament, ALWAYS mutate its slug:
 *    `slug: `${currentSlug}-deleted-${Date.now()}`` and set `deletedAt: new Date()`
 *    so the human-readable slug can be reused by a new tournament.
 *
 * 4. CASCADE DELETE FORBIDDEN:
 *    NEVER hard-delete or cascade-delete `Tournament`, `Match`, or `PlayerMatchStats`.
 *    Narrow `deleteMany` operations on `MatchEvent` / `PlayerMatchStats` are permitted
 *    only for explicit undo/prune or isolated test/seed cleanup, with a match-scoped
 *    predicate and the lifecycle documented at the call site.
 * ==============================================================================
 */

export const SOFT_DELETE_MODELS = new Set<string>([
  "Player",
  "Club",
  "Tournament",
  "TournamentTeam",
  "Match",
  "PlayerMatchStats",
]);

const createPrismaClient = () => {
  const basePrisma = new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });

  return basePrisma.$extends({
    name: "khelaghor-soft-delete",
    query: {
      $allModels: {
        async findMany({ model, args, query }) {
          if (SOFT_DELETE_MODELS.has(model)) {
            const where = (args.where || {}) as Record<string, unknown>;
            if (where.deletedAt === undefined) {
              args.where = { ...where, deletedAt: null };
            }
          }
          return query(args);
        },
        async findFirst({ model, args, query }) {
          if (SOFT_DELETE_MODELS.has(model)) {
            const where = (args.where || {}) as Record<string, unknown>;
            if (where.deletedAt === undefined) {
              args.where = { ...where, deletedAt: null };
            }
          }
          return query(args);
        },
        async findFirstOrThrow({ model, args, query }) {
          if (SOFT_DELETE_MODELS.has(model)) {
            const where = (args.where || {}) as Record<string, unknown>;
            if (where.deletedAt === undefined) {
              args.where = { ...where, deletedAt: null };
            }
          }
          return query(args);
        },
        async count({ model, args, query }) {
          if (SOFT_DELETE_MODELS.has(model)) {
            const where = (args.where || {}) as Record<string, unknown>;
            if (where.deletedAt === undefined) {
              args.where = { ...where, deletedAt: null };
            }
          }
          return query(args);
        },
        async findUnique({ model, args, query }) {
          if (SOFT_DELETE_MODELS.has(model)) {
            const where = (args.where || {}) as Record<string, unknown>;
            if (where.deletedAt !== undefined) {
              return query(args);
            }
            const select = args.select as Record<string, unknown> | undefined;
            const injectedDeletedAt = Boolean(select && !select.deletedAt);
            const nextArgs = (injectedDeletedAt
              ? { ...args, select: { ...select, deletedAt: true } }
              : args) as typeof args;
            const record = (await query(nextArgs)) as Record<string, unknown> | null;
            if (record && record.deletedAt !== null && record.deletedAt !== undefined) {
              return null;
            }
            if (record && injectedDeletedAt) {
              const { deletedAt: _omitted, ...rest } = record;
              void _omitted;
              return rest;
            }
            return record;
          }
          return query(args);
        },
        async findUniqueOrThrow({ model, args, query }) {
          if (SOFT_DELETE_MODELS.has(model)) {
            const where = (args.where || {}) as Record<string, unknown>;
            if (where.deletedAt !== undefined) {
              return query(args);
            }
            const select = args.select as Record<string, unknown> | undefined;
            const injectedDeletedAt = Boolean(select && !select.deletedAt);
            const nextArgs = (injectedDeletedAt
              ? { ...args, select: { ...select, deletedAt: true } }
              : args) as typeof args;
            const record = (await query(nextArgs)) as Record<string, unknown> | null;
            if (record && record.deletedAt !== null && record.deletedAt !== undefined) {
              throw new Prisma.PrismaClientKnownRequestError(
                "An operation failed because it depends on one or more records that were required but not found",
                {
                  code: "P2025",
                  clientVersion: Prisma.prismaVersion.client,
                }
              );
            }
            if (record && injectedDeletedAt) {
              const { deletedAt: _omitted, ...rest } = record;
              void _omitted;
              return rest;
            }
            return record;
          }
          return query(args);
        },
      },
    },
  });
};

export type ExtendedPrismaClient = ReturnType<typeof createPrismaClient>;

declare const globalThis: {
  prismaGlobal?: ExtendedPrismaClient;
} & typeof global;

export const db: ExtendedPrismaClient =
  globalThis.prismaGlobal ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalThis.prismaGlobal = db;
}

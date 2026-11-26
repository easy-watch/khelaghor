import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const PROTECTED_SLUGS = new Set(["demo-cup-2026", "bijoy-dibosh-night-cup-2026"]);
const SEED_ORGANIZER_EMAILS = new Set(["organizer@khelaghor.test"]);

const VITEST_SLUG_PATTERNS: RegExp[] = [
  /^test-cup-2026-\d+/,
  /^bijoy-cup-smoke-\d+/,
  /^bijoy-cup-\d+/,
  /^shadhinota-cup-\d+/,
  /^bijoy-gold-\d+/,
  /^draft-tourn-\d+/,
  /^archived-dir-\d+/,
  /^completed-dir-\d+/,
  /^deleted-dir-\d+/,
  /^ctg-night-\d+/,
  /^raj-live-\d+/,
  /^world-cup-\d+/,
  /^tiny-\d+/,
  /^live-poll-\d+/,
  /^grishmokalin-.*-\d+/,
  /^winter-cup-\d+/,
  /^batch-sync-\d+/,
];

const VITEST_NAME_PATTERNS: RegExp[] = [
  /^গ্রীষ্মকালীন টুর্নামেন্ট \d{10,}/,
  /^টেস্ট নকআউট কাপ ২০২৬$/,
  /^(সংরক্ষিত টুর্নামেন্ট|সমাপ্ত কাপ ২০২৬|মুছে ফেলা টুর্নামেন্ট|চট্টগ্রাম নাইট কাপ|রাজশাহী লাইভ কাপ) dirtag-\d+/,
];

interface CandidateTournament {
  id: string;
  slug: string;
  name: string;
  status: string;
  deletedAt: Date | null;
  createdAt: Date;
  organizer: {
    email: string | null;
  };
  _count: {
    teams: number;
    matches: number;
  };
}

function getMatchReason(t: CandidateTournament): string | null {
  if (PROTECTED_SLUGS.has(t.slug)) {
    return null;
  }

  const email = (t.organizer.email ?? "").trim().toLowerCase();
  if (email.endsWith("@khelaghor.test") && !SEED_ORGANIZER_EMAILS.has(email)) {
    return "organizer_email:@khelaghor.test";
  }

  if (VITEST_SLUG_PATTERNS.some((re) => re.test(t.slug))) {
    return "vitest_slug_pattern";
  }

  if (VITEST_NAME_PATTERNS.some((re) => re.test(t.name))) {
    return "vitest_name_pattern";
  }

  return null;
}

function summarizeSlugPrefix(slug: string): string {
  const match = slug.match(/^([a-z-]+?)-\d{6,}/);
  return match ? `${match[1]}-*` : slug;
}

async function main() {
  const apply = process.argv.includes("--apply");
  const verbose = process.argv.includes("--verbose");

  const allTournaments = await prisma.tournament.findMany({
    select: {
      id: true,
      slug: true,
      name: true,
      status: true,
      deletedAt: true,
      createdAt: true,
      organizer: {
        select: {
          email: true,
        },
      },
      _count: {
        select: {
          teams: true,
          matches: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const matched: Array<CandidateTournament & { reason: string }> = [];
  let protectedCount = 0;

  for (const t of allTournaments) {
    const reason = getMatchReason(t);
    if (reason) {
      matched.push({ ...t, reason });
    } else {
      protectedCount += 1;
    }
  }

  console.log(
    `\n[cleanup-test-tournaments] Mode: ${apply ? "APPLY (DELETE)" : "DRY-RUN (no changes)"}`
  );
  console.log(
    `Scanned ${allTournaments.length} tournament(s): ${matched.length} Vitest artifact(s) matched, ${protectedCount} real/protected tournament(s) untouched.\n`
  );

  if (matched.length === 0) {
    console.log("No leftover Vitest artifact tournaments found.");
    return;
  }

  // Group summary by slug prefix
  const byPrefix = new Map<string, number>();
  for (const t of matched) {
    const key = summarizeSlugPrefix(t.slug);
    byPrefix.set(key, (byPrefix.get(key) ?? 0) + 1);
  }

  console.log("Matched patterns summary:");
  const sortedPrefixes = [...byPrefix.entries()].sort((a, b) => b[1] - a[1]);
  for (const [prefix, count] of sortedPrefixes.slice(0, 20)) {
    console.log(`  - ${prefix}: ${count}`);
  }
  if (sortedPrefixes.length > 20) {
    console.log(`  ... and ${sortedPrefixes.length - 20} more pattern groups`);
  }

  const previewLimit = verbose ? matched.length : 25;
  console.log(`\nSample matched tournaments (showing ${Math.min(previewLimit, matched.length)} of ${matched.length}):`);
  for (const t of matched.slice(0, previewLimit)) {
    console.log(
      `- [${t.status}${t.deletedAt ? "/DELETED" : ""}] ${t.slug} | "${t.name}" | org=${t.organizer.email} | teams=${t._count.teams} matches=${t._count.matches} | reason=${t.reason}`
    );
  }
  if (matched.length > previewLimit) {
    console.log(`... ${matched.length - previewLimit} more (pass --verbose to print all).`);
  }

  if (!apply) {
    console.log(
      "\nDry-run complete. Re-run with `--apply` to permanently delete these Vitest artifact tournaments."
    );
    return;
  }

  const BATCH_SIZE = 100;
  let deletedCount = 0;

  for (let i = 0; i < matched.length; i += BATCH_SIZE) {
    const batchIds = matched.slice(i, i + BATCH_SIZE).map((t) => t.id);

    await prisma.$transaction(async (tx) => {
      const matches = await tx.match.findMany({
        where: { tournamentId: { in: batchIds } },
        select: { id: true },
      });
      const matchIds = matches.map((m) => m.id);

      await tx.analyticsEvent.deleteMany({
        where: { tournamentId: { in: batchIds } },
      });

      if (matchIds.length > 0) {
        await tx.playerMatchStats.deleteMany({
          where: { matchId: { in: matchIds } },
        });
        await tx.matchEvent.deleteMany({
          where: { matchId: { in: matchIds } },
        });
        await tx.inningsSummary.deleteMany({
          where: { matchId: { in: matchIds } },
        });
        await tx.matchLineup.deleteMany({
          where: { matchId: { in: matchIds } },
        });
        await tx.match.deleteMany({
          where: { id: { in: matchIds } },
        });
      }

      await tx.squadMember.deleteMany({
        where: { tournamentId: { in: batchIds } },
      });
      await tx.tournamentTeam.deleteMany({
        where: { tournamentId: { in: batchIds } },
      });
      await tx.tournamentStaff.deleteMany({
        where: { tournamentId: { in: batchIds } },
      });
      await tx.tournament.deleteMany({
        where: { id: { in: batchIds } },
      });
    });

    deletedCount += batchIds.length;
    console.log(`Deleted batch ${deletedCount}/${matched.length}...`);
  }

  console.log(`\n✅ Deleted ${deletedCount} Vitest artifact tournament(s).`);
}

main()
  .catch((err) => {
    console.error("❌ Cleanup script failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

import { db } from "@/lib/db";
import crypto from "crypto";

const BANGLA_TO_ENG_DIGITS: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

/**
 * Common Bengali cricket tournament terms transliterated for clean URL slugs.
 */
const BANGLA_WORD_MAP: Record<string, string> = {
  বিজয়: "bijoy",
  দিবস: "dibosh",
  নাইট: "night",
  শর্ট: "short",
  পিচ: "pitch",
  ফুল: "full",
  ক্রিকেট: "cricket",
  টুর্নামেন্ট: "tournament",
  কাপ: "cup",
  নকআউট: "knockout",
  প্রিমিয়ার: "premier",
  লীগ: "league",
  লিগ: "league",
  চ্যাম্পিয়নশিপ: "championship",
  মিরপুর: "mirpur",
  ধানমন্ডি: "dhanmondi",
  উত্তরা: "uttara",
  গুলশান: "gulshan",
  মতিঝিল: "motijheel",
  ঢাকা: "dhaka",
};

/**
 * Converts a tournament title into a clean, URL-safe ASCII slug candidate.
 */
export function slugifyTitle(title: string): string {
  let cleaned = title.trim().toLowerCase();

  // Replace Bengali digits with ASCII digits
  for (const [bn, en] of Object.entries(BANGLA_TO_ENG_DIGITS)) {
    cleaned = cleaned.replaceAll(bn, en);
  }

  // Replace common Bengali words with phonetic Latin equivalents
  for (const [bnWord, enWord] of Object.entries(BANGLA_WORD_MAP)) {
    cleaned = cleaned.replaceAll(bnWord, enWord);
  }

  // Convert to hyphenated ascii
  let slug = cleaned
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  // If title was entirely untransliterated non-ASCII or too short, generate clean default
  if (!slug || slug.length < 3) {
    const randomSuffix = crypto.randomBytes(3).toString("hex");
    slug = `tournament-${new Date().getFullYear()}-${randomSuffix}`;
  }

  return slug;
}

/**
 * Generates an unconditionally unique tournament slug against the database.
 * If a soft-deleted tournament previously owned the slug, the slug was mutated on soft-delete,
 * freeing the clean slug for the new tournament.
 */
export async function generateUniqueTournamentSlug(
  title: string,
  customSlug?: string | null
): Promise<string> {
  const baseSlug = customSlug ? slugifyTitle(customSlug) : slugifyTitle(title);

  let candidate = baseSlug;
  let counter = 1;

  while (true) {
    // Check if an active (non-soft-deleted) tournament already has this slug
    const existing = await db.tournament.findUnique({
      where: { slug: candidate },
      select: { id: true, deletedAt: true },
    });

    if (!existing || existing.deletedAt !== null) {
      return candidate;
    }

    counter++;
    candidate = `${baseSlug}-${counter}`;
  }
}

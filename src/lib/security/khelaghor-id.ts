/**
 * Khelaghor ID Generator & Validator (Typable Identity with Typo-Catching Check Character).
 *
 * Pattern: "KG-{seqNo}{checkChar}", e.g., "KG-1042K"
 *
 * Check Character Design:
 * - Uses 23 unambiguous uppercase letters (excluding 'I', 'O', and 'Q' to avoid confusion with '1' and '0').
 * - Uses prime modulus 23 with multiplier 7 and offset 6:
 *   Because 23 is prime and gcd(10, 23) = 1, gcd(9, 23) = 1, gcd(7, 23) = 1,
 *   this catches 100% of single-digit typos and 100% of adjacent digit transpositions.
 * - For seqNo 1042, produces 'K' -> "KG-1042K".
 *
 * NOTE: Khelaghor ID is designed for human usability, paper scoresheets, and mobile typing —
 * NOT cryptographic secrecy. Real privacy is enforced via isPublic, isMinor, and rate limits.
 */

export const KHELAGHOR_ID_PREFIX = "KG-";

// 23 unambiguous uppercase characters (omits I, O, and Q — prime length 23)
export const CHECK_ALPHABET = "ABCDEFGHJKLMNPRSTUVWXYZ";
const MODULUS = CHECK_ALPHABET.length; // 23 (prime)
const MULTIPLIER = 7; // Coprime to 23
const OFFSET = 6; // Preserves KG-1042K

/**
 * Computes the single check character for a given positive integer sequence number.
 */
export function computeCheckChar(seqNo: number): string {
  if (!Number.isInteger(seqNo) || seqNo < 1) {
    throw new Error(`Sequence number must be a positive integer, received: ${seqNo}`);
  }
  const index = (seqNo * MULTIPLIER + OFFSET) % MODULUS;
  return CHECK_ALPHABET[index];
}

/**
 * Generates a full typable Khelaghor ID from a database sequence number.
 * Example: generateKhelaghorId(1042) -> "KG-1042K"
 */
export function generateKhelaghorId(seqNo: number): string {
  const checkChar = computeCheckChar(seqNo);
  return `${KHELAGHOR_ID_PREFIX}${seqNo}${checkChar}`;
}

/**
 * Parses and validates a Khelaghor ID.
 * Returns { seqNo, checkChar } if valid, or null if malformed or check character mismatch.
 * Case-insensitive (e.g. "kg-1042k" parses cleanly).
 */
export function parseKhelaghorId(
  id: string | null | undefined
): { seqNo: number; checkChar: string } | null {
  if (!id || typeof id !== "string") {
    return null;
  }

  const clean = id.trim().toUpperCase();
  const match = clean.match(/^KG-([1-9]\d*)([A-HJ-NPR-Z])$/);
  if (!match) {
    return null;
  }

  const seqNo = parseInt(match[1], 10);
  const checkChar = match[2];

  if (!Number.isSafeInteger(seqNo) || seqNo < 1) {
    return null;
  }

  const expectedCheckChar = computeCheckChar(seqNo);
  if (checkChar !== expectedCheckChar) {
    return null;
  }

  return { seqNo, checkChar };
}

/**
 * Checks whether a given string is a valid Khelaghor ID with matching check character.
 */
export function validateKhelaghorId(id: string | null | undefined): boolean {
  return parseKhelaghorId(id) !== null;
}

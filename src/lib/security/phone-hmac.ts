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
 * Normalizes any Bangladeshi phone number input into standard E.164 format:
 * `+8801XXXXXXXXX` (14 characters total).
 *
 * Handles:
 * - Bengali numerals: ০১৭১২৩৪৫৬৭৮
 * - Local prefix: 01712345678
 * - Country code without plus: 8801712345678
 * - Country code with plus: +8801712345678
 * - Dashes, spaces, and formatting: 01712-345 678
 */
export function normalizePhone(rawPhone: string): string {
  if (!rawPhone || typeof rawPhone !== "string") {
    throw new Error("Phone number must be a non-empty string");
  }

  // Convert Bengali digits to ASCII
  let cleaned = rawPhone.replace(/[০-৯]/g, (digit) => BANGLA_TO_ENG_DIGITS[digit] || digit);

  // Strip all non-digit and non-plus characters
  cleaned = cleaned.replace(/[^\d+]/g, "");

  // If starts with +, remove for standard digit processing
  if (cleaned.startsWith("+")) {
    cleaned = cleaned.slice(1);
  }

  // Standardize to 8801XXXXXXXXX
  if (cleaned.startsWith("8801")) {
    // Already has 88 prefix
  } else if (cleaned.startsWith("01")) {
    cleaned = "88" + cleaned;
  } else if (cleaned.startsWith("1") && cleaned.length === 10) {
    cleaned = "880" + cleaned;
  } else {
    throw new Error(
      `Invalid Bangladeshi phone format: '${rawPhone}'. Must be a valid 11-digit mobile number.`
    );
  }

  const normalized = `+${cleaned}`;

  // Bangladeshi operator validation: +880 1[3-9] followed by 8 digits
  const bdMobileRegex = /^\+8801[3-9]\d{8}$/;
  if (!bdMobileRegex.test(normalized)) {
    throw new Error(
      `Invalid Bangladeshi mobile number: '${rawPhone}' (normalized to '${normalized}'). Operator code must be 013-019.`
    );
  }

  return normalized;
}

/**
 * Computes HMAC-SHA256 hash of a normalized Bangladeshi phone number.
 * NEVER hash phone numbers with plain SHA-256 (vulnerable to offline rainbow tables).
 */
export function hashPhoneHmac(rawPhone: string, secret?: string): string {
  const hmacSecret = secret || process.env.PHONE_HMAC_SECRET;
  if (!hmacSecret) {
    throw new Error("PHONE_HMAC_SECRET is required to compute phone HMAC");
  }

  const normalized = normalizePhone(rawPhone);
  return crypto.createHmac("sha256", hmacSecret).update(normalized).digest("hex");
}

/**
 * Timing-safe HMAC verification to prevent side-channel timing attacks.
 */
export function verifyPhoneHmac(rawPhone: string, expectedHmac: string, secret?: string): boolean {
  try {
    const computed = hashPhoneHmac(rawPhone, secret);
    const computedBuffer = Buffer.from(computed, "hex");
    const expectedBuffer = Buffer.from(expectedHmac, "hex");

    if (computedBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(computedBuffer, expectedBuffer);
  } catch {
    return false;
  }
}

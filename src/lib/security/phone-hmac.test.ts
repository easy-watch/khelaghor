import { describe, it, expect } from "vitest";
import {
  normalizePhone,
  hashPhoneHmac,
  verifyPhoneHmac,
} from "./phone-hmac";

describe("phone-hmac security helper", () => {
  const TEST_SECRET = "test-secret-key-32-bytes-long-for-hmac";

  describe("normalizePhone", () => {
    it("normalizes standard 11-digit local format (017...)", () => {
      expect(normalizePhone("01712345678")).toBe("+8801712345678");
      expect(normalizePhone("01812345678")).toBe("+8801812345678");
      expect(normalizePhone("01912345678")).toBe("+8801912345678");
    });

    it("normalizes international formats (+880... and 880...)", () => {
      expect(normalizePhone("+8801712345678")).toBe("+8801712345678");
      expect(normalizePhone("8801712345678")).toBe("+8801712345678");
    });

    it("normalizes 10-digit number without leading zero (17...)", () => {
      expect(normalizePhone("1712345678")).toBe("+8801712345678");
    });

    it("handles Bengali digits seamlessly (০১৭১২৩৪৫৬৭৮)", () => {
      expect(normalizePhone("০১৭১২৩৪৫৬৭৮")).toBe("+8801712345678");
      expect(normalizePhone("+৮৮০১৮১২৩৪৫৬৭৮")).toBe("+8801812345678");
    });

    it("strips dashes, spaces, and formatting characters", () => {
      expect(normalizePhone("01712-345 678")).toBe("+8801712345678");
      expect(normalizePhone("+880 (1712) 345-678")).toBe("+8801712345678");
    });

    it("rejects invalid Bangladeshi operator codes", () => {
      // 010, 011, 012 are invalid in Bangladesh (only 013-019 exist)
      expect(() => normalizePhone("01012345678")).toThrowError(
        /Invalid Bangladeshi mobile number/
      );
      expect(() => normalizePhone("01212345678")).toThrowError(
        /Invalid Bangladeshi mobile number/
      );
    });

    it("rejects invalid length or empty input", () => {
      expect(() => normalizePhone("")).toThrow();
      expect(() => normalizePhone("12345")).toThrow();
    });
  });

  describe("hashPhoneHmac & verifyPhoneHmac", () => {
    it("hashes phone consistently with secret", () => {
      const hash1 = hashPhoneHmac("01712345678", TEST_SECRET);
      const hash2 = hashPhoneHmac("+8801712345678", TEST_SECRET);
      const hash3 = hashPhoneHmac("০১৭১২৩৪৫৬৭৮", TEST_SECRET);

      expect(hash1).toBe(hash2);
      expect(hash2).toBe(hash3);
      expect(hash1).toHaveLength(64); // SHA-256 hex digest
    });

    it("uses process.env.PHONE_HMAC_SECRET when secret is not passed explicitly", () => {
      const original = process.env.PHONE_HMAC_SECRET;
      process.env.PHONE_HMAC_SECRET = TEST_SECRET;
      try {
        const hash = hashPhoneHmac("01712345678");
        expect(hash).toBe(hashPhoneHmac("01712345678", TEST_SECRET));
      } finally {
        process.env.PHONE_HMAC_SECRET = original;
      }
    });

    it("throws when secret is missing", () => {
      const original = process.env.PHONE_HMAC_SECRET;
      delete process.env.PHONE_HMAC_SECRET;
      try {
        expect(() => hashPhoneHmac("01712345678")).toThrowError(
          /PHONE_HMAC_SECRET is required/
        );
      } finally {
        process.env.PHONE_HMAC_SECRET = original;
      }
    });

    it("verifies matching phone and HMAC correctly", () => {
      const hash = hashPhoneHmac("01812345678", TEST_SECRET);
      expect(verifyPhoneHmac("01812345678", hash, TEST_SECRET)).toBe(true);
      expect(verifyPhoneHmac("01899999999", hash, TEST_SECRET)).toBe(false);
    });
  });
});

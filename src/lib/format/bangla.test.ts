import { describe, it, expect } from "vitest";
import {
  toBengaliDigits,
  formatBanglaDate,
  formatBanglaTime,
  formatBanglaDateTime,
  formatWinMargin,
  DHAKA_TIMEZONE,
} from "./bangla";

describe("Bangla Formatter Utilities", () => {
  describe("toBengaliDigits", () => {
    it("converts single digits correctly", () => {
      expect(toBengaliDigits(0)).toBe("০");
      expect(toBengaliDigits(5)).toBe("৫");
      expect(toBengaliDigits(9)).toBe("৯");
    });

    it("converts multi-digit numbers correctly", () => {
      expect(toBengaliDigits(1234567890)).toBe("১২৩৪৫৬৭৮৯০");
      expect(toBengaliDigits(2026)).toBe("২০২৬");
    });

    it("converts cricket scores, overs, and ratios with punctuation", () => {
      expect(toBengaliDigits("184/5")).toBe("১৮৪/৫");
      expect(toBengaliDigits("7.2")).toBe("৭.২");
      expect(toBengaliDigits("RR: 8.45")).toBe("RR: ৮.৪৫");
    });

    it("handles null and undefined gracefully", () => {
      expect(toBengaliDigits(null)).toBe("");
      expect(toBengaliDigits(undefined)).toBe("");
    });
  });

  describe("Asia/Dhaka Date & Time Formatters", () => {
    it("exports DHAKA_TIMEZONE as Asia/Dhaka", () => {
      expect(DHAKA_TIMEZONE).toBe("Asia/Dhaka");
    });

    it("formats dates in Bengali with Dhaka timezone", () => {
      // 2026-11-24T06:00:00Z is 12:00 PM in Dhaka (UTC+6)
      const testDate = new Date("2026-11-24T06:00:00Z");
      const formattedDate = formatBanglaDate(testDate);
      expect(formattedDate).toContain("নভেম্বর");
      expect(formattedDate).toContain("২০২৬");
      expect(formattedDate).toContain("২৪");
    });

    it("formats times in Bengali with Dhaka timezone", () => {
      // 2026-11-24T06:00:00Z -> 12:00 PM in Dhaka
      const testDate = new Date("2026-11-24T06:00:00Z");
      const formattedTime = formatBanglaTime(testDate);
      expect(formattedTime).toContain("১২");
    });

    it("formats combined date-time strings", () => {
      const testDate = new Date("2026-11-24T06:00:00Z");
      const formattedDateTime = formatBanglaDateTime(testDate);
      expect(formattedDateTime).toContain("নভেম্বর");
      expect(formattedDateTime).toContain("২০২৬");
    });

    it("handles invalid dates gracefully", () => {
      expect(formatBanglaDate("invalid-date")).toBe("");
      expect(formatBanglaTime("invalid-date")).toBe("");
      expect(formatBanglaDateTime("invalid-date")).toBe("");
    });
  });

  describe("formatWinMargin", () => {
    it("formats BY_RUNS with winner and margin", () => {
      expect(
        formatWinMargin({
          type: "BY_RUNS",
          winnerName: "উত্তরা রাইডার্স",
          margin: 15,
        })
      ).toBe("উত্তরা রাইডার্স ১৫ রানে জয়ী");
    });

    it("formats BY_WICKETS with winner and margin", () => {
      expect(
        formatWinMargin({
          type: "BY_WICKETS",
          winnerName: "ধানমন্ডি কিংস",
          margin: 4,
        })
      ).toBe("ধানমন্ডি কিংস ৪ উইকেটে জয়ী");
    });

    it("formats SUPER_OVER with winner", () => {
      expect(
        formatWinMargin({
          type: "SUPER_OVER",
          winnerName: "মিরপুর টাইগার্স",
        })
      ).toBe("মিরপুর টাইগার্স সুপার ওভারে জয়ী");
    });

    it("formats WALKOVER with winner", () => {
      expect(
        formatWinMargin({
          type: "WALKOVER",
          winnerName: "গুলশান একাদশ",
        })
      ).toBe("গুলশান একাদশ ওয়াকওভারে জয়ী");
    });

    it("formats TIE", () => {
      expect(formatWinMargin({ type: "TIE" })).toBe("ম্যাচ টাই");
    });

    it("formats NO_RESULT and ABANDONED", () => {
      expect(formatWinMargin({ type: "NO_RESULT" })).toBe("ফলাফলহীন");
      expect(formatWinMargin({ type: "ABANDONED" })).toBe("ম্যাচ পরিত্যক্ত");
    });
  });
});

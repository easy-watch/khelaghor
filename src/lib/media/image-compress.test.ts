import { describe, it, expect } from "vitest";
import {
  formatByteSize,
  calculateSizeReductionPercent,
  validateRawImageFile,
  calculateDefaultSquareCrop,
} from "./image-compress";

describe("Task 5.2: Client-Side Image Compression & Utility Helpers", () => {
  describe("1. formatByteSize", () => {
    it("formats 0 or negative bytes to Bengali digits", () => {
      expect(formatByteSize(0)).toBe("০ B");
      expect(formatByteSize(-50)).toBe("০ B");
    });

    it("formats small byte sizes (< 1024 B)", () => {
      expect(formatByteSize(512)).toBe("৫১২ B");
    });

    it("formats kilobyte sizes in Bengali", () => {
      expect(formatByteSize(1024)).toBe("১ KB");
      expect(formatByteSize(95 * 1024)).toBe("৯৫ KB");
      expect(formatByteSize(120 * 1024)).toBe("১২০ KB");
    });

    it("formats megabyte sizes in Bengali with 1 decimal place", () => {
      expect(formatByteSize(1024 * 1024)).toBe("১.০ MB");
      expect(formatByteSize(3.5 * 1024 * 1024)).toBe("৩.৫ MB");
      expect(formatByteSize(5 * 1024 * 1024)).toBe("৫.০ MB");
    });
  });

  describe("2. calculateSizeReductionPercent", () => {
    it("calculates reduction percentage correctly", () => {
      // 5 MB down to 100 KB: ~98% reduction
      const orig = 5 * 1024 * 1024;
      const compressed = 100 * 1024;
      const pct = calculateSizeReductionPercent(orig, compressed);
      expect(pct).toBe(98);
    });

    it("returns 0 if compressed size is greater than or equal to original", () => {
      expect(calculateSizeReductionPercent(100, 100)).toBe(0);
      expect(calculateSizeReductionPercent(100, 150)).toBe(0);
      expect(calculateSizeReductionPercent(0, 50)).toBe(0);
    });

    it("calculates modest 25% reduction", () => {
      expect(calculateSizeReductionPercent(1000, 750)).toBe(25);
    });
  });

  describe("3. validateRawImageFile", () => {
    it("accepts valid image/webp, image/jpeg, and image/png files within 5 MB", () => {
      expect(
        validateRawImageFile({ type: "image/webp", size: 100 * 1024 })
      ).toEqual({ valid: true });

      expect(
        validateRawImageFile({ type: "image/jpeg", size: 3.5 * 1024 * 1024 })
      ).toEqual({ valid: true });

      expect(
        validateRawImageFile({ type: "IMAGE/PNG", size: 2 * 1024 * 1024 })
      ).toEqual({ valid: true });
    });

    it("rejects unsupported MIME types", () => {
      const resGif = validateRawImageFile({ type: "image/gif", size: 50 * 1024 });
      expect(resGif.valid).toBe(false);
      expect(resGif.error).toContain("WebP, JPEG বা PNG");

      const resPdf = validateRawImageFile({
        type: "application/pdf",
        size: 50 * 1024,
      });
      expect(resPdf.valid).toBe(false);

      const resSvg = validateRawImageFile({ type: "image/svg+xml", size: 50 * 1024 });
      expect(resSvg.valid).toBe(false);
    });

    it("rejects files larger than 5 MB", () => {
      const oversized = 5 * 1024 * 1024 + 1;
      const res = validateRawImageFile({ type: "image/jpeg", size: oversized });
      expect(res.valid).toBe(false);
      expect(res.error).toContain("সর্বোচ্চ ৫ MB");
    });
  });

  describe("4. calculateDefaultSquareCrop", () => {
    it("calculates centered square crop for landscape photo", () => {
      // 1920 x 1080 -> 1080 x 1080 centered
      const crop = calculateDefaultSquareCrop(1920, 1080);
      expect(crop.width).toBe(1080);
      expect(crop.height).toBe(1080);
      expect(crop.y).toBe(0);
      expect(crop.x).toBe((1920 - 1080) / 2); // 420
    });

    it("calculates centered square crop for portrait photo", () => {
      // 1080 x 1920 -> 1080 x 1080 centered
      const crop = calculateDefaultSquareCrop(1080, 1920);
      expect(crop.width).toBe(1080);
      expect(crop.height).toBe(1080);
      expect(crop.x).toBe(0);
      expect(crop.y).toBe((1920 - 1080) / 2); // 420
    });

    it("calculates exact bounds for already square photo", () => {
      const crop = calculateDefaultSquareCrop(800, 800);
      expect(crop.width).toBe(800);
      expect(crop.height).toBe(800);
      expect(crop.x).toBe(0);
      expect(crop.y).toBe(0);
    });
  });
});

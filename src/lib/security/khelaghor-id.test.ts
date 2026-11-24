import { describe, it, expect } from "vitest";
import {
  generateKhelaghorId,
  validateKhelaghorId,
  parseKhelaghorId,
  computeCheckChar,
} from "./khelaghor-id";

describe("khelaghor-id generator and validator", () => {
  it("generates exactly KG-1042K for sequence number 1042 (interview-locked sample)", () => {
    const id = generateKhelaghorId(1042);
    expect(id).toBe("KG-1042K");
    expect(computeCheckChar(1042)).toBe("K");
  });

  it("validates valid IDs accurately", () => {
    expect(validateKhelaghorId("KG-1042K")).toBe(true);
    expect(validateKhelaghorId("kg-1042k")).toBe(true); // Case-insensitive
    expect(validateKhelaghorId("  KG-1042K  ")).toBe(true); // Trims whitespace
  });

  it("parses valid IDs into sequence number and check character", () => {
    const parsed = parseKhelaghorId("KG-1042K");
    expect(parsed).toEqual({ seqNo: 1042, checkChar: "K" });
  });

  it("rejects typos, transposition, and wrong check characters", () => {
    expect(validateKhelaghorId("KG-1042A")).toBe(false);
    expect(validateKhelaghorId("KG-1042L")).toBe(false);
    expect(validateKhelaghorId("KG-1043K")).toBe(false); // Wrong check char for 1043
    expect(validateKhelaghorId("KG-1024K")).toBe(false); // Transposition typo
  });

  it("rejects invalid formats, empty inputs, or characters outside alphabet", () => {
    expect(validateKhelaghorId("")).toBe(false);
    expect(validateKhelaghorId(null)).toBe(false);
    expect(validateKhelaghorId("1042K")).toBe(false);
    expect(validateKhelaghorId("KG-0A")).toBe(false);
    expect(validateKhelaghorId("KG-10421")).toBe(false); // Digit instead of letter
    expect(validateKhelaghorId("KG-1042I")).toBe(false); // 'I' is excluded from alphabet
    expect(validateKhelaghorId("KG-1042O")).toBe(false); // 'O' is excluded from alphabet
  });

  it("disperses check characters across consecutive sequence numbers", () => {
    const ids = [1, 2, 3, 4, 5].map((n) => generateKhelaghorId(n));
    // Check characters should vary
    const chars = ids.map((id) => id.slice(-1));
    const uniqueChars = new Set(chars);
    expect(uniqueChars.size).toBe(5);
  });
});

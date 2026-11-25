import { describe, it, expect } from "vitest";
import {
  CHECK_ALPHABET,
  generateKhelaghorId,
  validateKhelaghorId,
  parseKhelaghorId,
  computeCheckChar,
} from "./khelaghor-id";

describe("khelaghor-id generator and validator (prime mod 23)", () => {
  it("uses a 23-character prime alphabet omitting I, O, and Q", () => {
    expect(CHECK_ALPHABET.length).toBe(23);
    expect(CHECK_ALPHABET).not.toContain("I");
    expect(CHECK_ALPHABET).not.toContain("O");
    expect(CHECK_ALPHABET).not.toContain("Q");
  });

  it("generates exactly KG-1042K for sequence number 1042 (interview-locked sample)", () => {
    const id = generateKhelaghorId(1042);
    expect(id).toBe("KG-1042K");
    expect(computeCheckChar(1042)).toBe("K");
  });

  it("validates valid IDs accurately", () => {
    expect(validateKhelaghorId("KG-1042K")).toBe(true);
    expect(validateKhelaghorId("kg-1042k")).toBe(true); // Case-insensitive
    expect(validateKhelaghorId("  KG-1042K  ")).toBe(true); // Trims whitespace
    for (let n = 1; n <= 300; n++) {
      expect(validateKhelaghorId(generateKhelaghorId(n))).toBe(true);
    }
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
    // Specifically catches 19 <-> 91 and 28 <-> 82 (which previously collided under mod 24)
    expect(computeCheckChar(19)).not.toBe(computeCheckChar(91));
    expect(computeCheckChar(28)).not.toBe(computeCheckChar(82));
  });

  it("catches 100% of single-digit substitutions across sequence numbers", () => {
    for (let n = 1; n <= 500; n++) {
      const check = computeCheckChar(n);
      const digits = String(n).split("");
      for (let pos = 0; pos < digits.length; pos++) {
        for (let d = 0; d <= 9; d++) {
          if (String(d) === digits[pos]) continue;
          if (pos === 0 && d === 0) continue;
          const mutated = [...digits];
          mutated[pos] = String(d);
          const mutatedId = `KG-${mutated.join("")}${check}`;
          expect(validateKhelaghorId(mutatedId)).toBe(false);
        }
      }
    }
  });

  it("catches 100% of adjacent digit transpositions across sequence numbers", () => {
    for (let n = 10; n <= 1500; n++) {
      const check = computeCheckChar(n);
      const digits = String(n).split("");
      for (let pos = 0; pos < digits.length - 1; pos++) {
        if (digits[pos] === digits[pos + 1]) continue;
        const swapped = [...digits];
        [swapped[pos], swapped[pos + 1]] = [swapped[pos + 1], swapped[pos]];
        const swappedStr = swapped.join("");
        if (swappedStr.startsWith("0")) continue;
        expect(validateKhelaghorId(`KG-${swappedStr}${check}`)).toBe(false);
      }
    }
  });

  it("rejects invalid formats, leading zeros, or characters outside alphabet", () => {
    expect(validateKhelaghorId("")).toBe(false);
    expect(validateKhelaghorId(null)).toBe(false);
    expect(validateKhelaghorId("1042K")).toBe(false);
    expect(validateKhelaghorId("KG-0A")).toBe(false);
    expect(validateKhelaghorId("KG-01042K")).toBe(false); // Leading zero
    expect(validateKhelaghorId("KG-10421")).toBe(false); // Digit instead of letter
    expect(validateKhelaghorId("KG-1042I")).toBe(false); // 'I' is excluded
    expect(validateKhelaghorId("KG-1042O")).toBe(false); // 'O' is excluded
    expect(validateKhelaghorId("KG-1042Q")).toBe(false); // 'Q' is excluded
  });

  it("disperses check characters across consecutive sequence numbers", () => {
    const ids = Array.from({ length: 23 }, (_, i) => generateKhelaghorId(i + 1));
    const chars = ids.map((id) => id.slice(-1));
    expect(new Set(chars).size).toBe(23);
  });
});

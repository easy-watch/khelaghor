import { describe, it, expect } from "vitest";
import { bn } from "./bn";
import { en } from "./en";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_NAME,
  formatDigits,
  formatLocalizedDate,
  formatOvers,
  formatWinMarginLocalized,
  getDictionary,
  isValidLocale,
} from "./config";

function collectLeafEntries(
  obj: Record<string, unknown>,
  prefix = ""
): Array<{ path: string; type: string; value: unknown }> {
  const entries: Array<{ path: string; type: string; value: unknown }> = [];
  for (const key of Object.keys(obj)) {
    const fullPath = prefix ? `${prefix}.${key}` : key;
    const val = obj[key];
    if (val !== null && typeof val === "object" && !Array.isArray(val)) {
      entries.push(...collectLeafEntries(val as Record<string, unknown>, fullPath));
    } else {
      entries.push({ path: fullPath, type: typeof val, value: val });
    }
  }
  return entries;
}

describe("Bilingual i18n Core (bn & en)", () => {
  it("has 100% key parity and matching value types between bn and en", () => {
    const bnEntries = collectLeafEntries(bn as unknown as Record<string, unknown>);
    const enEntries = collectLeafEntries(en as unknown as Record<string, unknown>);

    const bnMap = new Map(bnEntries.map((e) => [e.path, e]));
    const enMap = new Map(enEntries.map((e) => [e.path, e]));

    expect(enEntries.length).toBe(bnEntries.length);

    for (const [path, bnEntry] of bnMap) {
      const enEntry = enMap.get(path);
      expect(enEntry, `Missing key in en.ts: ${path}`).toBeDefined();
      expect(enEntry?.type, `Type mismatch at ${path}`).toBe(bnEntry.type);

      if (bnEntry.type === "string") {
        expect((bnEntry.value as string).trim().length, `Empty bn string at ${path}`).toBeGreaterThan(0);
        expect((enEntry?.value as string).trim().length, `Empty en string at ${path}`).toBeGreaterThan(0);
      }
    }
  });

  it("resolves locale config and dictionaries safely", () => {
    expect(DEFAULT_LOCALE).toBe("bn");
    expect(LOCALE_COOKIE_NAME).toBe("khelaghor_locale");
    expect(isValidLocale("bn")).toBe(true);
    expect(isValidLocale("en")).toBe(true);
    expect(isValidLocale("fr")).toBe(false);
    expect(isValidLocale(undefined)).toBe(false);

    expect(getDictionary("bn").app.name).toBe("খেলাঘর");
    expect(getDictionary("en").app.name).toBe("Khelaghor");
  });

  it("formats digits correctly for both bn and en locales", () => {
    expect(formatDigits(2026, "bn")).toBe("২০২৬");
    expect(formatDigits(2026, "en")).toBe("2026");
    expect(formatDigits("৭.২", "en")).toBe("7.2");
    expect(formatDigits("7.2", "bn")).toBe("৭.২");
    expect(formatDigits(null, "en")).toBe("");
  });

  it("formats dates in Asia/Dhaka timezone for both bn and en locales", () => {
    const sampleDate = "2026-11-27T04:00:00.000Z";
    const bnDate = formatLocalizedDate(sampleDate, "bn");
    const enDate = formatLocalizedDate(sampleDate, "en");

    expect(bnDate).toContain("২০২৬");
    expect(enDate).toContain("2026");
    expect(enDate).toContain("November");
    expect(enDate).toContain("27");
  });

  it("formats overs and win margins for both bn and en locales", () => {
    expect(formatOvers("7.2", "bn")).toBe("৭.২ ওভার");
    expect(formatOvers("7.2", "en")).toBe("7.2 ov");

    expect(
      formatWinMarginLocalized({ type: "BY_RUNS", winnerName: "Mirpur", margin: 12 }, "en")
    ).toBe("Mirpur won by 12 runs");
    expect(
      formatWinMarginLocalized({ type: "BY_RUNS", winnerName: "মিরপুর", margin: 12 }, "bn")
    ).toBe("মিরপুর ১২ রানে জয়ী");
  });
});

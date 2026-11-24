import { bn } from "@/lib/i18n/bn";

/**
 * Standard Bengali digits lookup (0 -> ০, 9 -> ৯).
 */
const BENGALI_DIGITS: readonly string[] = [
  "০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯",
];

export const DHAKA_TIMEZONE = "Asia/Dhaka";

/**
 * Convert any string or number containing ASCII digits (0-9) to Bengali digits (০-৯).
 * Non-digit characters (punctuation, decimals, spaces) are preserved.
 *
 * @example
 * toBengaliDigits(42) // "৪২"
 * toBengaliDigits("7.2 overs") // "৭.২ overs"
 * toBengaliDigits("Score: 184/5 (19.4 ov)") // "Score: ১৮৪/৫ (১৯.৪ ov)"
 */
export function toBengaliDigits(input: number | string | null | undefined): string {
  if (input === null || input === undefined) return "";
  return String(input).replace(/[0-9]/g, (digit) => BENGALI_DIGITS[Number(digit)]);
}

/**
 * Normalizes Bengali digits (০-৯) to ASCII digits (0-9).
 * Preserves punctuation, decimals, and non-digit characters.
 */
export function fromBengaliDigits(input: number | string | null | undefined): string {
  if (input === null || input === undefined) return "";
  return String(input).replace(/[০-৯]/g, (digit) => String(BENGALI_DIGITS.indexOf(digit)));
}

/**
 * Converts a Date object or timestamp to a Bengali formatted date string in Asia/Dhaka timezone.
 *
 * @example
 * formatBanglaDate(new Date()) // "২৪ নভেম্বর ২০২৬"
 */
export function formatBanglaDate(
  date: Date | string | number,
  options?: Intl.DateTimeFormatOptions
): string {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return "";

  const defaultOptions: Intl.DateTimeFormatOptions = {
    timeZone: DHAKA_TIMEZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
    ...options,
  };

  return new Intl.DateTimeFormat("bn-BD", defaultOptions).format(d);
}

/**
 * Converts a Date object or timestamp to a Bengali formatted time string in Asia/Dhaka timezone.
 *
 * @example
 * formatBanglaTime(new Date()) // "১১:৪৫ পূর্বাহ্ন" or "৩:১৫ অপরাহ্ন"
 */
export function formatBanglaTime(
  date: Date | string | number,
  options?: Intl.DateTimeFormatOptions
): string {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return "";

  const defaultOptions: Intl.DateTimeFormatOptions = {
    timeZone: DHAKA_TIMEZONE,
    hour: "numeric",
    minute: "numeric",
    hour12: true,
    ...options,
  };

  return new Intl.DateTimeFormat("bn-BD", defaultOptions).format(d);
}

/**
 * Converts a Date object or timestamp to a full date and time string in Asia/Dhaka timezone.
 *
 * @example
 * formatBanglaDateTime(new Date()) // "২৪ নভেম্বর ২০২৬, ১১:৪৫ পূর্বাহ্ন"
 */
export function formatBanglaDateTime(
  date: Date | string | number,
  options?: Intl.DateTimeFormatOptions
): string {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return "";

  const defaultOptions: Intl.DateTimeFormatOptions = {
    timeZone: DHAKA_TIMEZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    hour12: true,
    ...options,
  };

  return new Intl.DateTimeFormat("bn-BD", defaultOptions).format(d);
}

/**
 * Structured Cricket Win Margin Result Contract
 */
export type WinType =
  | "BY_RUNS"
  | "BY_WICKETS"
  | "TIE"
  | "SUPER_OVER"
  | "WALKOVER"
  | "NO_RESULT"
  | "ABANDONED";

export interface WinResult {
  type: WinType;
  winnerName?: string;
  margin?: number;
}

/**
 * Structured Win-Margin Formatter
 * Formats cricket match results cleanly in Bengali, adhering to tournament norms.
 *
 * @example
 * formatWinMargin({ type: "BY_RUNS", winnerName: "উত্তরা রাইডার্স", margin: 15 })
 * // "উত্তরা রাইডার্স ১৫ রানে জয়ী"
 *
 * formatWinMargin({ type: "BY_WICKETS", winnerName: "ধানমন্ডি কিংস", margin: 4 })
 * // "ধানমন্ডি কিংস ৪ উইকেটে জয়ী"
 *
 * formatWinMargin({ type: "SUPER_OVER", winnerName: "মিরপুর টাইগার্স" })
 * // "মিরপুর টাইগার্স সুপার ওভারে জয়ী"
 *
 * formatWinMargin({ type: "WALKOVER", winnerName: "গুলশান ক্রিকেট একাদশ" })
 * // "গুলশান ক্রিকেট একাদশ ওয়াকওভারে জয়ী"
 *
 * formatWinMargin({ type: "TIE" })
 * // "ম্যাচ টাই"
 */
export function formatWinMargin(result: WinResult): string {
  const winner = result.winnerName ? `${result.winnerName} ` : "";

  switch (result.type) {
    case "BY_RUNS": {
      const marginStr = toBengaliDigits(result.margin ?? 0);
      return `${winner}${marginStr} ${bn.results.wonByRuns}`;
    }
    case "BY_WICKETS": {
      const marginStr = toBengaliDigits(result.margin ?? 0);
      return `${winner}${marginStr} ${bn.results.wonByWickets}`;
    }
    case "SUPER_OVER": {
      return `${winner}${bn.results.superOver}`;
    }
    case "WALKOVER": {
      return `${winner}${bn.results.walkover}`;
    }
    case "TIE": {
      return bn.results.tie;
    }
    case "NO_RESULT": {
      return bn.results.noResult;
    }
    case "ABANDONED": {
      return bn.results.abandoned;
    }
    default: {
      return "";
    }
  }
}

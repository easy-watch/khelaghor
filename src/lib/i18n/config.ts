import { bn, type Dictionary } from "./bn";
import { en } from "./en";
import {
  DHAKA_TIMEZONE,
  fromBengaliDigits,
  toBengaliDigits,
  type WinResult,
} from "@/lib/format/bangla";

export type Locale = "bn" | "en";

export const LOCALE_COOKIE_NAME = "khelaghor_locale";
export const DEFAULT_LOCALE: Locale = "bn";

export function isValidLocale(value: unknown): value is Locale {
  return value === "bn" || value === "en";
}

export function getDictionary(locale: Locale): Dictionary {
  return locale === "en" ? en : bn;
}

/**
 * Formats numbers or digit-containing strings according to the active locale.
 * - "bn": converts ASCII digits 0-9 to Bengali digits ০-৯
 * - "en": normalizes any Bengali digits ০-৯ to ASCII digits 0-9
 */
export function formatDigits(
  value: number | string | null | undefined,
  locale: Locale = DEFAULT_LOCALE
): string {
  if (value === null || value === undefined) return "";
  return locale === "en" ? fromBengaliDigits(value) : toBengaliDigits(value);
}

/**
 * Formats a Date/timestamp in Asia/Dhaka timezone for the active locale.
 */
export function formatLocalizedDate(
  date: Date | string | number,
  locale: Locale = DEFAULT_LOCALE,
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

  return new Intl.DateTimeFormat(
    locale === "en" ? "en-US" : "bn-BD",
    defaultOptions
  ).format(d);
}

/**
 * Formats a time value in Asia/Dhaka timezone for the active locale.
 */
export function formatLocalizedTime(
  date: Date | string | number,
  locale: Locale = DEFAULT_LOCALE,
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

  return new Intl.DateTimeFormat(
    locale === "en" ? "en-US" : "bn-BD",
    defaultOptions
  ).format(d);
}

/**
 * Formats a full date + time string in Asia/Dhaka timezone for the active locale.
 */
export function formatLocalizedDateTime(
  date: Date | string | number,
  locale: Locale = DEFAULT_LOCALE,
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

  return new Intl.DateTimeFormat(
    locale === "en" ? "en-US" : "bn-BD",
    defaultOptions
  ).format(d);
}

/**
 * Formats cricket overs (e.g. "7.2" or 8) with localized digits and unit suffix.
 */
export function formatOvers(
  overs: number | string | null | undefined,
  locale: Locale = DEFAULT_LOCALE
): string {
  if (overs === null || overs === undefined || overs === "") return "";
  const dict = getDictionary(locale);
  return `${formatDigits(overs, locale)} ${dict.match.oversUnit}`;
}

/**
 * Locale-aware structured win margin formatter.
 */
export function formatWinMarginLocalized(
  result: WinResult,
  locale: Locale = DEFAULT_LOCALE
): string {
  const dict = getDictionary(locale);
  const winner = result.winnerName ? `${result.winnerName} ` : "";

  switch (result.type) {
    case "BY_RUNS": {
      const marginStr = formatDigits(result.margin ?? 0, locale);
      if (locale === "en") {
        return `${winner}won by ${marginStr} ${dict.match.runsUnit}`;
      }
      return `${winner}${marginStr} ${dict.results.wonByRuns}`;
    }
    case "BY_WICKETS": {
      const marginStr = formatDigits(result.margin ?? 0, locale);
      if (locale === "en") {
        return `${winner}won by ${marginStr} ${dict.match.wicketsUnit}`;
      }
      return `${winner}${marginStr} ${dict.results.wonByWickets}`;
    }
    case "SUPER_OVER":
      return `${winner}${dict.results.superOver}`;
    case "WALKOVER":
      return `${winner}${dict.results.walkover}`;
    case "TIE":
      return dict.results.tie;
    case "NO_RESULT":
      return dict.results.noResult;
    case "ABANDONED":
      return dict.results.abandoned;
    default:
      return "";
  }
}

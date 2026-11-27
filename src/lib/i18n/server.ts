import { cookies } from "next/headers";
import {
  DEFAULT_LOCALE,
  isValidLocale,
  LOCALE_COOKIE_NAME,
  type Locale,
} from "./config";

/**
 * Reads the active locale cookie safely in Server Components / Route Handlers.
 * NEVER call this inside `"use cache"` functions — keep cached data loaders locale-agnostic.
 */
export async function getServerLocale(): Promise<Locale> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
    return isValidLocale(raw) ? raw : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

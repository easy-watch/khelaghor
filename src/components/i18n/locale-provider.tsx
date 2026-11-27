"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Dictionary } from "@/lib/i18n/bn";
import {
  DEFAULT_LOCALE,
  getDictionary,
  isValidLocale,
  LOCALE_COOKIE_NAME,
  type Locale,
} from "@/lib/i18n/config";

interface LocaleContextValue {
  locale: Locale;
  dict: Dictionary;
  setLocale: (next: Locale) => void;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: DEFAULT_LOCALE,
  dict: getDictionary(DEFAULT_LOCALE),
  setLocale: () => {},
});

export function LocaleProvider({
  initialLocale = DEFAULT_LOCALE,
  children,
}: {
  initialLocale?: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const [prevInitial, setPrevInitial] = useState<Locale>(initialLocale);

  if (prevInitial !== initialLocale) {
    setPrevInitial(initialLocale);
    setLocaleState(initialLocale);
  }

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(LOCALE_COOKIE_NAME);
      if (isValidLocale(stored)) {
        const hasCookie =
          typeof document !== "undefined" &&
          document.cookie
            .split(";")
            .some((c) => c.trim().startsWith(`${LOCALE_COOKIE_NAME}=`));
        const isOffline =
          typeof navigator !== "undefined" && navigator.onLine === false;
        if ((isOffline || !hasCookie) && stored !== locale) {
          queueMicrotask(() => {
            setLocaleState(stored);
          });
        }
      }
    } catch {
      // Ignore storage errors in private browsing / restricted WebViews
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    if (typeof document !== "undefined") {
      document.documentElement.lang = next;
    }
    try {
      window.localStorage.setItem(LOCALE_COOKIE_NAME, next);
    } catch {
      // Ignore storage errors in private browsing / restricted WebViews
    }
  }, []);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      dict: getDictionary(locale),
      setLocale,
    }),
    [locale, setLocale]
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): Locale {
  return useContext(LocaleContext).locale;
}

export function useDict(): Dictionary {
  return useContext(LocaleContext).dict;
}

export function useSetLocale(): (next: Locale) => void {
  return useContext(LocaleContext).setLocale;
}

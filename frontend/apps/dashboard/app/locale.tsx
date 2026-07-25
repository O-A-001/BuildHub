"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { DEFAULT_LOCALE, LOCALES, type Locale, translate } from "@buildhub/i18n";

interface LocaleState {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: string) => string;
}

const LocaleContext = createContext<LocaleState | null>(null);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  // Restore the persisted choice after hydration (the first render must match
  // the server output, so this cannot be a useState initializer).
  useEffect(() => {
    const stored = window.localStorage.getItem("bh.locale");
    if (stored && (LOCALES as string[]).includes(stored)) setLocaleState(stored as Locale);
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    if (typeof window !== "undefined") window.localStorage.setItem("bh.locale", l);
  }, []);
  const t = useCallback((key: string) => translate(locale, key), [locale]);
  return (
    <LocaleContext.Provider value={{ locale, setLocale, t }}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleState {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used within <LocaleProvider>");
  return ctx;
}

"use client";

// Контексти забон — нусхаи САБУКи `apps/dashboard/app/locale.tsx`.
//
// ЧАРО НУСХА, НА ПАКЕТИ МУШТАРАК: ин 30 сатр аст ва вобастагии ягонааш
// `@buildhub/i18n` мебошад. Кашидани он ба пакети алоҳида портали
// муштариро ба қабати dashboard мебаст — маҳз ҳамон чизе, ки
// `app/components/__tests__/isolation.test.ts` манъ мекунад. Калиди
// `localStorage` ҚАСДАН ҳамон `bh.locale` аст: dashboard ва портал дар як
// origin кор мекунанд ва интихоби забони корбар набояд ду маротиба пурсида
// шавад.

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { DEFAULT_LOCALE, LOCALES, type Locale, translate } from "@buildhub/i18n";

export const LOCALE_STORAGE_KEY = "bh.locale";

interface LocaleState {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: string) => string;
}

const LocaleContext = createContext<LocaleState | null>(null);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);

  // Интихоби нигоҳдошташуда БАЪДИ hydration барқарор мешавад: render-и аввал
  // бояд бо натиҷаи сервер мувофиқ бошад, бинобар ин ин ҷо initializer-и
  // `useState` кор намекунад.
  useEffect(() => {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored && (LOCALES as readonly string[]).includes(stored)) {
      setLocaleState(stored as Locale);
    }
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    if (typeof window !== "undefined") window.localStorage.setItem(LOCALE_STORAGE_KEY, l);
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

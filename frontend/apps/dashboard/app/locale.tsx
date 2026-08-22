"use client";

// Забони интерфейси dashboard.
//
// *** КАМБУДИЕ, КИ ИН ФАЙЛ МЕБАНДАД ***
//
// То ин ҷо `setLocale` ТАНҲО `localStorage["bh.locale"]`-ро менавишт. Яъне
// интихоби забон дар ҳамон браузер мемонд ва сервер онро ҲЕҶ ГОҲ намедид:
//
// * `apps.common.locale.resolve_locale` зинаи 2-и худро аз
//   `user.preferred_language` мегирад, ва он танҳо ҳангоми сабти ном гузошта
//   мешуд — корбар онро то абад иваз карда наметавонист;
// * ҳар канали БЕРУН аз браузер (почта, SMS, PDF, огоҳиномаи Celery) ҳамон
//   забони кӯҳнаро мегирифт, ҳарчанд корбар интерфейсро моҳҳо пеш ба забони
//   дигар гузаронда буд;
// * дар дастгоҳи НАВ забон аз сифр оғоз мешуд, зеро ҳеҷ ҷои марказӣ онро
//   намедонист.
//
// *** ЧАРО НАВИШТ ДАР `LocaleProfileSync`-и ҶУДО АСТ, НА ДАР `LocaleProvider` ***
//
// `LocaleProvider` дар `providers.tsx` БЕРУН аз `AuthProvider` меистад, ва ин
// дуруст аст: саҳифаи вуруд, `/reset-password` ва ҳар экрани бе сессия низ ба
// матни тарҷумашуда ниёз доранд. Аз ин рӯ худи provider `useAuth()`-ро даъват
// карда НАМЕТАВОНАД — hook берун аз контексти худ мепартояд.
//
// Ҳамчунин даҳҳо тести компонентӣ `<LocaleProvider>`-ро ТАНҲО render мекунанд
// (`components/__tests__/_harness/render.tsx`). Агар provider сессияро ТАЛАБ
// мекард, ҳамаи онҳо мешикастанд ва ҳар тест маҷбур мешуд қабати
// аутентификатсияро stub кунад — яъне нархи як хусусияти хурд ба тамоми
// маҷмӯаи тестҳо мепаҳн мешуд.
//
// Бинобар ин навишт ба компоненти ҶУДОГОНА бароварда шуд, ки ДОХИЛИ
// `AuthProvider` mount мешавад ва худашро ба provider «сабт» мекунад. Бе он
// provider ҳамон тавре кор мекунад, ки пештар — танҳо `localStorage`.

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { DEFAULT_LOCALE, LOCALES, type Locale, translate } from "@buildhub/i18n";
import { useAuth } from "@buildhub/auth";

const STORAGE_KEY = "bh.locale";

/** Забонро ба профили корбар менависад; хато мепартояд. */
type LocalePersist = (locale: Locale) => Promise<void>;

interface LocaleState {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: string) => string;
}

/** Қисми ДОХИЛӢ: танҳо `LocaleProfileSync` онро истифода мебарад. */
interface LocaleSyncState {
  registerPersist: (persist: LocalePersist | null) => void;
  /** Забонро аз профили сервер мегузорад — БЕ навишти бозгашт. */
  applyFromProfile: (l: Locale) => void;
  /** Навишти охирин ноком шуд (интерфейс иваз шуд, профил — не). */
  saveFailed: boolean;
  dismissFailure: () => void;
}

const LocaleContext = createContext<LocaleState | null>(null);
const LocaleSyncContext = createContext<LocaleSyncState | null>(null);

function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as string[]).includes(value);
}

function writeStorage(l: Locale): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, l);
  } catch {
    /* реҷаи private-и Safari — набудани анбор набояд забонро бишканад */
  }
}

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(DEFAULT_LOCALE);
  const [saveFailed, setSaveFailed] = useState(false);
  const persistRef = useRef<LocalePersist | null>(null);

  // Restore the persisted choice after hydration (the first render must match
  // the server output, so this cannot be a useState initializer).
  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isLocale(stored)) setLocaleState(stored);
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    // `localStorage` ФАВРАН навишта мешавад ва ба ҷавоби сервер интизор
    // намешавад: интерфейс бояд дарҳол иваз шавад, ҳатто офлайн. Профил
    // қабати ДУЮМ аст — он ба каналҳои берун аз ин браузер хидмат мекунад.
    writeStorage(l);
    setSaveFailed(false);
    const persist = persistRef.current;
    if (persist === null) return; // сессия нест (саҳифаи вуруд) — навиштан ҷое надорад
    void persist(l).catch(() => setSaveFailed(true));
  }, []);

  const applyFromProfile = useCallback((l: Locale) => {
    setLocaleState(l);
    writeStorage(l);
    setSaveFailed(false);
  }, []);

  const registerPersist = useCallback((persist: LocalePersist | null) => {
    persistRef.current = persist;
  }, []);

  const t = useCallback((key: string) => translate(locale, key), [locale]);

  const value = useMemo<LocaleState>(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  const sync = useMemo<LocaleSyncState>(
    () => ({
      registerPersist,
      applyFromProfile,
      saveFailed,
      dismissFailure: () => setSaveFailed(false),
    }),
    [registerPersist, applyFromProfile, saveFailed]
  );

  return (
    <LocaleContext.Provider value={value}>
      <LocaleSyncContext.Provider value={sync}>{children}</LocaleSyncContext.Provider>
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleState {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used within <LocaleProvider>");
  return ctx;
}

/**
 * Пули байни забони интерфейс ва профили корбар. ДОХИЛИ `<AuthProvider>`
 * mount мешавад (ниг. `providers.tsx`) ва ду кор мекунад:
 *
 * 1. **Навишт.** Ҳар `setLocale` акнун `PATCH /auth/me/preferences/` мефиристад.
 *    Интихобкунандаҳои мавҷуд (қабати умумии `(protected)` ва `/field/more`)
 *    ҳамон `setLocale`-ро даъват мекунанд — онҳо тағйир талаб намекунанд, ва
 *    ҳар интихобкунандаи ОЯНДА низ худ ба худ дуруст кор хоҳад кард.
 * 2. **Барқарорсозӣ.** Пас аз вуруд забон аз ПРОФИЛ гирифта мешавад, на аз
 *    `localStorage`. Ин муҳим аст, зеро дар як браузер чанд нафар кор мекунанд:
 *    бе ин зина корбари нав забони корбари пешинро мегирифт.
 *
 * *** ЧАРО БАРҚАРОРСОЗӢ БА ҲАР `me` НЕСТ, БАЛКИ ЯК БОР БА ҲАР КОРБАР ***
 *
 * `AuthProvider.refreshMe()` пас аз ҳар `selectCompany()` низ иҷро мешавад.
 * Агар ин ҷо ҳар навсозии `me` забонро аз нав мегузошт, чунин мусобиқа пайдо
 * мешуд: корбар забонро иваз мекунад -> `PATCH` дар роҳ аст -> `refreshMe`
 * снапшоти КӮҲНАРО меорад -> интерфейс ба забони кӯҳна бармегардад. Калиди
 * `user.id` ин мусобиқаро тамоман нест мекунад.
 */
export function LocaleProfileSync(): React.ReactElement | null {
  const { client, me } = useAuth();
  const { t } = useLocale();
  const sync = useContext(LocaleSyncContext);
  const appliedForUser = useRef<string | null>(null);

  const registerPersist = sync?.registerPersist;
  const applyFromProfile = sync?.applyFromProfile;

  useEffect(() => {
    if (!registerPersist) return;
    registerPersist(async (l: Locale) => {
      await client.updateMyPreferences({ preferred_language: l });
    });
    return () => registerPersist(null);
  }, [client, registerPersist]);

  const userId = me?.user.id ?? null;
  const profileLocale = me?.user.preferred_language ?? null;

  useEffect(() => {
    if (userId === null) {
      // Баромад: корбари ОЯНДА бояд забони худро аз нав гирад.
      appliedForUser.current = null;
      return;
    }
    if (appliedForUser.current === userId) return;
    appliedForUser.current = userId;
    if (isLocale(profileLocale)) applyFromProfile?.(profileLocale);
  }, [userId, profileLocale, applyFromProfile]);

  if (!sync?.saveFailed) return null;
  // *** ЧАРО ХАТО НАМОЁН АСТ, ВАЛЕ ЗАБОНРО БАРНАМЕГАРДОНАД ***
  // Интерфейс аллакай ба забони нав аст ва корбар маҳз ҳаминро хост. Бозгашти
  // худсарона интихоби ӯро мекушт. Вале хомӯш мондан низ мумкин нест: сервер
  // ҳамоно забони кӯҳнаро медонад ва мактуби навбатӣ бо забони кӯҳна меояд.
  return (
    <div role="alert" className="muted">
      {t("locale.saveFailed")}{" "}
      <button type="button" onClick={sync.dismissFailure}>
        {t("common.close")}
      </button>
    </div>
  );
}

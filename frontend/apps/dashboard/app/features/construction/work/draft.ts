"use client";

// Autosave-и БЕХАТАРи ҳисоботи рӯзона.
//
// *** МУАММОИ ВОҚЕӢ ***
// Ҳисоботро дар объект, аз телефон, дар охири рӯз пур мекунанд. Интернет дар
// майдонча ноустувор аст; занг, кушодани камера ё хомӯш шудани экран метавонад
// tab-ро аз хотира барорад. Бе нигоҳдории маҳаллӣ кори ним соата нест мешуд.
//
// *** ЧАРО «БЕХАТАР» ВА ИН ҲАМА ҚОИДА ***
//
// 1. **Draft ҲЕҶ ГОҲ маълумоти серверро ХОМӮШОНА иваз намекунад.** Он танҳо
//    хонда ва ба корбар ПЕШНИҲОД мешавад («сабти нотамом ёфт шуд — барқарор
//    кунам?»). Барқарорсозии худкор хатари воқеӣ дошт: ҳисоботи тасдиқшуда бо
//    сабти кӯҳнаи телефони каси дигар пӯшонида мешуд.
// 2. **Ҳар draft ба ВЕРСИЯИ сатр баста аст.** Агар дар сервер `row_version`
//    тағйир ёфта бошад, draft КӮҲНА аст ва пешниҳод намешавад — вагарна корбар
//    тағйироти ҳамкорашро нодида барқарор мекард.
// 3. **Калид аз лоиҳа + сана + баст сохта мешавад.** Ҳисоботи ду объекти
//    гуногун дар як рӯз ду сабти ҷудогона аст; калиди умумӣ онҳоро омехта
//    мекард.
// 4. **Ҳар хатои `localStorage` фурӯ бурда мешавад.** Дар реҷаи private-и Safari
//    навиштан `QuotaExceededError` мепартояд; агар он берун мебаромад, форма
//    ҳангоми ҳар зарба меафтод.
// 5. **Мӯҳлат.** Сабти кӯҳнатар аз `DRAFT_TTL_MS` партофта мешавад: як моҳ пас
//    «барқарорсозии» ҳисоботи фаромӯшшуда ба хато оварда мерасонд.
//
// Ин ҷо ҳеҷ React нест ҷуз як hook дар охир — тамоми мантиқ СОФ аст ва бе DOM
// санҷида мешавад.

import { useCallback, useEffect, useRef, useState } from "react";

/** Префикси ҳамаи калидҳо — то тозакунӣ як `startsWith` бошад. */
export const DRAFT_KEY_PREFIX = "bh.construction.dailyReport.";

/**
 * Версияи СХЕМАи draft.
 *
 * Ҳангоми тағйири шакли форма ин рақам зиёд мешавад ва ҳамаи draft-ҳои кӯҳна
 * ҳамчун «нофаҳмо» партофта мешаванд. Бе он `JSON.parse`-и муваффақ маълумоти
 * шакли дигарро ба форма мерехт ва майдонҳо хомӯшона холӣ мемонданд.
 */
export const DRAFT_SCHEMA_VERSION = 1;

/** Мӯҳлати нигоҳдорӣ — 7 рӯз. */
export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Фосилаи навиштан — ҳар зарбаи клавиатура ба диск наменависад. */
export const DRAFT_AUTOSAVE_DELAY_MS = 1200;

/** Пӯшиши сабтшуда. `payload` шакли форма аст ва ба ин модул шаффоф нест. */
export interface StoredDraft<T> {
  schema: number;
  savedAt: number;
  /**
   * `row_version`-и сатри сервер ҳангоми сабт.
   *
   * `null` барои ҳисоботи ҲАНӮЗ НАСОХТА (форма-и `new`): он дар сервер сатр
   * надорад, бинобар ин муқоисаи версия маъно надорад.
   */
  rowVersion: number | null;
  payload: T;
}

/** Калиди устувори draft. */
export function draftKey(parts: {
  reportId?: string | null;
  project?: string;
  reportDate?: string;
  shift?: string;
}): string {
  if (parts.reportId) return `${DRAFT_KEY_PREFIX}id.${parts.reportId}`;
  const project = parts.project ?? "";
  const date = parts.reportDate ?? "";
  const shift = parts.shift ?? "";
  return `${DRAFT_KEY_PREFIX}new.${project}.${date}.${shift}`;
}

/** `localStorage` ё `null` (SSR, реҷаи private-и қатъӣ, cookie-и хомӯш). */
function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Draft-ро менависад. `false` — навиштан имконнопазир буд.
 *
 * Хато ҳеҷ гоҳ берун намеравад: барои корбар «сабт нашуд» камбудии хурд аст,
 * вале форма-и афтода — кори нестшуда.
 */
export function saveDraft<T>(key: string, payload: T, rowVersion: number | null): boolean {
  const store = storage();
  if (store === null) return false;
  const record: StoredDraft<T> = {
    schema: DRAFT_SCHEMA_VERSION,
    savedAt: Date.now(),
    rowVersion,
    payload,
  };
  try {
    store.setItem(key, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

/**
 * Draft-и ЭЪТИБОРНОК ё `null`.
 *
 * `null` бармегардад, агар: сабт нест, JSON вайрон аст, схема кӯҳна аст,
 * мӯҳлат гузашт, ё версияи сервер аз версияи сабт ФАРҚ мекунад.
 */
export function loadDraft<T>(
  key: string,
  currentRowVersion: number | null,
  now: number = Date.now()
): StoredDraft<T> | null {
  const store = storage();
  if (store === null) return null;

  let raw: string | null = null;
  try {
    raw = store.getItem(key);
  } catch {
    return null;
  }
  if (raw === null || raw === "") return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Сабти вайроншуда фавран партофта мешавад — вагарна он то абад мемонад ва
    // ҳар кушодани форма ҳамон хаторо такрор мекард.
    dropDraft(key);
    return null;
  }

  if (typeof parsed !== "object" || parsed === null) return null;
  const record = parsed as Partial<StoredDraft<T>>;

  if (record.schema !== DRAFT_SCHEMA_VERSION) {
    dropDraft(key);
    return null;
  }
  if (typeof record.savedAt !== "number" || now - record.savedAt > DRAFT_TTL_MS) {
    dropDraft(key);
    return null;
  }
  if (record.payload === undefined) return null;

  // Версияи сервер пеш рафт — draft ба ҳолати КӮҲНА тааллуқ дорад.
  const stored = record.rowVersion ?? null;
  if (currentRowVersion !== null && stored !== null && stored !== currentRowVersion) {
    return null;
  }

  return {
    schema: DRAFT_SCHEMA_VERSION,
    savedAt: record.savedAt,
    rowVersion: stored,
    payload: record.payload as T,
  };
}

/** Сабтро мебардорад (пас аз нигоҳдории муваффақ ё рад кардани корбар). */
export function dropDraft(key: string): void {
  const store = storage();
  if (store === null) return;
  try {
    store.removeItem(key);
  } catch {
    // Ҳеҷ коре карда наметавонем ва ҳеҷ коре лозим нест.
  }
}

// =============================================================================
// Hook
// =============================================================================

export interface DraftState<T> {
  /** Draft-и ёфтшуда, ки ҳанӯз қабул ё рад НАШУДААСТ. */
  pending: StoredDraft<T> | null;
  /** Вақти охирини навишти муваффақ (ms) ё `null`. */
  savedAt: number | null;
  /** Навиштани фаврӣ (масалан пеш аз рафтан аз саҳифа). */
  flush: () => void;
  /** Draft-ро қабул мекунад ва сабтро нигоҳ медорад. */
  accept: () => T | null;
  /** Draft-ро рад мекунад ва сабтро мебардорад. */
  discard: () => void;
  /** Пас аз нигоҳдории муваффақ дар сервер — сабт дигар лозим нест. */
  clear: () => void;
}

export interface DraftOptions<T> {
  key: string;
  /** Шакли ҶОРИИ форма. */
  value: T;
  /** `row_version`-и сатри сервер; `null` барои ҳисоботи насохта. */
  rowVersion: number | null;
  /**
   * Autosave фаъол аст?
   *
   * Барои ҳисоботи ТАСДИҚШУДА хомӯш мешавад: он таҳрир намешавад ва сабти
   * маҳаллӣ танҳо ҷои холиро мегирифт.
   */
  enabled?: boolean;
  delayMs?: number;
}

/**
 * Autosave бо таъхир + пешниҳоди барқарорсозӣ.
 *
 * ЧАРО ТАЪХИР: навиштан ба `localStorage` СИНХРОН аст ва дар телефони арзон
 * ҳангоми ҳар зарба ба сад миллисония лаг медиҳад. Таъхир навиштанро ба охири
 * танаффуси чопкунӣ мебарад.
 */
export function useDailyReportDraft<T>(options: DraftOptions<T>): DraftState<T> {
  const { key, value, rowVersion, enabled = true, delayMs = DRAFT_AUTOSAVE_DELAY_MS } = options;

  const [pending, setPending] = useState<StoredDraft<T> | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  // Қимати ҷорӣ дар ref — то `flush` identity-и устувор дошта бошад.
  const valueRef = useRef<T>(value);
  valueRef.current = value;
  const rowVersionRef = useRef<number | null>(rowVersion);
  rowVersionRef.current = rowVersion;

  // Хониш ЯК маротиба барои ҳар калид: такрори он draft-и рад кардаро
  // бармегардонд.
  useEffect(() => {
    if (!enabled) {
      setPending(null);
      return;
    }
    setPending(loadDraft<T>(key, rowVersionRef.current));
  }, [key, enabled]);

  const write = useCallback(() => {
    if (!enabled) return;
    if (saveDraft(key, valueRef.current, rowVersionRef.current)) setSavedAt(Date.now());
  }, [enabled, key]);

  // Худи autosave. Вобастагӣ ба сатри серияшуда аст, на ба объект: объекти нав
  // дар ҳар render taймерро аз нав меандохт ва навиштан ҳеҷ гоҳ намерасид.
  const serialized = JSON.stringify(value);
  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(write, delayMs);
    return () => clearTimeout(timer);
  }, [serialized, enabled, delayMs, write]);

  const accept = useCallback((): T | null => {
    const current = pending;
    setPending(null);
    return current === null ? null : current.payload;
  }, [pending]);

  const discard = useCallback(() => {
    setPending(null);
    dropDraft(key);
  }, [key]);

  const clear = useCallback(() => {
    setPending(null);
    setSavedAt(null);
    dropDraft(key);
  }, [key]);

  return { pending, savedAt, flush: write, accept, discard, clear };
}

"use client";

// Ҷараёни ЯГОНАИ ҳар амали навишти консол (Phase 17).
//
// *** ЧАРО ҲУК, НА СЕ НУСХАИ `try/catch` ***
// Панҷ амали биллинг ва як амали амалиёт ҳамон панҷ ҳолатро доранд: бекор,
// дар ҷараён, муваффақ, хатои умумӣ ва хатои МАХСУСИ 409. То он даме, ки ҳар
// саҳифа онро худаш менавишт, ду фарқи хомӯш пайдо мешуд: дар як ҷо тугма
// ҳангоми дархост қулф намешуд (ва оператор ду ҳисобнома месохт), дар ҷои
// дигар `over_limits`-и 409 хонда намешуд ва оператор танҳо «низоъ»-ро медид.
//
// *** ЧАРО `over_limits` ВА `force_allowed` ИН ҶО ЗИНДАГӢ МЕКУНАНД ***
// `DowngradeUsageExceeded` ягона хатои домен аст, ки роҳи АЛТЕРНАТИВИРО
// ошкоро ном мебарад (`details.force_allowed === true`). Агар UI онро
// намехонд, оператор дар бунбаст мемонд: сервер «не» мегуфт ва ҳеҷ намегуфт,
// ки чӣ кор кардан мумкин аст.
//
// ⚠ ИН ҲУК ҲЕҶ АМАЛРО ИҶОЗАТ НАМЕДИҲАД. Он танҳо натиҷаи серверро ба ҳолати
// хонданашаванда табдил медиҳад. Матритсаи «кадом амал имконпазир аст» дар
// мизоҷ ТАХМИН намешавад — тугмаҳо ҳамеша дастрасанд ва сервер қарор мегирад.

import { useCallback, useState } from "react";
import { ApiClientError } from "@buildhub/api-client";
import type { Locale } from "@buildhub/i18n";
import type { PlatformOverLimitRow } from "@buildhub/types";
import { describePlatformError, type PlatformErrorState } from "../errors";

export interface PlatformMutationState {
  /** Дархост дар парвоз аст — ҳар тугмаи амал бояд қулф шавад. */
  busy: boolean;
  error: PlatformErrorState | null;
  /** Калиди i18n-и паёми муваффақият, ё `""`. */
  successKey: string;
  /**
   * `details.over_limits`-и 409 `downgrade_usage_exceeded`.
   *
   * Холӣ маънои «ин хато рух надод»-ро дорад, на «ҳеҷ ҳудуд вайрон нашуд».
   */
  overLimits: PlatformOverLimitRow[];
  /** `details.force_allowed` — оё сервер роҳи маҷбуриро ошкоро пешниҳод кард. */
  forceAllowed: boolean;
}

export interface PlatformMutationRunner extends PlatformMutationState {
  /**
   * Амалро иҷро мекунад ва ҳолатро нав мекунад.
   *
   * `true` бармегардонад, агар сервер қабул карда бошад — даъваткунанда
   * маҳз аз рӯи ҳамин диалогро мепӯшад ва рӯйхатро аз нав мехонад.
   */
  run: (action: () => Promise<unknown>, successKey: string) => Promise<boolean>;
  reset: () => void;
}

/** `details` метавонад массив ё `null` бошад — танҳо объект калид дорад. */
function detailsObject(error: unknown): Record<string, unknown> | null {
  if (!(error instanceof ApiClientError)) return null;
  const details = error.details;
  if (details === null || Array.isArray(details) || typeof details !== "object") return null;
  return details as Record<string, unknown>;
}

/**
 * `over_limits` бо санҷиши ШАКЛ, на бо `as`.
 *
 * `details` аз сервер меояд ва `as PlatformOverLimitRow[]` типро дурӯғ мекард:
 * сатри нопурра ҷадвалро бо `undefined` пур мекард ва ҳеҷ гейт инро намедид.
 */
function readOverLimits(error: unknown): PlatformOverLimitRow[] {
  const details = detailsObject(error);
  const raw = details?.over_limits;
  if (!Array.isArray(raw)) return [];
  return raw.filter((row): row is PlatformOverLimitRow => {
    if (row === null || typeof row !== "object") return false;
    const cell = row as Record<string, unknown>;
    return (
      typeof cell.resource === "string" &&
      typeof cell.current === "number" &&
      typeof cell.limit === "number"
    );
  });
}

export function usePlatformMutation(locale: Locale, fallbackKey: string): PlatformMutationRunner {
  const [state, setState] = useState<PlatformMutationState>({
    busy: false,
    error: null,
    successKey: "",
    overLimits: [],
    forceAllowed: false,
  });

  const reset = useCallback(() => {
    setState({ busy: false, error: null, successKey: "", overLimits: [], forceAllowed: false });
  }, []);

  const run = useCallback(
    async (action: () => Promise<unknown>, successKey: string): Promise<boolean> => {
      setState({ busy: true, error: null, successKey: "", overLimits: [], forceAllowed: false });
      try {
        await action();
        setState({
          busy: false,
          error: null,
          successKey,
          overLimits: [],
          forceAllowed: false,
        });
        return true;
      } catch (caught) {
        const details = detailsObject(caught);
        setState({
          busy: false,
          error: describePlatformError(locale, caught, fallbackKey),
          successKey: "",
          overLimits: readOverLimits(caught),
          forceAllowed: details?.force_allowed === true,
        });
        return false;
      }
    },
    [fallbackKey, locale]
  );

  return { ...state, run, reset };
}

/**
 * Оё хато маҳз низои ВЕРСИЯ аст (409 `saas_stale_version`).
 *
 * Барои ин ҳолат матни УМУМИИ «низоъ» кофӣ нест: он ба оператор амали
 * мушаххас мегӯяд — «саҳифаро нав кун», зеро `expected_version`-и дар даст
 * буда кӯҳна шудааст ва такрори ҳамон дархост боз ҳамон 409-ро мегирад.
 */
export function isStaleVersion(error: PlatformErrorState | null): boolean {
  return error !== null && error.key === "platform.errors.saas_stale_version";
}

/**
 * Калиди идемпотентӣ барои ЯК фиристодани дархост.
 *
 * *** ЧАРО ДАР МИЗОҶ СОХТА МЕШАВАД ***
 * Калид бояд ба ҲАМОН кӯшиши корбар вобаста бошад, на ба ҳар даъвати HTTP:
 * маҳз ҳамин такрори шабакавиро аз дархости НАВ фарқ мекунад. Сервер онро
 * талаб намекунад (`required=False`), вале барои дархости ПУЛ фиристодани он
 * ҳатмист.
 *
 * `randomUUID` дар ҳама муҳит нест (контексти ғайри-бехатар, jsdom-и кӯҳна),
 * бинобар ин fallback ҳаст. Fallback ҳеҷ гоҳ иддаои криптографӣ намекунад —
 * барои калиди идемпотентӣ ягонагӣ кофист, на пешгӯинашавандагӣ.
 */
export function idempotencyKey(): string {
  const source = globalThis.crypto;
  if (source !== undefined && typeof source.randomUUID === "function") {
    return source.randomUUID();
  }
  return `bh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

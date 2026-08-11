"use client";

// Коркарди ЯГОНАИ хатоҳои Маркази идораи роҳбарӣ (Phase 10).
//
// Ҳамон қоидаи Phase 5–9: корбар ҳеҷ гоҳ матни хоми серверро намебинад —
// калиди намоиш ҳамеша аз рӯи `code` сохта мешавад ва аз луғати
// `@buildhub/i18n` (`executive.errors.*`) гирифта мешавад.
//
// *** ЧАРО РӮЙХАТИ КОДҲО ИН ҶО ДАСТӢ АСТ ***
// Дар Phase 8/9 он аз `@buildhub/types` меомад
// (`WORKFORCE_DOMAIN_ERROR_CODES`), ки бо `apps/common/api/errors.py` дар
// тести қарордоди api-client дуҷониба муқоиса мешавад. Дар мавҷи ҷорӣ ба
// `packages/types` даст расонида намешавад, бинобар ин рӯйхат МУВАҚҚАТАН ин
// ҷо зиндагӣ мекунад. Он АЙНАН аз блоки «Phase 10: executive control
// center»-и `errors.py` нусхабардорӣ шудааст ва бо рӯйхати
// `packages/i18n/src/executive/__tests__/parity.test.ts` мувофиқ аст.
//
// ВАҚТЕ ки `EXECUTIVE_DOMAIN_ERROR_CODES` дар `@buildhub/types` пайдо шавад,
// ин доимӣ бо як сатр иваз мешавад — ҳеҷ даъваткунанда тағйир намеёбад,
// зеро ҳама аз `isExecutiveErrorCode`/`executiveErrorKey` истифода мебаранд.

import { useCallback, useMemo } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { DEFAULT_LOCALE, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import type { ApiErrorDetailField } from "@buildhub/types";
import { useLocale } from "../../../locale";

/** Калиди майдони «умумӣ» — ҳамон номе, ки DRF истифода мебарад. */
export const NON_FIELD_KEY = "non_field_errors";

const UNKNOWN_KEY = "executive.errors.unknown";
const FORBIDDEN_KEY = "executive.errors.permission_denied";
const NOT_FOUND_KEY = "executive.errors.not_found";
const RATE_LIMIT_KEY = "executive.errors.rate_limited";
const FALLBACK_FIELD_KEY = "executive.errors.validation_error";

/** 17 коди хатои ДОМЕНИИ Phase 10 (тартиб ҳамон тартиби `errors.py`). */
export const EXECUTIVE_ERROR_CODES = [
  "executive_access_denied",
  "executive_project_not_found",
  "executive_portfolio_not_found",
  "kpi_not_found",
  "kpi_target_invalid",
  "portfolio_membership_invalid",
  "risk_not_found",
  "risk_transition_invalid",
  "risk_assessment_invalid",
  "alert_not_found",
  "alert_transition_invalid",
  "alert_already_resolved",
  "executive_date_range_invalid",
  "executive_wrong_tenant",
  "executive_stale_version",
  "executive_snapshot_not_found",
  "executive_saved_view_not_found",
] as const;

export type ExecutiveKnownErrorCode = (typeof EXECUTIVE_ERROR_CODES)[number];

const ERROR_CODE_SET: ReadonlySet<string> = new Set<string>(EXECUTIVE_ERROR_CODES);

// --- предикатҳои соф ---------------------------------------------------------

/** `AbortController.abort()` хато нест — дархостро худи мо бекор кардем. */
export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/** Хатои шабака: сервер умуман ҷавоб надод. */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof ApiClientError) return false;
  if (isAbortError(error)) return false;
  return error instanceof TypeError;
}

/**
 * Ихтилофи ВЕРСИЯ (optimistic locking).
 *
 * ДУ код қабул мешавад: `stale_version`-и умумии платформа ва
 * `executive_stale_version`-и домени роҳбарӣ (`errors.py`, блоки Phase 10).
 * Ҳамон дарси Phase 9: гум кардани коди ДОМЕНӢ маънои онро дошт, ки диалоги
 * «нусхаи шумо кӯҳна аст» маҳз дар экранҳои ин модул ҳеҷ гоҳ намекушояд —
 * ва корбар ба ҷои он паёми умумии «хатогӣ»-ро медид.
 */
export const STALE_VERSION_CODES: ReadonlySet<string> = new Set([
  "stale_version",
  "executive_stale_version",
]);

export function isStaleVersionError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && STALE_VERSION_CODES.has(error.code);
}

/** Ҳар навъи ихтилофи 409. */
export function isConflictError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 409;
}

/**
 * Вайронии қоидаи домен (422): гузариши манъшудаи хавф, ҳадафи қулфшуда ва ғ.
 * Барои онҳо «такрор» бемаъно аст — корбар бояд МАЪЛУМОТРО тағйир диҳад.
 */
export function isBusinessRuleError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 422;
}

/** Дастрасӣ манъ (401/403). */
export function isForbiddenError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && (error.status === 403 || error.status === 401);
}

/** Сатр ёфт нашуд (404). */
export function isNotFoundError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 404;
}

/** Оё ин коди домени executive аст? */
export function isExecutiveErrorCode(code: string): code is ExecutiveKnownErrorCode {
  return ERROR_CODE_SET.has(code);
}

/** `request_id`-и хато; сатри холӣ агар набошад. */
export function executiveRequestId(error: unknown): string {
  return error instanceof ApiClientError ? error.requestId : "";
}

/**
 * Калиди i18n барои паёми хато — функсияи СОФ.
 *
 * Тартиб: коди домен -> калиди мавҷуда (`hasTranslation`) -> статуси HTTP ->
 * шабака -> unknown.
 */
export function executiveErrorKey(error: unknown): string {
  if (isNetworkError(error)) return UNKNOWN_KEY;

  if (error instanceof ApiClientError) {
    if (error.code) {
      if (isExecutiveErrorCode(error.code)) return `executive.errors.${error.code}`;
      const key = `executive.errors.${error.code}`;
      if (hasTranslation(DEFAULT_LOCALE, key)) return key;
    }
    if (error.status === 401 || error.status === 403) return FORBIDDEN_KEY;
    if (error.status === 404) return NOT_FOUND_KEY;
    if (error.status === 429) return RATE_LIMIT_KEY;
  }

  return UNKNOWN_KEY;
}

/** Паёми тайёри хато барои забони додашуда. */
export function executiveErrorMessageFor(locale: Locale, error: unknown): string {
  return translate(locale, executiveErrorKey(error));
}

// --- хатоҳои майдонҳо --------------------------------------------------------

function isDetailField(value: unknown): value is ApiErrorDetailField {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.field === "string" && typeof record.code === "string";
}

function namesFromObject(details: Record<string, unknown>): string[] {
  const single = details.field;
  if (typeof single === "string" && single !== "") return [single];
  const many = details.fields;
  if (Array.isArray(many)) {
    const names = many.filter((item): item is string => typeof item === "string" && item !== "");
    if (names.length > 0) return names;
  }
  return [];
}

/**
 * Хатоҳои МАЙДОНҲО ҳамчун `{ майдон: паёми маҳаллисозишуда }` — барои
 * формаҳои ҳадаф, хавф ва қоидаи огоҳинома.
 */
export function executiveFieldErrors(locale: Locale, error: unknown): Record<string, string> {
  if (!(error instanceof ApiClientError)) return {};
  const { details } = error;
  if (details === null || details === undefined) return {};

  const result: Record<string, string> = {};

  if (Array.isArray(details)) {
    for (const entry of details) {
      if (!isDetailField(entry)) continue;
      const field = entry.field === "" ? NON_FIELD_KEY : entry.field;
      if (result[field] !== undefined) continue;
      result[field] = translate(locale, FALLBACK_FIELD_KEY);
    }
    return result;
  }

  if (typeof details === "object") {
    const names = namesFromObject(details);
    if (names.length === 0) return {};
    const message = executiveErrorMessageFor(locale, error);
    for (const name of names) result[name] = message;
  }

  return result;
}

/**
 * Иҷозати ЛОЗИМӢ аз `details`, агар backend онро гуфта бошад.
 *
 * Дар модули роҳбарӣ ин муҳимтар аз ҳама аст: як саҳифа ҳафт бахши
 * иҷозати ҶУДО дорад ва «дастрасӣ манъ»-и бе ном корбарро дар зулмот
 * мемонд — кадомашро аз маъмур пурсад?
 */
export function requiredPermissionFromError(error: unknown): string {
  if (!(error instanceof ApiClientError)) return "";
  const { details } = error;
  if (details === null || details === undefined || Array.isArray(details)) return "";
  if (typeof details !== "object") return "";
  const value = (details as Record<string, unknown>).required_permission;
  return typeof value === "string" ? value : "";
}

// --- hook --------------------------------------------------------------------

export interface ExecutiveErrorHelpers {
  message: (error: unknown) => string;
  isStale: (error: unknown) => boolean;
  isConflict: (error: unknown) => boolean;
  isBusinessRule: (error: unknown) => boolean;
  isForbidden: (error: unknown) => boolean;
  isNotFound: (error: unknown) => boolean;
  fieldErrors: (error: unknown) => Record<string, string>;
  /** `request_id`-и сервер — ҳар ҳолати хато онро НИШОН медиҳад. */
  requestId: (error: unknown) => string;
  requiredPermission: (error: unknown) => string;
}

/** Ёрдамчиёни хато барои забони ҶОРӢ. Ҳама функсияҳо `unknown` мегиранд. */
export function useExecutiveError(): ExecutiveErrorHelpers {
  const { locale } = useLocale();

  const message = useCallback(
    (error: unknown) =>
      error === null || error === undefined ? "" : executiveErrorMessageFor(locale, error),
    [locale]
  );
  const fieldErrors = useCallback(
    (error: unknown) => executiveFieldErrors(locale, error),
    [locale]
  );

  return useMemo(
    () => ({
      message,
      isStale: isStaleVersionError,
      isConflict: isConflictError,
      isBusinessRule: isBusinessRuleError,
      isForbidden: isForbiddenError,
      isNotFound: isNotFoundError,
      fieldErrors,
      requestId: executiveRequestId,
      requiredPermission: requiredPermissionFromError,
    }),
    [fieldErrors, message]
  );
}

"use client";

// Коркарди ЯГОНАИ хатоҳои модули молия (Phase 7).
//
// Ҳамон қоидаи Phase 5/6: корбар ҳеҷ гоҳ матни хоми серверро намебинад —
// калиди намоиш ҳамеша аз рӯи `code` сохта мешавад ва аз луғати
// `@buildhub/i18n` (`finance.errors.*`) гирифта мешавад.
//
// Рӯйхати кодҳо ОШКОРО НЕСТ: он аз `@buildhub/types`
// (`FINANCE_DOMAIN_ERROR_CODES`) меояд, ки худи он бо `apps/common/api/errors.py`
// дар тести қарордоди api-client дуҷониба муқоиса мешавад. Такрори дастии
// рӯйхат ин ҷо ду манбаи ҳақиқат месохт.

import { useCallback, useMemo } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { DEFAULT_LOCALE, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import {
  FINANCE_DOMAIN_ERROR_CODES,
  type ApiErrorDetailField,
  type FinanceDomainErrorCode,
} from "@buildhub/types";
import { useLocale } from "../../../locale";

/** Калиди майдони «умумӣ» — ҳамон номе, ки DRF истифода мебарад. */
export const NON_FIELD_KEY = "non_field_errors";

const UNKNOWN_KEY = "finance.errors.unknown";
const FORBIDDEN_KEY = "finance.errors.permission_denied";
const NOT_FOUND_KEY = "finance.errors.not_found";
const RATE_LIMIT_KEY = "finance.errors.rate_limit_exceeded";
const FALLBACK_FIELD_KEY = "finance.errors.validation_error";

/** 31 коди хатои ДОМЕНИИ молия — аз пакети типҳо, на нусхаи дастӣ. */
export const FINANCE_ERROR_CODES = FINANCE_DOMAIN_ERROR_CODES;

export type FinanceKnownErrorCode = FinanceDomainErrorCode;

const ERROR_CODE_SET: ReadonlySet<string> = new Set<string>(FINANCE_ERROR_CODES);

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

/** Ихтилофи ВЕРСИЯ (optimistic locking) — танҳо `stale_version`. */
export function isStaleVersionError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.code === "stale_version";
}

/** Ҳар навъи ихтилофи 409 (масалан `budget_version_conflict`). */
export function isConflictError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 409;
}

/**
 * Вайронии қоидаи домен (422): гузариши манъшуда, ҷамъи номувофиқ, давраи
 * қулфшуда ва ғ. Барои онҳо «такрор» бемаъно аст — корбар бояд МАЪЛУМОТРО
 * тағйир диҳад.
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

/** Оё ин коди домени молия аст? */
export function isFinanceErrorCode(code: string): code is FinanceKnownErrorCode {
  return ERROR_CODE_SET.has(code);
}

/** `request_id`-и хато; сатри холӣ агар набошад. */
export function financeRequestId(error: unknown): string {
  return error instanceof ApiClientError ? error.requestId : "";
}

/**
 * Калиди i18n барои паёми хато — функсияи СОФ.
 *
 * Тартиб: коди домен -> калиди мавҷуда (`hasTranslation`) -> статуси HTTP ->
 * шабака -> unknown.
 */
export function financeErrorKey(error: unknown): string {
  if (isNetworkError(error)) return UNKNOWN_KEY;

  if (error instanceof ApiClientError) {
    if (error.code) {
      if (isFinanceErrorCode(error.code)) return `finance.errors.${error.code}`;
      const key = `finance.errors.${error.code}`;
      if (hasTranslation(DEFAULT_LOCALE, key)) return key;
    }
    if (error.status === 401 || error.status === 403) return FORBIDDEN_KEY;
    if (error.status === 404) return NOT_FOUND_KEY;
    if (error.status === 429) return RATE_LIMIT_KEY;
  }

  return UNKNOWN_KEY;
}

/** Паёми тайёри хато барои забони додашуда. */
export function financeErrorMessageFor(locale: Locale, error: unknown): string {
  return translate(locale, financeErrorKey(error));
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
 * Хатоҳои МАЙДОНҲО ҳамчун `{ майдон: паёми маҳаллисозишуда }`.
 *
 * Луғати молия калидҳои валидатсияи майдонӣ надорад, бинобар ин барои массиви
 * валидатсия паёми умумии `validation_error` истифода мешавад, ва барои
 * `AppError` — паёми худи хато.
 */
export function financeFieldErrors(locale: Locale, error: unknown): Record<string, string> {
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
    const message = financeErrorMessageFor(locale, error);
    for (const name of names) result[name] = message;
  }

  return result;
}

/** Иҷозати ЛОЗИМӢ аз `details`, агар backend онро гуфта бошад. */
export function requiredPermissionFromError(error: unknown): string {
  if (!(error instanceof ApiClientError)) return "";
  const { details } = error;
  if (details === null || details === undefined || Array.isArray(details)) return "";
  if (typeof details !== "object") return "";
  const value = (details as Record<string, unknown>).required_permission;
  return typeof value === "string" ? value : "";
}

// --- hook --------------------------------------------------------------------

export interface FinanceErrorHelpers {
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
export function useFinanceError(): FinanceErrorHelpers {
  const { locale } = useLocale();

  const message = useCallback(
    (error: unknown) =>
      error === null || error === undefined ? "" : financeErrorMessageFor(locale, error),
    [locale]
  );
  const fieldErrors = useCallback(
    (error: unknown) => financeFieldErrors(locale, error),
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
      requestId: financeRequestId,
      requiredPermission: requiredPermissionFromError,
    }),
    [fieldErrors, message]
  );
}

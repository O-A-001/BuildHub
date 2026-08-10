"use client";

// Коркарди ЯГОНАИ хатоҳои мизи кории муштариён (Phase 9).
//
// Ҳамон қоидаи Phase 5–8: корбар ҳеҷ гоҳ матни хоми серверро намебинад —
// калиди намоиш ҳамеша аз рӯи `code` сохта мешавад.
//
// Рӯйхати кодҳо аз `@buildhub/types` (`CUSTOMER_PORTAL_DOMAIN_ERROR_CODES`)
// меояд, ки худи он бо `apps/common/api/errors.py` дар тести қарордоди
// api-client дуҷониба муқоиса мешавад. Матн аз луғати АЛЛАКАЙ мавҷудаи
// `customerPortal.errors.*` гирифта мешавад — ҳамон кодҳо дар ҳарду сарҳад
// маънои якхела доранд, бинобар ин луғати дуюм сохта НАМЕШАВАД.

import { useCallback, useMemo } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { DEFAULT_LOCALE, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import {
  CUSTOMER_PORTAL_DOMAIN_ERROR_CODES,
  type ApiErrorDetailField,
  type CustomerPortalDomainErrorCode,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import { customersText } from "./labels";

/** Калиди майдони «умумӣ» — ҳамон номе, ки DRF истифода мебарад. */
export const NON_FIELD_KEY = "non_field_errors";

const UNKNOWN_KEY = "customerPortal.errors.unknown";
const FORBIDDEN_KEY = "customerPortal.errors.permission_denied";
const NOT_FOUND_KEY = "customerPortal.errors.not_found";
const RATE_LIMIT_KEY = "customerPortal.errors.rate_limited";
const FALLBACK_FIELD_KEY = "customerPortal.errors.validation_error";

export const CUSTOMERS_ERROR_CODES = CUSTOMER_PORTAL_DOMAIN_ERROR_CODES;

export type CustomersKnownErrorCode = CustomerPortalDomainErrorCode;

const ERROR_CODE_SET: ReadonlySet<string> = new Set<string>(CUSTOMERS_ERROR_CODES);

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
 * `customer_stale_version`-и домени портал (`errors.py`, блоки Phase 9).
 * Гум кардани дуюмӣ маънои онро дошт, ки диалоги «нусхаи шумо кӯҳна аст»
 * маҳз дар экранҳои муштарӣ ҳеҷ гоҳ намекушояд.
 */
export function isStaleVersionError(error: unknown): error is ApiClientError {
  return (
    error instanceof ApiClientError &&
    (error.code === "stale_version" || error.code === "customer_stale_version")
  );
}

/** Ҳар навъи ихтилофи 409. */
export function isConflictError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 409;
}

/** Вайронии қоидаи домен (422) — такрор бемаъно аст, маълумот тағйир диҳед. */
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

/** Оё ин коди домени портал аст? */
export function isCustomersErrorCode(code: string): code is CustomersKnownErrorCode {
  return ERROR_CODE_SET.has(code);
}

/** `request_id`-и хато; сатри холӣ агар набошад. */
export function customersRequestId(error: unknown): string {
  return error instanceof ApiClientError ? error.requestId : "";
}

/** Калиди i18n барои паёми хато — функсияи СОФ. */
export function customersErrorKey(error: unknown): string {
  if (isNetworkError(error)) return UNKNOWN_KEY;

  if (error instanceof ApiClientError) {
    if (error.code) {
      const key = `customerPortal.errors.${error.code}`;
      if (isCustomersErrorCode(error.code)) return key;
      if (hasTranslation(DEFAULT_LOCALE, key)) return key;
    }
    if (error.status === 401 || error.status === 403) return FORBIDDEN_KEY;
    if (error.status === 404) return NOT_FOUND_KEY;
    if (error.status === 429) return RATE_LIMIT_KEY;
  }

  return UNKNOWN_KEY;
}

/** Паёми тайёри хато барои забони додашуда. */
export function customersErrorMessageFor(locale: Locale, error: unknown): string {
  return translate(locale, customersErrorKey(error));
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

/** Хатоҳои МАЙДОНҲО ҳамчун `{ майдон: паёми маҳаллисозишуда }`. */
export function customersFieldErrors(locale: Locale, error: unknown): Record<string, string> {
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
    const message = customersErrorMessageFor(locale, error);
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

export interface CustomersErrorHelpers {
  message: (error: unknown) => string;
  isStale: (error: unknown) => boolean;
  isConflict: (error: unknown) => boolean;
  isBusinessRule: (error: unknown) => boolean;
  isForbidden: (error: unknown) => boolean;
  isNotFound: (error: unknown) => boolean;
  fieldErrors: (error: unknown) => Record<string, string>;
  requestId: (error: unknown) => string;
  requiredPermission: (error: unknown) => string;
}

/** Ёрдамчиёни хато барои забони ҶОРӢ. Ҳама функсияҳо `unknown` мегиранд. */
export function useCustomersError(): CustomersErrorHelpers {
  const { locale } = useLocale();

  const message = useCallback(
    (error: unknown) =>
      error === null || error === undefined ? "" : customersErrorMessageFor(locale, error),
    [locale]
  );
  const fieldErrors = useCallback(
    (error: unknown) => customersFieldErrors(locale, error),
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
      requestId: customersRequestId,
      requiredPermission: requiredPermissionFromError,
    }),
    [fieldErrors, message]
  );
}

/** Паёми хато барои забони додашуда бо луғати маҳаллӣ ҳамчун fallback. */
export function customersErrorText(locale: Locale, error: unknown): string {
  const key = customersErrorKey(error);
  const text = translate(locale, key);
  return text === key ? customersText(locale, "customers.common.error") : text;
}

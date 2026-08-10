"use client";

// Коркарди ЯГОНАИ хатоҳои модули қувваи корӣ (Phase 8).
//
// Ҳамон қоидаи Phase 5–7: корбар ҳеҷ гоҳ матни хоми серверро намебинад —
// калиди намоиш ҳамеша аз рӯи `code` сохта мешавад ва аз луғати
// `@buildhub/i18n` (`workforce.errors.*`) гирифта мешавад.
//
// Рӯйхати кодҳо аз `@buildhub/types` (`WORKFORCE_DOMAIN_ERROR_CODES`) меояд,
// ки худи он бо `apps/common/api/errors.py` дар тести қарордоди api-client
// дуҷониба муқоиса мешавад — такрори дастӣ ин ҷо ду манбаи ҳақиқат месохт.

import { useCallback, useMemo } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { DEFAULT_LOCALE, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import {
  WORKFORCE_DOMAIN_ERROR_CODES,
  type ApiErrorDetailField,
  type WorkforceDomainErrorCode,
} from "@buildhub/types";
import { useLocale } from "../../../locale";

/** Калиди майдони «умумӣ» — ҳамон номе, ки DRF истифода мебарад. */
export const NON_FIELD_KEY = "non_field_errors";

const UNKNOWN_KEY = "workforce.errors.unknown";
const FORBIDDEN_KEY = "workforce.errors.permission_denied";
const NOT_FOUND_KEY = "workforce.errors.not_found";
const RATE_LIMIT_KEY = "workforce.errors.rate_limited";
const FALLBACK_FIELD_KEY = "workforce.errors.validation_error";

/** 32 коди хатои ДОМЕНИИ workforce — аз пакети типҳо, на нусхаи дастӣ. */
export const WORKFORCE_ERROR_CODES = WORKFORCE_DOMAIN_ERROR_CODES;

export type WorkforceKnownErrorCode = WorkforceDomainErrorCode;

const ERROR_CODE_SET: ReadonlySet<string> = new Set<string>(WORKFORCE_ERROR_CODES);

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

/** Ҳар навъи ихтилофи 409 (масалан `team_member_duplicate`). */
export function isConflictError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 409;
}

/**
 * Вайронии қоидаи домен (422): гузариши манъшуда, overlap, варақаи қулфшуда
 * ва ғ. Барои онҳо «такрор» бемаъно аст — корбар бояд МАЪЛУМОТРО тағйир диҳад.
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

/** Оё ин коди домени workforce аст? */
export function isWorkforceErrorCode(code: string): code is WorkforceKnownErrorCode {
  return ERROR_CODE_SET.has(code);
}

/** `request_id`-и хато; сатри холӣ агар набошад. */
export function workforceRequestId(error: unknown): string {
  return error instanceof ApiClientError ? error.requestId : "";
}

/**
 * Калиди i18n барои паёми хато — функсияи СОФ.
 *
 * Тартиб: коди домен -> калиди мавҷуда (`hasTranslation`) -> статуси HTTP ->
 * шабака -> unknown.
 */
export function workforceErrorKey(error: unknown): string {
  if (isNetworkError(error)) return UNKNOWN_KEY;

  if (error instanceof ApiClientError) {
    if (error.code) {
      if (isWorkforceErrorCode(error.code)) return `workforce.errors.${error.code}`;
      const key = `workforce.errors.${error.code}`;
      if (hasTranslation(DEFAULT_LOCALE, key)) return key;
    }
    if (error.status === 401 || error.status === 403) return FORBIDDEN_KEY;
    if (error.status === 404) return NOT_FOUND_KEY;
    if (error.status === 429) return RATE_LIMIT_KEY;
  }

  return UNKNOWN_KEY;
}

/** Паёми тайёри хато барои забони додашуда. */
export function workforceErrorMessageFor(locale: Locale, error: unknown): string {
  return translate(locale, workforceErrorKey(error));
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
 * Барои массиви валидатсия паёми умумии `validation_error` истифода мешавад,
 * ва барои `AppError` — паёми худи хато (масалан «сабаб ҳатмист» ба майдони
 * `reason` меафтад).
 */
export function workforceFieldErrors(locale: Locale, error: unknown): Record<string, string> {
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
    const message = workforceErrorMessageFor(locale, error);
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

export interface WorkforceErrorHelpers {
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
export function useWorkforceError(): WorkforceErrorHelpers {
  const { locale } = useLocale();

  const message = useCallback(
    (error: unknown) =>
      error === null || error === undefined ? "" : workforceErrorMessageFor(locale, error),
    [locale]
  );
  const fieldErrors = useCallback(
    (error: unknown) => workforceFieldErrors(locale, error),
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
      requestId: workforceRequestId,
      requiredPermission: requiredPermissionFromError,
    }),
    [fieldErrors, message]
  );
}

"use client";

// Коркарди ЯГОНАИ хатоҳои модули таҷҳизот (Phase 6.8).
//
// Ҳамон қарордоди `features/construction/shared/errors.ts`: корбар ҳеҷ гоҳ
// матни хоми серверро намебинад — калиди намоиш аз рӯи `code` сохта мешавад
// ва аз луғати `@buildhub/i18n` (`equipment.errors.*`) гирифта мешавад.
//
// Envelope-и backend: {"error": {"code", "message", "details", "request_id"}};
// `ApiClientError` онро аллакай parse кардааст.

import { useCallback, useMemo } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { DEFAULT_LOCALE, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import type { ApiErrorDetailField } from "@buildhub/types";
import { useLocale } from "../../../locale";

/** Калиди майдони «умумӣ» — ҳамон номе, ки DRF истифода мебарад. */
export const NON_FIELD_KEY = "non_field_errors";

const UNKNOWN_KEY = "equipment.errors.unknown";
const NETWORK_KEY = "equipment.errors.network";
const FORBIDDEN_KEY = "equipment.errors.forbidden";
const NOT_FOUND_KEY = "equipment.errors.notFound";
const RATE_LIMIT_KEY = "equipment.errors.rate_limit_exceeded";
const FALLBACK_FIELD_KEY = "equipment.errors.validation_error";

/**
 * Кодҳои ДОМЕНИИ таҷҳизот — аз `apps/common/api/errors.py` (блоки Phase 6).
 *
 * Рӯйхат ОШКОРО аст, на `hasTranslation`-и танҳо: ҳар код калиди
 * `equipment.errors.<code>`-и худро талаб мекунад ва тест инро месанҷад.
 */
export const EQUIPMENT_ERROR_CODES = [
  "equipment_not_available",
  "equipment_already_assigned",
  "equipment_maintenance_due",
] as const;

export type EquipmentKnownErrorCode = (typeof EQUIPMENT_ERROR_CODES)[number];

const ERROR_CODE_SET: ReadonlySet<string> = new Set<string>(EQUIPMENT_ERROR_CODES);

// --- предикатҳои соф ---------------------------------------------------------

/** Бекоркунии дархост хато НЕСТ — онро худи мо оғоз кардем. */
export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/** Хатои шабака: сервер умуман ҷавоб надод (`fetch` -> `TypeError`). */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof ApiClientError) return false;
  if (isAbortError(error)) return false;
  return error instanceof TypeError;
}

/** Ихтилофи ВЕРСИЯ (optimistic locking) — танҳо `stale_version`. */
export function isStaleVersionError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.code === "stale_version";
}

/** Ҳар навъи ихтилофи 409. */
export function isConflictError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 409;
}

/**
 * Ихтилофи 409-и ДОМЕН (масалан ҳазфи категорияи серtaҷҳизот): «саҳифаро нав
 * кунед ва такрор кунед» ин ҷо кӯмак намекунад — сабаб дар маълумот аст.
 */
export function isDomainConflictError(error: unknown): error is ApiClientError {
  return isConflictError(error) && !isStaleVersionError(error);
}

/** Вайронии қоидаи домен (422) — корбар бояд МАЪЛУМОТРО тағйир диҳад. */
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

/** Оё ин коди домении таҷҳизот аст? */
export function isEquipmentErrorCode(code: string): code is EquipmentKnownErrorCode {
  return ERROR_CODE_SET.has(code);
}

/** `request_id` барои муроҷиат ба дастгирӣ; сатри холӣ агар набошад. */
export function equipmentRequestId(error: unknown): string {
  return error instanceof ApiClientError ? error.requestId : "";
}

/**
 * Калиди i18n барои паёми хато — функсияи СОФ.
 *
 * Тартиб: коди домен -> `equipment.errors.<code>`-и мавҷуда -> статуси HTTP
 * (401/403/404/429/0) -> шабака -> `unknown`.
 */
export function equipmentErrorKey(error: unknown): string {
  if (isNetworkError(error)) return NETWORK_KEY;

  if (error instanceof ApiClientError) {
    if (error.code) {
      if (isEquipmentErrorCode(error.code)) return `equipment.errors.${error.code}`;
      const key = `equipment.errors.${error.code}`;
      if (hasTranslation(DEFAULT_LOCALE, key)) return key;
    }
    if (error.status === 401 || error.status === 403) return FORBIDDEN_KEY;
    if (error.status === 404) return NOT_FOUND_KEY;
    if (error.status === 429) return RATE_LIMIT_KEY;
    if (error.status === 0) return NETWORK_KEY;
  }

  return UNKNOWN_KEY;
}

/** Паёми тайёри хато барои забони додашуда. */
export function equipmentErrorMessageFor(locale: Locale, error: unknown): string {
  return translate(locale, equipmentErrorKey(error));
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
 * Барои массиви валидатсияи DRF паёми умумии `validation_error` меравад
 * (луғати equipment калидҳои ҷузъии validation надорад); барои `AppError`
 * паём аз рӯи `code`-и худи хато меояд, зеро сабаб ба тамоми амал тааллуқ
 * дорад (масалан `usage_log`-и ғайримонотонӣ).
 */
export function equipmentFieldErrors(locale: Locale, error: unknown): Record<string, string> {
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
    const message = equipmentErrorMessageFor(locale, error);
    for (const name of names) result[name] = message;
  }

  return result;
}

/** Иҷозати ЛОЗИМӢ аз `details.required_permission`, агар backend гуфта бошад. */
export function requiredPermissionFromError(error: unknown): string {
  if (!(error instanceof ApiClientError)) return "";
  const { details } = error;
  if (details === null || details === undefined || Array.isArray(details)) return "";
  if (typeof details !== "object") return "";
  const value = (details as Record<string, unknown>).required_permission;
  return typeof value === "string" ? value : "";
}

// --- hook --------------------------------------------------------------------

export interface EquipmentErrorHelpers {
  message: (error: unknown) => string;
  isStale: (error: unknown) => boolean;
  isConflict: (error: unknown) => boolean;
  isDomainConflict: (error: unknown) => boolean;
  isBusinessRule: (error: unknown) => boolean;
  isNotFound: (error: unknown) => boolean;
  isForbidden: (error: unknown) => boolean;
  fieldErrors: (error: unknown) => Record<string, string>;
  requestId: (error: unknown) => string;
  requiredPermission: (error: unknown) => string;
}

/** Ёрдамчиёни хато барои забони ҶОРӢ. */
export function useEquipmentError(): EquipmentErrorHelpers {
  const { locale } = useLocale();

  const message = useCallback(
    (error: unknown) =>
      error === null || error === undefined ? "" : equipmentErrorMessageFor(locale, error),
    [locale]
  );
  const fieldErrors = useCallback(
    (error: unknown) => equipmentFieldErrors(locale, error),
    [locale]
  );

  return useMemo(
    () => ({
      message,
      isStale: isStaleVersionError,
      isConflict: isConflictError,
      isDomainConflict: isDomainConflictError,
      isBusinessRule: isBusinessRuleError,
      isNotFound: isNotFoundError,
      isForbidden: isForbiddenError,
      fieldErrors,
      requestId: equipmentRequestId,
      requiredPermission: requiredPermissionFromError,
    }),
    [fieldErrors, message]
  );
}

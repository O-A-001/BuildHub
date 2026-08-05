"use client";

// Коркарди ЯГОНАИ хатоҳои модули анбор (Phase 6).
//
// Ҳамон нақшаи `features/construction/shared/errors.ts`: корбар ҳеҷ гоҳ матни
// хоми серверро намебинад — калиди намоиш аз рӯи `code` сохта мешавад ва аз
// луғати `@buildhub/i18n` (`warehouse.errors.<code>`) гирифта мешавад.
//
// *** ЧАРО РӮЙХАТИ КОДҲО ОШКОРО АСТ ***
// Рӯйхат аз `packages/types/src/warehouse/common.ts`
// (`WarehouseDomainErrorCode`) меояд, ки худи он аз
// `apps/common/api/errors.py` (блоки «Phase 6») навишта шудааст. Коди
// ҲАҚИҚИИ backend набояд хомӯшона ба `unknown` афтад.

import { useCallback, useMemo } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { DEFAULT_LOCALE, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import type { ApiErrorDetailField, WarehouseDomainErrorCode } from "@buildhub/types";
import { useLocale } from "../../../locale";

/** Калиди майдони «умумӣ» — ҳамон номе, ки DRF истифода мебарад. */
export const NON_FIELD_KEY = "non_field_errors";

const UNKNOWN_KEY = "warehouse.errors.unknown";
const NETWORK_KEY = "warehouse.errors.network";
const FORBIDDEN_KEY = "warehouse.errors.forbidden";
const NOT_FOUND_KEY = "warehouse.errors.notFound";
const RATE_LIMIT_KEY = "warehouse.errors.rate_limit_exceeded";
const FALLBACK_FIELD_KEY = "warehouse.common.validation.invalid";

/**
 * ҲАМАИ 18 коди хатои домении анбор — айнан `WarehouseDomainErrorCode`.
 * Ҳар унсур калиди `warehouse.errors.<code>`-и худро дар луғат дорад.
 */
export const WAREHOUSE_ERROR_CODES = [
  "material_not_found",
  "material_unit_invalid",
  "unit_conversion_invalid",
  "warehouse_not_found",
  "warehouse_location_invalid",
  "stock_insufficient",
  "stock_negative_not_allowed",
  "stock_movement_already_posted",
  "stock_movement_reversal_invalid",
  "stock_transfer_invalid",
  "stock_count_already_posted",
  "goods_receipt_over_receipt",
  "goods_receipt_already_posted",
  "receiving_inspection_failed",
  "material_issue_insufficient_stock",
  "material_consumption_exceeds_issued",
  "material_return_invalid",
  "warehouse_wrong_tenant",
] as const satisfies readonly WarehouseDomainErrorCode[];

export type WarehouseErrorCode = (typeof WAREHOUSE_ERROR_CODES)[number];

const ERROR_CODE_SET: ReadonlySet<string> = new Set<string>(WAREHOUSE_ERROR_CODES);

/**
 * Кодҳои 409, ки ихтилофи ДОМЕНанд, на ихтилофи версия.
 *
 * Барои онҳо маслиҳати «саҳифаро нав кунед ва такрор кунед» НОДУРУСТ аст:
 * ҳуҷҷат аллакай пост шудааст ва такрор ҳамон натиҷаро медиҳад. Маҳз ҳамин
 * ҷудокунӣ диалоги ихтилофи версияро аз кушода шудани нобаҷо нигоҳ медорад.
 */
export const WAREHOUSE_DOMAIN_CONFLICT_CODES = [
  "stock_movement_already_posted",
  "goods_receipt_already_posted",
  "stock_count_already_posted",
] as const;

const DOMAIN_CONFLICT_SET: ReadonlySet<string> = new Set<string>(
  WAREHOUSE_DOMAIN_CONFLICT_CODES
);

/** Коди валидатсияи DRF -> калиди i18n (`warehouse.common.validation.*`). */
const FIELD_CODE_KEYS: Readonly<Record<string, string>> = {
  required: "warehouse.common.validation.required",
  null: "warehouse.common.validation.required",
  blank: "warehouse.common.validation.emptyNotAllowed",
  empty: "warehouse.common.validation.emptyNotAllowed",
  invalid: "warehouse.common.validation.invalid",
  invalid_choice: "warehouse.common.validation.selectValue",
  does_not_exist: "warehouse.common.validation.invalid",
  incorrect_type: "warehouse.common.validation.invalid",
  unique: "warehouse.common.validation.duplicateValue",
  duplicate: "warehouse.common.validation.duplicateValue",
  max_length: "warehouse.common.validation.tooLong",
  max_value: "warehouse.common.validation.tooLarge",
  min_value: "warehouse.common.validation.tooSmall",
  max_digits: "warehouse.common.validation.tooLarge",
  max_whole_digits: "warehouse.common.validation.tooLarge",
  max_decimal_places: "warehouse.common.validation.invalid",
  max_string_length: "warehouse.common.validation.tooLong",
  not_a_number: "warehouse.common.validation.notANumber",
  negative: "warehouse.common.validation.negativeNotAllowed",
  date: "warehouse.common.validation.invalidDate",
  datetime: "warehouse.common.validation.invalidDate",
  invalid_date: "warehouse.common.validation.invalidDate",
  reason_required: "warehouse.common.validation.reasonRequired",
};

// --- предикатҳои соф ---------------------------------------------------------

/** Бекоркунии дархост хато нест — онро худи мо оғоз кардем. */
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

/** Ҳар навъи 409. */
export function isConflictError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 409;
}

/** Ихтилофи 409-и ДОМЕН: такрор кардан кӯмак намекунад. */
export function isDomainConflictError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && DOMAIN_CONFLICT_SET.has(error.code);
}

/** Вайронии қоидаи домен (422): корбар бояд МАЪЛУМОТРО тағйир диҳад. */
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

/** Оё ин коди домени анбор аст? */
export function isWarehouseErrorCode(code: string): code is WarehouseErrorCode {
  return ERROR_CODE_SET.has(code);
}

/** `request_id`-и хато; сатри холӣ агар набошад. */
export function warehouseRequestId(error: unknown): string {
  return error instanceof ApiClientError ? error.requestId : "";
}

/**
 * Калиди i18n барои паёми хато. Функсияи СОФ — ҳам компонент, ҳам тест онро
 * бе контекст истифода мебаранд.
 */
export function warehouseErrorKey(error: unknown): string {
  if (isNetworkError(error)) return NETWORK_KEY;

  if (error instanceof ApiClientError) {
    if (error.code) {
      if (isWarehouseErrorCode(error.code)) return `warehouse.errors.${error.code}`;
      const key = `warehouse.errors.${error.code}`;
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
export function warehouseErrorMessageFor(locale: Locale, error: unknown): string {
  return translate(locale, warehouseErrorKey(error));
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
export function warehouseFieldErrors(locale: Locale, error: unknown): Record<string, string> {
  if (!(error instanceof ApiClientError)) return {};
  const { details } = error;
  if (details === null || details === undefined) return {};

  const result: Record<string, string> = {};

  if (Array.isArray(details)) {
    for (const entry of details) {
      if (!isDetailField(entry)) continue;
      const field = entry.field === "" ? NON_FIELD_KEY : entry.field;
      if (result[field] !== undefined) continue;
      const key = FIELD_CODE_KEYS[entry.code] ?? FALLBACK_FIELD_KEY;
      result[field] = translate(locale, key);
    }
    return result;
  }

  if (typeof details === "object") {
    const names = namesFromObject(details);
    if (names.length === 0) return {};
    const message = warehouseErrorMessageFor(locale, error);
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

export interface WarehouseErrorHelpers {
  /** Паёми тайёри намоиш; барои `null`/`undefined` сатри холӣ. */
  message: (error: unknown) => string;
  isStale: (error: unknown) => boolean;
  isConflict: (error: unknown) => boolean;
  isDomainConflict: (error: unknown) => boolean;
  isBusinessRule: (error: unknown) => boolean;
  isForbidden: (error: unknown) => boolean;
  isNotFound: (error: unknown) => boolean;
  fieldErrors: (error: unknown) => Record<string, string>;
  requestId: (error: unknown) => string;
  requiredPermission: (error: unknown) => string;
}

/** Ёрдамчиёни хато барои забони ҶОРӢ. */
export function useWarehouseError(): WarehouseErrorHelpers {
  const { locale } = useLocale();

  const message = useCallback(
    (error: unknown) =>
      error === null || error === undefined ? "" : warehouseErrorMessageFor(locale, error),
    [locale]
  );
  const fieldErrors = useCallback(
    (error: unknown) => warehouseFieldErrors(locale, error),
    [locale]
  );

  return useMemo(
    () => ({
      message,
      isStale: isStaleVersionError,
      isConflict: isConflictError,
      isDomainConflict: isDomainConflictError,
      isBusinessRule: isBusinessRuleError,
      isForbidden: isForbiddenError,
      isNotFound: isNotFoundError,
      fieldErrors,
      requestId: warehouseRequestId,
      requiredPermission: requiredPermissionFromError,
    }),
    [fieldErrors, message]
  );
}

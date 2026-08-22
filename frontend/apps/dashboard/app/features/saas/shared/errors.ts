"use client";

// Коркарди ЯГОНАИ хатоҳои платформаи SaaS (Phase 11).
//
// Ҳамон қоидаи Phase 5–10: корбар ҳеҷ гоҳ матни хоми серверро намебинад —
// калиди намоиш ҳамеша аз рӯи `code` сохта мешавад ва аз луғати
// `@buildhub/i18n` (`saas.errors.*`) гирифта мешавад.
//
// *** ЧАРО РӮЙХАТИ КОДҲО ИН ҶО ДАСТӢ АСТ ***
// `@buildhub/types` ҳанӯз `SAAS_DOMAIN_ERROR_CODES`-ро надорад (домени
// `subscriptions` дар мавҷи W0 танҳо модел ва кодҳои хато дорад). Рӯйхат
// АЙНАН аз блоки «Phase 11: saas platform»-и `backend/apps/common/api/errors.py`
// гирифта шудааст; ҳамин рӯйхат дар `packages/i18n/src/saas/__tests__` низ
// ДАСТӢ такрор мешавад. Вақте ки типи мошинӣ пайдо шавад, ин собит ба он як
// сатр иваз мешавад.
//
// *** ДУ КОДИ «STALE» ***
// Транспорт `stale_version`-ро мефиристад, домени SaaS — `saas_stale_version`.
// `isStaleVersionError` ҲАРДУРО мешиносад: вагарна диалоги «саҳифаро нав
// кунед» вобаста ба он, ки кадом қабат хаторо партофт, як бор мебаромад ва як
// бор не.

import { useCallback, useMemo } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { DEFAULT_LOCALE, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import type { ApiErrorDetailField } from "@buildhub/types";
import { useLocale } from "../../../locale";

/** Калиди майдони «умумӣ» — ҳамон номе, ки DRF истифода мебарад. */
export const NON_FIELD_KEY = "non_field_errors";

const UNKNOWN_KEY = "saas.errors.unknown";
const FORBIDDEN_KEY = "saas.errors.permission_denied";
const NOT_FOUND_KEY = "saas.errors.not_found";
const RATE_LIMIT_KEY = "saas.errors.rate_limited";
const FALLBACK_FIELD_KEY = "saas.errors.validation_error";

/** 12 коди хатои ДОМЕНИИ Phase 11 (блоки `# --- Phase 11: saas platform ---`). */
export const SAAS_ERROR_CODES = [
  "plan_not_found",
  "plan_limit_reached",
  "feature_not_available",
  "subscription_required",
  "subscription_expired",
  "subscription_not_found",
  "trial_expired",
  "invalid_plan_change",
  "downgrade_usage_exceeded",
  "usage_metric_unknown",
  "saas_wrong_tenant",
  "saas_stale_version",
] as const;

export type SaasKnownErrorCode = (typeof SAAS_ERROR_CODES)[number];

const ERROR_CODE_SET: ReadonlySet<string> = new Set<string>(SAAS_ERROR_CODES);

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

/** Ихтилофи ВЕРСИЯ — ҳам коди умумӣ ва ҳам коди домени SaaS. */
export function isStaleVersionError(error: unknown): error is ApiClientError {
  return (
    error instanceof ApiClientError &&
    (error.code === "stale_version" || error.code === "saas_stale_version")
  );
}

/** Ҳар навъи ихтилофи 409. */
export function isConflictError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 409;
}

/** Вайронии қоидаи домен (422) — такрор натиҷаро тағйир намедиҳад. */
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

/** Оё ин коди домени SaaS аст? */
export function isSaasErrorCode(code: string): code is SaasKnownErrorCode {
  return ERROR_CODE_SET.has(code);
}

/**
 * `422 billing_profile_required` — ҲОЛАТИ МУНТАЗИРА, на хато.
 *
 * *** ЧАРО ИН ПРЕДИКАТИ ҶУДО ЛОЗИМ АСТ ***
 * `GET /billing/profile/` барои ширкате, ки ҳанӯз реквизит надорад, маҳз ин
 * кодро мебарорад ва backend онро ошкоро ҳамчун «UI бояд ФОРМА кушояд»
 * тавсиф мекунад (`views_billing.BillingProfileView.get`) — на ҳамчун «ёфт
 * нашуд». Бе ин ҷудокунӣ саҳифа ба ҳолати умумии хато меафтод ва корбари
 * ширкати НАВ ба ҷои холӣ мерасид, дар ҳоле ки гардиши ҳисобнома маҳз аз
 * ҳамин форма вобаста аст (`services_billing.require_profile`).
 */
export function isBillingProfileMissingError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.code === "billing_profile_required";
}

// --- ҳудуди план -------------------------------------------------------------

/**
 * Тафсилоти `plan_limit_reached` — маҳз ҳамон сохте, ки backend ваъда додааст:
 * `{resource, current, limit, upgrade_required}`.
 */
export interface SaasPlanLimitDetails {
  /** Коди метрика (`users`, `projects`, …) — ба луғат мегузарад, на ба экран. */
  resource: string;
  current: number | null;
  limit: number | null;
  upgradeRequired: boolean;
}

function detailRecord(error: unknown): Record<string, unknown> | null {
  if (!(error instanceof ApiClientError)) return null;
  const { details } = error;
  if (details === null || details === undefined || Array.isArray(details)) return null;
  if (typeof details !== "object") return null;
  return details as Record<string, unknown>;
}

function numberOrNull(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * 409 `plan_limit_reached` — ягона хатои Phase 11, ки корбар онро ХУДАШ ҳал
 * карда метавонад (план такмил дода мешавад).
 *
 * `details` ҳатмӣ НЕСТ: агар backend онро нафиристад, `null` бармегардад ва
 * UI ҳамон паёми умумиро бе рақамҳо нишон медиҳад — сохтани рақами тахминӣ
 * аз набудани он бадтар мебуд.
 */
export function planLimitDetails(error: unknown): SaasPlanLimitDetails | null {
  if (!isPlanLimitError(error)) return null;
  const record = detailRecord(error);
  if (record === null) return null;
  const resource = typeof record.resource === "string" ? record.resource : "";
  if (resource === "") return null;
  return {
    resource,
    current: numberOrNull(record.current),
    limit: numberOrNull(record.limit),
    upgradeRequired: record.upgrade_required === true,
  };
}

/** Ҳадди плани ҷорӣ пур шуд (`plan_limit_reached`, 409). */
export function isPlanLimitError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.code === "plan_limit_reached";
}

/**
 * Имконият дар план нест.
 *
 * Ҳарду коди backend ин ҷоянд: `feature_not_available` (403 — план имконият
 * надорад) ва `subscription_required` (403 — обуна умуман нест). Барои
 * корбар ҳарду як маъно доранд: «ин бахш бо плани ҷорӣ кушода намешавад».
 */
export function isFeatureUnavailableError(error: unknown): error is ApiClientError {
  return (
    error instanceof ApiClientError &&
    (error.code === "feature_not_available" || error.code === "subscription_required")
  );
}

/** Обуна ба охир расид ё trial хотима ёфт — планро нав кардан лозим. */
export function isSubscriptionExpiredError(error: unknown): error is ApiClientError {
  return (
    error instanceof ApiClientError &&
    (error.code === "subscription_expired" || error.code === "trial_expired")
  );
}

/** `request_id`-и хато; сатри холӣ агар набошад. */
export function saasRequestId(error: unknown): string {
  return error instanceof ApiClientError ? error.requestId : "";
}

/**
 * Калиди i18n барои паёми хато — функсияи СОФ.
 *
 * Тартиб: коди домен -> калиди мавҷуда (`hasTranslation`) -> статуси HTTP ->
 * шабака -> unknown.
 */
export function saasErrorKey(error: unknown): string {
  if (isNetworkError(error)) return UNKNOWN_KEY;

  if (error instanceof ApiClientError) {
    if (error.code) {
      if (isSaasErrorCode(error.code)) return `saas.errors.${error.code}`;
      const key = `saas.errors.${error.code}`;
      if (hasTranslation(DEFAULT_LOCALE, key)) return key;
    }
    if (error.status === 401 || error.status === 403) return FORBIDDEN_KEY;
    if (error.status === 404) return NOT_FOUND_KEY;
    if (error.status === 429) return RATE_LIMIT_KEY;
  }

  return UNKNOWN_KEY;
}

/** Паёми тайёри хато барои забони додашуда. */
export function saasErrorMessageFor(locale: Locale, error: unknown): string {
  return translate(locale, saasErrorKey(error));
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
export function saasFieldErrors(locale: Locale, error: unknown): Record<string, string> {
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
    const message = saasErrorMessageFor(locale, error);
    for (const name of names) result[name] = message;
  }

  return result;
}

/** Иҷозати ЛОЗИМӢ аз `details`, агар backend онро гуфта бошад. */
export function requiredPermissionFromError(error: unknown): string {
  const record = detailRecord(error);
  if (record === null) return "";
  const value = record.required_permission;
  return typeof value === "string" ? value : "";
}

// --- hook --------------------------------------------------------------------

export interface SaasErrorHelpers {
  message: (error: unknown) => string;
  isStale: (error: unknown) => boolean;
  isConflict: (error: unknown) => boolean;
  isBusinessRule: (error: unknown) => boolean;
  isForbidden: (error: unknown) => boolean;
  isNotFound: (error: unknown) => boolean;
  isPlanLimit: (error: unknown) => boolean;
  isFeatureUnavailable: (error: unknown) => boolean;
  isSubscriptionExpired: (error: unknown) => boolean;
  planLimit: (error: unknown) => SaasPlanLimitDetails | null;
  fieldErrors: (error: unknown) => Record<string, string>;
  /** `request_id`-и сервер — ҳар ҳолати хато онро НИШОН медиҳад. */
  requestId: (error: unknown) => string;
  requiredPermission: (error: unknown) => string;
}

/** Ёрдамчиёни хато барои забони ҶОРӢ. Ҳама функсияҳо `unknown` мегиранд. */
export function useSaasError(): SaasErrorHelpers {
  const { locale } = useLocale();

  const message = useCallback(
    (error: unknown) =>
      error === null || error === undefined ? "" : saasErrorMessageFor(locale, error),
    [locale]
  );
  const fieldErrors = useCallback((error: unknown) => saasFieldErrors(locale, error), [locale]);

  return useMemo(
    () => ({
      message,
      isStale: isStaleVersionError,
      isConflict: isConflictError,
      isBusinessRule: isBusinessRuleError,
      isForbidden: isForbiddenError,
      isNotFound: isNotFoundError,
      isPlanLimit: isPlanLimitError,
      isFeatureUnavailable: isFeatureUnavailableError,
      isSubscriptionExpired: isSubscriptionExpiredError,
      planLimit: planLimitDetails,
      fieldErrors,
      requestId: saasRequestId,
      requiredPermission: requiredPermissionFromError,
    }),
    [fieldErrors, message]
  );
}

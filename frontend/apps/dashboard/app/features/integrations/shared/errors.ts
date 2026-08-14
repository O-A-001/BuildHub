"use client";

// Коркарди ЯГОНАи хатоҳои МАРКАЗИ ИНТЕГРАТСИЯ (Phase 12).
//
// Ҳамон қоидаи Phase 5–11: корбар ҳеҷ гоҳ матни хоми серверро намебинад —
// калиди намоиш ҳамеша аз рӯи `code` сохта мешавад ва аз луғати
// `@buildhub/i18n` (`integrations.errors.*`) гирифта мешавад.
//
// *** ДУ КОДИ «STALE» ***
// Транспорт `stale_version`-ро мефиристад, домени интегратсия —
// `integration_stale_version`. `isStaleVersionError` ҲАРДУРО мешиносад:
// вагарна диалоги «саҳифаро нав кунед» вобаста ба он, ки кадом қабат хаторо
// партофт, як бор мебаромад ва як бор не.
//
// *** ЧАРО `webhookForbidReason` ФУНКСИЯИ ҶУДОСТ ***
// Ин муҳимтарин UX-и модул аст. Дарвозаи SSRF ҳамеша ҳамон сохти
// `details = {field: "url", reason: "<code>"}`-ро медиҳад, ва маҳз `reason`
// ба маъмур мегӯяд, ЧӢ КОР кунад. Паёми умумии «URL қабул нашуд» ӯро дар
// доира мегардонд: суроғаро иваз мекунад, боз ҳамон паёмро мегирад ва ҳеҷ
// гоҳ намефаҳмад, ки сабаб дар схема, порт ё ҳалшавии DNS ба шабакаи дохилист.

import { useCallback, useMemo } from "react";
import { ApiClientError } from "@buildhub/api-client";
import {
  DEFAULT_LOCALE,
  hasTranslation,
  translate,
  webhookUrlReasonMessage,
  type Locale,
} from "@buildhub/i18n";
import { INTEGRATION_ERROR_CODES, type ApiErrorDetailField } from "@buildhub/types";
import { useLocale } from "../../../locale";

/** Калиди майдони «умумӣ» — ҳамон номе, ки DRF истифода мебарад. */
export const NON_FIELD_KEY = "non_field_errors";

const UNKNOWN_KEY = "integrations.errors.unknown";
const FORBIDDEN_KEY = "integrations.errors.permission_denied";
const NOT_FOUND_KEY = "integrations.errors.not_found";
const RATE_LIMIT_KEY = "integrations.errors.rate_limited";
const FALLBACK_FIELD_KEY = "integrations.errors.validation_error";

const ERROR_CODE_SET: ReadonlySet<string> = new Set<string>(INTEGRATION_ERROR_CODES);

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

/** Ихтилофи ВЕРСИЯ — ҳам коди умумӣ ва ҳам коди домен. */
export function isStaleVersionError(error: unknown): error is ApiClientError {
  return (
    error instanceof ApiClientError &&
    (error.code === "stale_version" || error.code === "integration_stale_version")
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

/**
 * Имконият дар план нест.
 *
 * Ҳамон ду коди Phase 11 (`feature_not_available` ва `subscription_required`):
 * барои корбар ҳарду як маъно доранд — «ин бахш бо плани ҷорӣ кушода
 * намешавад» — ва роҳи ҳал ЯК аст: каталоги планҳо.
 */
export function isFeatureLockedError(error: unknown): error is ApiClientError {
  return (
    error instanceof ApiClientError &&
    (error.code === "feature_not_available" || error.code === "subscription_required")
  );
}

/** Оё ин коди домени интегратсия аст? */
export function isIntegrationCode(code: string): boolean {
  return ERROR_CODE_SET.has(code);
}

/** `request_id`-и хато; сатри холӣ агар набошад. */
export function integrationRequestId(error: unknown): string {
  return error instanceof ApiClientError ? error.requestId : "";
}

// --- `details` --------------------------------------------------------------

function detailRecord(error: unknown): Record<string, unknown> | null {
  if (!(error instanceof ApiClientError)) return null;
  const { details } = error;
  if (details === null || details === undefined || Array.isArray(details)) return null;
  if (typeof details !== "object") return null;
  return details as Record<string, unknown>;
}

/**
 * Сабаби `422 webhook_url_forbidden` — сатри `details.reason`.
 *
 * Сатри холӣ маънои «ин хатои дигар аст» -ро дорад, на «сабаб номаълум»:
 * даъваткунанда бояд битавонад ин дуро фарқ кунад, вагарна ҳар хатои дигари
 * форма низ паёми SSRF мегирифт.
 */
export function webhookForbidReason(error: unknown): string {
  if (!(error instanceof ApiClientError) || error.code !== "webhook_url_forbidden") return "";
  const record = detailRecord(error);
  const reason = record === null ? null : record.reason;
  return typeof reason === "string" && reason !== "" ? reason : "unknown";
}

/** Кодҳои НОШИНОСИ доира аз `422 api_scope_unknown` (`details.unknown`). */
export function unknownScopes(error: unknown): string[] {
  if (!(error instanceof ApiClientError) || error.code !== "api_scope_unknown") return [];
  const record = detailRecord(error);
  const unknown = record === null ? null : record.unknown;
  return Array.isArray(unknown) ? unknown.filter((item): item is string => typeof item === "string") : [];
}

/** Кодҳои НОШИНОСИ рӯйдод аз `422 webhook_event_unknown` (`details.unknown`). */
export function unknownEvents(error: unknown): string[] {
  if (!(error instanceof ApiClientError) || error.code !== "webhook_event_unknown") return [];
  const record = detailRecord(error);
  const unknown = record === null ? null : record.unknown;
  return Array.isArray(unknown) ? unknown.filter((item): item is string => typeof item === "string") : [];
}

/**
 * Калидҳои РАДшудаи `settings` аз `422` бо `reason: "secret_like_key"`.
 *
 * Массиви холӣ маънои «ин хатои дигар аст»-ро дорад: даъваткунанда бояд
 * битавонад «сирр дар танзимот»-ро аз ҳар хатои дигари форма фарқ кунад.
 */
export function secretLikeSettingKeys(error: unknown): string[] {
  const record = detailRecord(error);
  if (record === null || record.reason !== "secret_like_key") return [];
  const keys = record.keys;
  return Array.isArray(keys) ? keys.filter((item): item is string => typeof item === "string") : [];
}

/**
 * Оё ин `409`-и «ин provider аллакай пайваст шудааст» аст.
 *
 * Аз `stale_version` ҶУДОСТ: он ҷо ҳалли кор «аз нав бор кун», ин ҷо —
 * «сатри мавҷударо таҳрир кун». Ҳарду 409-анд ва бо як паём омехта мешуданд.
 */
export function isDuplicateConnectionError(error: unknown): boolean {
  if (!isConflictError(error)) return false;
  const record = detailRecord(error);
  return record !== null && record.reason === "duplicate";
}

/** Иҷозати ЛОЗИМӢ аз `details`, агар backend онро гуфта бошад. */
export function requiredPermissionFromError(error: unknown): string {
  const record = detailRecord(error);
  if (record === null) return "";
  const value = record.required_permission;
  return typeof value === "string" ? value : "";
}

// --- калид ва паём -----------------------------------------------------------

/**
 * Калиди i18n барои паёми хато — функсияи СОФ.
 *
 * Тартиб: коди домен -> калиди мавҷуда (`hasTranslation`) -> статуси HTTP ->
 * шабака -> unknown.
 */
export function integrationErrorKey(error: unknown): string {
  if (isNetworkError(error)) return UNKNOWN_KEY;

  if (error instanceof ApiClientError) {
    if (error.code) {
      if (isIntegrationCode(error.code)) return `integrations.errors.${error.code}`;
      const key = `integrations.errors.${error.code}`;
      if (hasTranslation(DEFAULT_LOCALE, key)) return key;
    }
    if (error.status === 401 || error.status === 403) return FORBIDDEN_KEY;
    if (error.status === 404) return NOT_FOUND_KEY;
    if (error.status === 429) return RATE_LIMIT_KEY;
  }

  return UNKNOWN_KEY;
}

/**
 * Паёми тайёри хато барои забони додашуда.
 *
 * Барои `webhook_url_forbidden` паёми УМУМӢ бо ҷумлаи сабаб иваз мешавад:
 * «Ин суроға қабул намешавад» ба маъмур ҳеҷ чиз намегӯяд, «Танҳо порти 443
 * иҷозат дорад» бошад қадами баъдиро медиҳад.
 */
export function integrationErrorMessageFor(locale: Locale, error: unknown): string {
  const reason = webhookForbidReason(error);
  if (reason !== "") return webhookUrlReasonMessage(locale, reason);
  return translate(locale, integrationErrorKey(error));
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
export function integrationFieldErrors(
  locale: Locale,
  error: unknown
): Record<string, string> {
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
    const message = integrationErrorMessageFor(locale, error);
    for (const name of names) result[name] = message;
  }

  return result;
}

// --- hook --------------------------------------------------------------------

export interface IntegrationErrorHelpers {
  message: (error: unknown) => string;
  isStale: (error: unknown) => boolean;
  isConflict: (error: unknown) => boolean;
  isBusinessRule: (error: unknown) => boolean;
  isForbidden: (error: unknown) => boolean;
  isNotFound: (error: unknown) => boolean;
  isFeatureLocked: (error: unknown) => boolean;
  /** Сабаби SSRF ё сатри холӣ, агар хато аз дарвоза набошад. */
  urlReason: (error: unknown) => string;
  unknownScopes: (error: unknown) => string[];
  unknownEvents: (error: unknown) => string[];
  /** Калидҳои `settings`, ки backend ҳамчун сирр рад кард. */
  secretLikeKeys: (error: unknown) => string[];
  isDuplicateConnection: (error: unknown) => boolean;
  fieldErrors: (error: unknown) => Record<string, string>;
  /** `request_id`-и сервер — ҳар ҳолати хато онро НИШОН медиҳад. */
  requestId: (error: unknown) => string;
  requiredPermission: (error: unknown) => string;
}

/** Ёрдамчиёни хато барои забони ҶОРӢ. Ҳама функсияҳо `unknown` мегиранд. */
export function useIntegrationError(): IntegrationErrorHelpers {
  const { locale } = useLocale();

  const message = useCallback(
    (error: unknown) =>
      error === null || error === undefined ? "" : integrationErrorMessageFor(locale, error),
    [locale]
  );
  const fieldErrors = useCallback(
    (error: unknown) => integrationFieldErrors(locale, error),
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
      isFeatureLocked: isFeatureLockedError,
      urlReason: webhookForbidReason,
      unknownScopes,
      unknownEvents,
      secretLikeKeys: secretLikeSettingKeys,
      isDuplicateConnection: isDuplicateConnectionError,
      fieldErrors,
      requestId: integrationRequestId,
      requiredPermission: requiredPermissionFromError,
    }),
    [fieldErrors, message]
  );
}

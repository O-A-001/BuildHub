"use client";

// Коркарди ЯГОНАи хатоҳои МАРКАЗИ ОГОҲИНОМА (Phase 14).
//
// Ҳамон қоидаи Phase 5–13: корбар ҳеҷ гоҳ матни хоми серверро намебинад —
// калиди намоиш ҳамеша аз рӯи `code` сохта мешавад ва аз луғати
// `@buildhub/i18n` (`notifications.errors.*`) гирифта мешавад.

import { useCallback, useMemo } from "react";
import { ApiClientError } from "@buildhub/api-client";
import {
  DEFAULT_LOCALE,
  hasTranslation,
  notificationsErrorMessage,
  translate,
  type Locale,
} from "@buildhub/i18n";
import { isNotificationErrorCode } from "@buildhub/types";
import { useLocale } from "../../../locale";

const UNKNOWN_KEY = "notifications.errors.unknown";
const FORBIDDEN_KEY = "notifications.errors.permission_denied";
const NOT_FOUND_KEY = "notifications.errors.not_found";
const RATE_LIMIT_KEY = "notifications.errors.rate_limited";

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

/** Дастрасӣ манъ (401/403). */
export function isForbiddenError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && (error.status === 403 || error.status === 401);
}

/** Сатр ёфт нашуд (404). */
export function isNotFoundError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 404;
}

/** Ҳадди дархост пур шуд (429). */
export function isRateLimitedError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && (error.status === 429 || error.code === "rate_limited");
}

/** Вайронии қоидаи домен (422) — такрор натиҷаро тағйир намедиҳад. */
export function isBusinessRuleError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 422;
}

/** Оё ин коди домени маркази огоҳинома аст? */
export function isNotificationCode(code: string): boolean {
  return isNotificationErrorCode(code);
}

/** `request_id`-и хато; сатри холӣ агар набошад. */
export function notificationRequestId(error: unknown): string {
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

/** Иҷозати ЛОЗИМӢ аз `details`, агар backend онро гуфта бошад. */
export function requiredPermissionFromError(error: unknown): string {
  const record = detailRecord(error);
  if (record === null) return "";
  const value = record.required_permission;
  return typeof value === "string" ? value : "";
}

/**
 * Хатоҳои МАЙДОНҲО ҳамчун `{ майдон: паёми маҳаллисозишуда }`.
 *
 * *** ЧАРО МАҲЗ ИН ДОМЕН ОНРО ЛОЗИМ ДОРАД ***
 * `PreferenceUpsertSerializer.validate` хатоҳои соатҳои хомӯширо ба майдони
 * `quiet_hours_end` мебандад («Оғоз ва анҷом якҷоя гузошта мешаванд»). Бе
 * харитаи майдонҳо корбар паёми умумиро дар болои саҳифа медид ва намедонист,
 * кадом майдонро ислоҳ кунад.
 */
export function notificationFieldErrors(
  locale: Locale,
  error: unknown
): Record<string, string> {
  if (!(error instanceof ApiClientError)) return {};
  const { details } = error;
  if (details === null || details === undefined) return {};

  const result: Record<string, string> = {};

  if (Array.isArray(details)) {
    for (const entry of details) {
      // `ApiErrorDetailField` типи ДАҚИҚ аст ва index signature надорад,
      // бинобар ин cast-и мустақим ба `Record<string, unknown>` хатои TS2352
      // медиҳад — майдонҳо ошкоро хонда мешаванд.
      if (typeof entry !== "object" || entry === null) continue;
      const field = (entry as { field?: unknown }).field;
      if (typeof field !== "string" || field === "") continue;
      if (result[field] !== undefined) continue;
      result[field] = translate(locale, "notifications.errors.validation_error");
    }
    return result;
  }

  if (typeof details === "object") {
    const record = details as Record<string, unknown>;
    const single = record.field;
    if (typeof single === "string" && single !== "") {
      result[single] = notificationErrorMessageFor(locale, error);
    }
  }

  return result;
}

// --- калид ва паём -----------------------------------------------------------

/**
 * Калиди i18n барои паёми хато — функсияи СОФ.
 *
 * Тартиб: коди домен -> калиди мавҷуда (`hasTranslation`) -> статуси HTTP ->
 * шабака -> unknown.
 */
export function notificationErrorKey(error: unknown): string {
  if (isNetworkError(error)) return UNKNOWN_KEY;

  if (error instanceof ApiClientError) {
    if (error.code) {
      if (isNotificationCode(error.code)) return `notifications.errors.${error.code}`;
      const key = `notifications.errors.${error.code}`;
      if (hasTranslation(DEFAULT_LOCALE, key)) return key;
    }
    if (error.status === 401 || error.status === 403) return FORBIDDEN_KEY;
    if (error.status === 404) return NOT_FOUND_KEY;
    if (error.status === 429) return RATE_LIMIT_KEY;
  }

  return UNKNOWN_KEY;
}

/** Паёми тайёри хато барои забони додашуда. */
export function notificationErrorMessageFor(locale: Locale, error: unknown): string {
  const key = notificationErrorKey(error);
  const code = key.startsWith("notifications.errors.")
    ? key.slice("notifications.errors.".length)
    : "unknown";
  return notificationsErrorMessage(locale, code, translate(locale, key));
}

// --- hook --------------------------------------------------------------------

export interface NotificationErrorHelpers {
  message: (error: unknown) => string;
  isForbidden: (error: unknown) => boolean;
  isNotFound: (error: unknown) => boolean;
  isRateLimited: (error: unknown) => boolean;
  isBusinessRule: (error: unknown) => boolean;
  fieldErrors: (error: unknown) => Record<string, string>;
  /** `request_id`-и сервер — ҳар ҳолати хато онро НИШОН медиҳад. */
  requestId: (error: unknown) => string;
  requiredPermission: (error: unknown) => string;
}

/** Ёрдамчиёни хато барои забони ҶОРӢ. Ҳама функсияҳо `unknown` мегиранд. */
export function useNotificationError(): NotificationErrorHelpers {
  const { locale } = useLocale();

  const message = useCallback(
    (error: unknown) =>
      error === null || error === undefined ? "" : notificationErrorMessageFor(locale, error),
    [locale]
  );
  const fieldErrors = useCallback(
    (error: unknown) => notificationFieldErrors(locale, error),
    [locale]
  );

  return useMemo(
    () => ({
      message,
      isForbidden: isForbiddenError,
      isNotFound: isNotFoundError,
      isRateLimited: isRateLimitedError,
      isBusinessRule: isBusinessRuleError,
      fieldErrors,
      requestId: notificationRequestId,
      requiredPermission: requiredPermissionFromError,
    }),
    [fieldErrors, message]
  );
}

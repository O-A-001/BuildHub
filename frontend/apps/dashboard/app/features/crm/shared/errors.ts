"use client";

// Коркарди ЯГОНАИ хатоҳои CRM.
//
// ҚОИДАИ АСОСӢ: корбар ҳеҷ гоҳ матни хоми серверро намебинад. Backend паёмҳои
// худро ба тоҷикӣ мефиристад, ва барои корбари ru/en онҳо тарҷума намешаванд —
// бинобар ин калиди намоиш ҳамеша аз рӯи `code` сохта мешавад ва аз луғати
// `@buildhub/i18n` гирифта мешавад.
//
// Envelope-и backend (`apps/common/api/exception_handler.py`):
//   {"error": {"code", "message", "details", "request_id"}}
// `ApiClientError` онро аллакай parse кардааст, бинобар ин ин ҷо танҳо
// `code`/`status`/`details`/`requestId` истифода мешаванд.
//
// ШАКЛҲОИ ВОҚЕИИ `details` (аз коди backend тасдиқ шуд):
//   1. `validation_error` -> МАССИВ:
//      `[{field, code, message, params?}]` (`_flatten_drf_validation`);
//      майдони бе ном `field: "non_field_errors"` мегирад;
//   2. `AppError`-и хидматҳо -> ОБЪЕКТ бо як майдон:
//      `{"field": "outcome", ...}` (services_activities.py:182);
//   3. `AppError`-и хидматҳо -> ОБЪЕКТ бо чанд майдон:
//      `{"fields": ["scheduled_start", "scheduled_end"], "reason": "..."}`
//      (services_activities.py:967);
//   4. объекти техникӣ бе ному нишони майдон: `{"retry_after": 30}`,
//      `{"reason": "token_expired"}` — барои майдонҳо чизе намедиҳад;
//   5. `null`.
// Ҳар панҷ ҳолат дар `crmFieldErrors` коркард мешаванд.

import { useCallback, useMemo } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { DEFAULT_LOCALE, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import type { ApiErrorDetailField } from "@buildhub/types";
import { useLocale } from "../../../locale";

/** Калиди майдони «умумӣ» — ҳамон номе, ки DRF истифода мебарад. */
export const NON_FIELD_KEY = "non_field_errors";

const UNKNOWN_KEY = "crm.errors.unknown";
const NETWORK_KEY = "crm.errors.network";
const FORBIDDEN_KEY = "crm.errors.forbidden";
const NOT_FOUND_KEY = "crm.errors.notFound";
const RATE_LIMIT_KEY = "crm.errors.rate_limit_exceeded";
const FALLBACK_FIELD_KEY = "crm.validation.invalid";

/**
 * Коди валидатсияи DRF -> калиди i18n.
 *
 * Кодҳо аз `rest_framework/fields.py` (`default_error_messages`) ва аз
 * `ValidationError(code=...)`-и хидматҳои мо гирифта шудаанд. Ҳар чизи
 * номаълум ба `crm.validation.invalid` меафтад — бинобар ин коди нави backend
 * ҳеҷ гоҳ ҳамчун матни хом намоён намешавад.
 */
const FIELD_CODE_KEYS: Readonly<Record<string, string>> = {
  required: "crm.validation.required",
  null: "crm.validation.required",
  blank: "crm.validation.emptyNotAllowed",
  empty: "crm.validation.emptyNotAllowed",
  invalid: "crm.validation.invalid",
  invalid_choice: "crm.validation.selectValue",
  does_not_exist: "crm.validation.invalid",
  incorrect_type: "crm.validation.invalid",
  unique: "crm.validation.duplicateValue",
  duplicate: "crm.validation.duplicateValue",
  max_length: "crm.validation.tooLong",
  min_length: "crm.validation.tooShort",
  max_value: "crm.validation.tooLarge",
  min_value: "crm.validation.tooSmall",
  max_digits: "crm.validation.tooLarge",
  max_whole_digits: "crm.validation.tooLarge",
  max_decimal_places: "crm.validation.tooManyDecimals",
  max_string_length: "crm.validation.tooLong",
  not_a_number: "crm.validation.notANumber",
  negative: "crm.validation.negativeNotAllowed",
  zero_total: "crm.validation.mustBePositive",
  date: "crm.validation.invalidDate",
  datetime: "crm.validation.invalidDate",
  invalid_date: "crm.validation.invalidDate",
  time: "crm.validation.invalidTime",
  invalid_time: "crm.validation.invalidTime",
  invalid_email: "crm.validation.invalidEmail",
  invalid_phone: "crm.validation.invalidPhone",
  invalid_url: "crm.validation.invalidUrl",
  invalid_code: "crm.validation.invalidCode",
  no_file: "crm.validation.fileRequired",
  reason_required: "crm.validation.reasonRequired",
  schedule_required: "crm.validation.requiredForAction",
};

// --- предикатҳои соф ---------------------------------------------------------

/**
 * Оё ин бекоркунии дархост аст?
 *
 * `AbortController.abort()` дар браузер `DOMException`-и номи `AbortError`
 * мепартояд. Он ХАТО НЕСТ — дархостро худи мо бекор кардем, бинобар ин
 * `useCrmQuery` онро ба корбар нишон намедиҳад.
 */
export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/**
 * Оё ин хатои шабака аст (сервер умуман ҷавоб надод)?
 *
 * `fetch` ҳангоми набудани пайваст `TypeError` мепартояд — маҳз ҳамин ягона
 * аломати боэътимоди «шабака нест» дар браузер аст. `ApiClientError` хатои
 * шабака нест: он маънои онро дорад, ки сервер ҷавоб дод.
 */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof ApiClientError) return false;
  if (isAbortError(error)) return false;
  return error instanceof TypeError;
}

/**
 * Оё ин ихтилофи версия аст (optimistic locking)?
 *
 * ТАНҲО `stale_version`. Дигар хатоҳои 409 (`unit_already_reserved`,
 * `reservation_conflict` ва ғ.) низоъи ДОМЕН мебошанд, на версия — барои онҳо
 * «саҳифаро нав кунед ва такрор кунед» ҷавоби нодуруст мебуд.
 */
export function isStaleVersionError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.code === "stale_version";
}

/** Оё сервер бо ихтилоф (409) ҷавоб дод — ҳар навъи он? */
export function isConflictError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 409;
}

/** Оё дастрасӣ манъ шуд (401/403)? */
export function isForbiddenError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && (error.status === 403 || error.status === 401);
}

/** Оё сатр ёфт нашуд (404)? */
export function isNotFoundError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 404;
}

/** `request_id`-и хато барои муроҷиат ба дастгирӣ; сатри холӣ агар набошад. */
export function crmRequestId(error: unknown): string {
  return error instanceof ApiClientError ? error.requestId : "";
}

/**
 * Калиди i18n барои паёми хато.
 *
 * Функсия СОФ ва аз забон вобаста НЕСТ — он танҳо калид бармегардонад, то
 * ҳам дар компонент ва ҳам дар тест бе контекст истифода шавад.
 *
 * Тартиби ҷустуҷӯ:
 *   1. `crm.errors.<code>` — агар чунин тарҷума вуҷуд дошта бошад;
 *   2. аз рӯи статуси HTTP: 401/403 -> forbidden, 404 -> notFound,
 *      429 -> rate_limit_exceeded;
 *   3. хатои шабака -> network;
 *   4. `crm.errors.unknown`.
 *
 * Мавҷудияти калид дар `DEFAULT_LOCALE` санҷида мешавад: тести parity-и пакети
 * i18n кафолат медиҳад, ки ҳар се забон ҲАМОН маҷмӯи калидҳоро доранд.
 */
export function crmErrorKey(error: unknown): string {
  if (isNetworkError(error)) return NETWORK_KEY;

  if (error instanceof ApiClientError) {
    if (error.code) {
      const key = `crm.errors.${error.code}`;
      if (hasTranslation(DEFAULT_LOCALE, key)) return key;
    }
    if (error.status === 401 || error.status === 403) return FORBIDDEN_KEY;
    if (error.status === 404) return NOT_FOUND_KEY;
    if (error.status === 429) return RATE_LIMIT_KEY;
    // Статуси 0 танҳо ҳангоми қатъи пайваст пайдо мешавад.
    if (error.status === 0) return NETWORK_KEY;
  }

  return UNKNOWN_KEY;
}

/** Паёми тайёри хато барои забони додашуда. */
export function crmErrorMessageFor(locale: Locale, error: unknown): string {
  return translate(locale, crmErrorKey(error));
}

// --- хатоҳои майдонҳо --------------------------------------------------------

/** Оё ин унсури массиви `validation_error.details` аст? */
function isDetailField(value: unknown): value is ApiErrorDetailField {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.field === "string" && typeof record.code === "string";
}

/** Аз объекти `details` номҳои майдонҳоро мебарорад (`field` ё `fields`). */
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
 * Паём ҲАМЕША аз i18n меояд:
 *   * барои массиви валидатсия — аз рӯи `code`-и майдон
 *     (`crm.validation.<...>`), зеро маҳз он мошинхон аст;
 *   * барои `AppError` — аз рӯи `code`-и худи хато (`crm.errors.<code>`),
 *     зеро дар он ҷо сабаб ба тамоми амал тааллуқ дорад, на ба як майдон.
 *
 * Агар `details` ҳеҷ ному нишони майдон надошта бошад, объекти ХОЛӢ бармегардад
 * — форма он вақт паёми умумиро нишон медиҳад.
 */
export function crmFieldErrors(locale: Locale, error: unknown): Record<string, string> {
  if (!(error instanceof ApiClientError)) return {};
  const { details } = error;
  if (details === null || details === undefined) return {};

  const result: Record<string, string> = {};

  if (Array.isArray(details)) {
    for (const entry of details) {
      if (!isDetailField(entry)) continue;
      const field = entry.field === "" ? NON_FIELD_KEY : entry.field;
      // Як майдон метавонад чанд хато дошта бошад — аввалинро нигоҳ медорем,
      // вагарна паёми охирин паёми аввалро мепӯшонд ва корбар сабаби асосиро
      // намедид.
      if (result[field] !== undefined) continue;
      const key = FIELD_CODE_KEYS[entry.code] ?? FALLBACK_FIELD_KEY;
      result[field] = translate(locale, key);
    }
    return result;
  }

  if (typeof details === "object") {
    // Дар ин ҷо TypeScript аллакай медонад, ки `details` объекти ғайримассив аст.
    const names = namesFromObject(details);
    if (names.length === 0) return {};
    const message = crmErrorMessageFor(locale, error);
    for (const name of names) result[name] = message;
  }

  return result;
}

// --- hook --------------------------------------------------------------------

export interface CrmErrorHelpers {
  /** Паёми тайёри намоиш; барои `null`/`undefined` сатри холӣ. */
  message: (error: unknown) => string;
  /** Ихтилофи версия (409 `stale_version`) — диалоги «нав кунед» лозим аст. */
  isStale: (error: unknown) => boolean;
  /** Ҳар навъи ихтилофи 409. */
  isConflict: (error: unknown) => boolean;
  /** `{ майдон: паём }` барои нишон додани хато дар назди худи майдон. */
  fieldErrors: (error: unknown) => Record<string, string>;
  /** `request_id` барои муроҷиат ба дастгирӣ. */
  requestId: (error: unknown) => string;
}

/**
 * Ёрдамчиёни хато барои забони ҶОРӢ.
 *
 * Ҳама функсияҳо `unknown` мегиранд — ҳеҷ ҷо `catch (e: any)` лозим намешавад.
 */
export function useCrmError(): CrmErrorHelpers {
  const { locale } = useLocale();

  const message = useCallback(
    (error: unknown) => (error === null || error === undefined ? "" : crmErrorMessageFor(locale, error)),
    [locale]
  );
  const fieldErrors = useCallback((error: unknown) => crmFieldErrors(locale, error), [locale]);

  return useMemo(
    () => ({
      message,
      isStale: isStaleVersionError,
      isConflict: isConflictError,
      fieldErrors,
      requestId: crmRequestId,
    }),
    [fieldErrors, message]
  );
}

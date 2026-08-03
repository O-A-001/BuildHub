"use client";

// Коркарди ЯГОНАИ хатоҳои модули сохтмон (Phase 5).
//
// ҚОИДАИ АСОСӢ: корбар ҳеҷ гоҳ матни хоми серверро намебинад. Backend паёмҳои
// худро ба тоҷикӣ мефиристад (`default_message` дар `apps/common/exceptions.py`),
// ва барои корбари ru/en онҳо тарҷума НАМЕШАВАНД — бинобар ин калиди намоиш
// ҳамеша аз рӯи `code` сохта мешавад ва аз луғати `@buildhub/i18n` гирифта
// мешавад.
//
// Envelope-и backend (`apps/common/api/exception_handler.py`):
//   {"error": {"code", "message", "details", "request_id"}}
// `ApiClientError` онро аллакай parse кардааст.
//
// *** ЧАРО РӮЙХАТИ КОДҲО ОШКОРО АСТ, НА `hasTranslation` ***
// Дар CRM калиди хато тавассути `hasTranslation(DEFAULT_LOCALE, key)` интихоб
// мешавад. Барои сохтмон ин НОДУРУСТ мебуд: луғати `construction.*` дар пакети
// i18n аз ҷониби агенти дигар меояд, ва то он лаҳза ҳар коди ҲАҚИҚИИ backend
// хомӯшона ба `unknown` мефтод — тестҳо сабз, браузер хароб (маҳз камбудии
// Phase 4.5). Ин ҷо рӯйхат аз худи `apps/common/api/errors.py` гирифта шудааст
// ва тести қарордод онро бо literal-и МУСТАҚИЛ муқоиса мекунад.

import { useCallback, useMemo } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { DEFAULT_LOCALE, hasTranslation, translate, type Locale } from "@buildhub/i18n";
import type { ApiErrorDetailField } from "@buildhub/types";
import { useLocale } from "../../../locale";

/** Калиди майдони «умумӣ» — ҳамон номе, ки DRF истифода мебарад. */
export const NON_FIELD_KEY = "non_field_errors";

/** Префикси ҳамаи калидҳои луғати модул. */
export const CONSTRUCTION_I18N_PREFIX = "construction";

const UNKNOWN_KEY = "construction.errors.unknown";
const NETWORK_KEY = "construction.errors.network";
const FORBIDDEN_KEY = "construction.errors.forbidden";
const NOT_FOUND_KEY = "construction.errors.notFound";
const RATE_LIMIT_KEY = "construction.errors.rate_limit_exceeded";
const FALLBACK_FIELD_KEY = "construction.validation.invalid";

/**
 * ҲАМАИ кодҳои хатои домени сохтмон.
 *
 * МАНБАЪ: `apps/common/api/errors.py` (`ErrorCode`, бахши «Phase 5») ва
 * `apps/common/exceptions.py`. Ду коди охирин (`hierarchy_mismatch`,
 * `cross_tenant_reference`) умумианд, вале маҳз хидматҳои сохтмон онҳоро
 * мепартоянд (`services_task._guard_hierarchy`), бинобар ин онҳо низ ба
 * луғати модул тааллуқ доранд.
 *
 * Ҳар як унсур калиди `construction.errors.<code>`-и худро талаб мекунад.
 */
export const CONSTRUCTION_ERROR_CODES = [
  "construction_project_not_found",
  "wbs_node_not_found",
  "wbs_cycle_detected",
  "wbs_move_invalid",
  "schedule_date_invalid",
  "dependency_cycle_detected",
  "dependency_cross_project",
  "milestone_transition_invalid",
  "task_transition_invalid",
  "task_blocked_by_dependency",
  "task_checklist_incomplete",
  "daily_report_already_exists",
  "daily_report_transition_invalid",
  "progress_measurement_invalid",
  "progress_exceeds_plan",
  "inspection_result_incomplete",
  "inspection_critical_failure",
  "defect_transition_invalid",
  "defect_verification_required",
  "document_revision_conflict",
  "document_not_approved",
  "construction_wrong_tenant",
  "construction_location_invalid",
  "hierarchy_mismatch",
  "cross_tenant_reference",
] as const;

export type ConstructionErrorCode = (typeof CONSTRUCTION_ERROR_CODES)[number];

const ERROR_CODE_SET: ReadonlySet<string> = new Set<string>(CONSTRUCTION_ERROR_CODES);

/**
 * Кодҳои 409, ки ихтилофи ДОМЕНанд, на ихтилофи ВЕРСИЯ.
 *
 * Барои онҳо маслиҳати «саҳифаро нав кунед ва такрор кунед» НОДУРУСТ аст:
 * такрор ҳамон натиҷаро медиҳад, зеро сабаб дар маълумот аст, на дар версия.
 * Маҳз ҳамин ҷудокунӣ диалоги `ConstructionVersionConflictDialog`-ро аз
 * кушода шудани нобаҷо нигоҳ медорад.
 */
export const CONSTRUCTION_DOMAIN_CONFLICT_CODES = [
  "daily_report_already_exists",
  "document_revision_conflict",
] as const;

const DOMAIN_CONFLICT_SET: ReadonlySet<string> = new Set<string>(
  CONSTRUCTION_DOMAIN_CONFLICT_CODES
);

/**
 * Коди валидатсияи DRF -> калиди i18n.
 *
 * Кодҳо аз `rest_framework/fields.py` (`default_error_messages`) ва аз
 * `ValidationError(code=...)`-и хидматҳо гирифта шудаанд. Ҳар чизи номаълум ба
 * `construction.validation.invalid` меафтад — бинобар ин коди нави backend ҳеҷ
 * гоҳ ҳамчун матни хом намоён намешавад.
 */
const FIELD_CODE_KEYS: Readonly<Record<string, string>> = {
  required: "construction.validation.required",
  null: "construction.validation.required",
  blank: "construction.validation.emptyNotAllowed",
  empty: "construction.validation.emptyNotAllowed",
  invalid: "construction.validation.invalid",
  invalid_choice: "construction.validation.selectValue",
  does_not_exist: "construction.validation.invalid",
  incorrect_type: "construction.validation.invalid",
  unique: "construction.validation.duplicateValue",
  duplicate: "construction.validation.duplicateValue",
  max_length: "construction.validation.tooLong",
  min_length: "construction.validation.tooShort",
  max_value: "construction.validation.tooLarge",
  min_value: "construction.validation.tooSmall",
  max_digits: "construction.validation.tooLarge",
  max_whole_digits: "construction.validation.tooLarge",
  max_decimal_places: "construction.validation.tooManyDecimals",
  max_string_length: "construction.validation.tooLong",
  not_a_number: "construction.validation.notANumber",
  negative: "construction.validation.negativeNotAllowed",
  date: "construction.validation.invalidDate",
  datetime: "construction.validation.invalidDate",
  invalid_date: "construction.validation.invalidDate",
  time: "construction.validation.invalidTime",
  invalid_time: "construction.validation.invalidTime",
  no_file: "construction.validation.fileRequired",
  reason_required: "construction.validation.reasonRequired",
};

// --- предикатҳои соф ---------------------------------------------------------

/**
 * Оё ин бекоркунии дархост аст?
 *
 * `AbortController.abort()` дар браузер `DOMException`-и номи `AbortError`
 * мепартояд. Он ХАТО НЕСТ — дархостро худи мо бекор кардем.
 */
export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/**
 * Оё ин хатои шабака аст (сервер умуман ҷавоб надод)?
 *
 * `fetch` ҳангоми набудани пайваст `TypeError` мепартояд. `ApiClientError`
 * хатои шабака нест: он маънои онро дорад, ки сервер ҶАВОБ ДОД.
 */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof ApiClientError) return false;
  if (isAbortError(error)) return false;
  return error instanceof TypeError;
}

/**
 * Оё ин ихтилофи ВЕРСИЯ аст (optimistic locking)?
 *
 * ТАНҲО `stale_version`. Дигар хатоҳои 409 (`daily_report_already_exists`,
 * `document_revision_conflict`) низои ДОМЕНанд — ниг.
 * `CONSTRUCTION_DOMAIN_CONFLICT_CODES`.
 */
export function isStaleVersionError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.code === "stale_version";
}

/** Оё сервер бо ихтилоф (409) ҷавоб дод — ҳар навъи он? */
export function isConflictError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 409;
}

/** Ихтилофи 409-и ДОМЕН: такрор кардан кӯмак намекунад. */
export function isDomainConflictError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && DOMAIN_CONFLICT_SET.has(error.code);
}

/**
 * Оё ин вайронии қоидаи домен аст (422)?
 *
 * Ҳамаи гузаришҳои манъшуда, давраи вобастагӣ, санаҳои нодуруст ва ғ. Барои
 * онҳо тугмаи «такрор» бемаъно аст — корбар бояд МАЪЛУМОТРО тағйир диҳад.
 */
export function isBusinessRuleError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 422;
}

/** Оё дастрасӣ манъ шуд (401/403)? */
export function isForbiddenError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && (error.status === 403 || error.status === 401);
}

/** Оё сатр ёфт нашуд (404)? */
export function isNotFoundError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 404;
}

/** Оё ин коди домени сохтмон аст? */
export function isConstructionErrorCode(code: string): code is ConstructionErrorCode {
  return ERROR_CODE_SET.has(code);
}

/** `request_id`-и хато барои муроҷиат ба дастгирӣ; сатри холӣ агар набошад. */
export function constructionRequestId(error: unknown): string {
  return error instanceof ApiClientError ? error.requestId : "";
}

/**
 * Калиди i18n барои паёми хато.
 *
 * Функсия СОФ ва аз забон вобаста НЕСТ — он танҳо калид бармегардонад, то ҳам
 * дар компонент ва ҳам дар тест бе контекст истифода шавад.
 *
 * Тартиби ҷустуҷӯ:
 *   1. коди домени сохтмон (`CONSTRUCTION_ERROR_CODES`) -> калиди ошкоро;
 *      ин зина аз мавҷудияти луғат ВОБАСТА НЕСТ;
 *   2. `construction.errors.<code>` — агар чунин тарҷума аллакай вуҷуд дошта
 *      бошад (кодҳои умумӣ ва кодҳои НАВи backend);
 *   3. аз рӯи статуси HTTP: 401/403 -> forbidden, 404 -> notFound,
 *      429 -> rate_limit_exceeded, 0 -> network;
 *   4. хатои шабака -> network;
 *   5. `construction.errors.unknown`.
 */
export function constructionErrorKey(error: unknown): string {
  if (isNetworkError(error)) return NETWORK_KEY;

  if (error instanceof ApiClientError) {
    if (error.code) {
      if (isConstructionErrorCode(error.code)) return `construction.errors.${error.code}`;
      const key = `construction.errors.${error.code}`;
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
export function constructionErrorMessageFor(locale: Locale, error: unknown): string {
  return translate(locale, constructionErrorKey(error));
}

// --- хатоҳои майдонҳо --------------------------------------------------------

/** Оё ин унсури массиви `validation_error.details` аст? */
function isDetailField(value: unknown): value is ApiErrorDetailField {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.field === "string" && typeof record.code === "string";
}

/**
 * Аз объекти `details` номҳои майдонҳоро мебарорад.
 *
 * ШАКЛҲОИ ВОҚЕИИ backend (аз коди сохтмон тасдиқ шуд):
 *   * `{"field": "wbs_node", "node_id": "..."}` — як майдон;
 *   * `{"fields": ["planned_start_date", "planned_end_date"]}` — чанд майдон;
 *   * `{"reason": "cycle", "task_id": "..."}` — БЕ ном, объекти техникӣ.
 */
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
 *   * барои массиви валидатсия — аз рӯи `code`-и майдон;
 *   * барои `AppError` — аз рӯи `code`-и худи хато, зеро дар он ҷо сабаб ба
 *     тамоми амал тааллуқ дорад, на ба як майдон.
 *
 * Агар `details` ҳеҷ ному нишони майдон надошта бошад, объекти ХОЛӢ
 * бармегардад — форма он вақт паёми умумиро нишон медиҳад.
 */
export function constructionFieldErrors(locale: Locale, error: unknown): Record<string, string> {
  if (!(error instanceof ApiClientError)) return {};
  const { details } = error;
  if (details === null || details === undefined) return {};

  const result: Record<string, string> = {};

  if (Array.isArray(details)) {
    for (const entry of details) {
      if (!isDetailField(entry)) continue;
      const field = entry.field === "" ? NON_FIELD_KEY : entry.field;
      // Як майдон метавонад чанд хато дошта бошад — аввалинро нигоҳ медорем,
      // вагарна паёми охирин сабаби асосиро мепӯшонд.
      if (result[field] !== undefined) continue;
      const key = FIELD_CODE_KEYS[entry.code] ?? FALLBACK_FIELD_KEY;
      result[field] = translate(locale, key);
    }
    return result;
  }

  if (typeof details === "object") {
    const names = namesFromObject(details);
    if (names.length === 0) return {};
    const message = constructionErrorMessageFor(locale, error);
    for (const name of names) result[name] = message;
  }

  return result;
}

/**
 * Иҷозати ЛОЗИМӢ аз `details`.
 *
 * `services_task` ҳангоми рад кардани гузариш
 * `PermissionDenied(details={"required_permission": "construction.approve"})`
 * мепартояд. UI бо ин метавонад ба корбар БИГӮЯД, кадом ҳуқуқ намерасад, на
 * танҳо «дастрасӣ нест».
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

export interface ConstructionErrorHelpers {
  /** Паёми тайёри намоиш; барои `null`/`undefined` сатри холӣ. */
  message: (error: unknown) => string;
  /** Ихтилофи версия (409 `stale_version`) — диалоги «нав кунед» лозим аст. */
  isStale: (error: unknown) => boolean;
  /** Ҳар навъи ихтилофи 409. */
  isConflict: (error: unknown) => boolean;
  /** Ихтилофи домен (409, вале такрор кӯмак намекунад). */
  isDomainConflict: (error: unknown) => boolean;
  /** Вайронии қоидаи домен (422) — маълумотро тағйир додан лозим аст. */
  isBusinessRule: (error: unknown) => boolean;
  /** `{ майдон: паём }` барои нишон додани хато дар назди худи майдон. */
  fieldErrors: (error: unknown) => Record<string, string>;
  /** `request_id` барои муроҷиат ба дастгирӣ. */
  requestId: (error: unknown) => string;
  /** Коди иҷозати норасида, агар backend онро гуфта бошад. */
  requiredPermission: (error: unknown) => string;
}

/**
 * Ёрдамчиёни хато барои забони ҶОРӢ.
 *
 * Ҳама функсияҳо `unknown` мегиранд — ҳеҷ ҷо `catch (e: any)` лозим намешавад.
 */
export function useConstructionError(): ConstructionErrorHelpers {
  const { locale } = useLocale();

  const message = useCallback(
    (error: unknown) =>
      error === null || error === undefined ? "" : constructionErrorMessageFor(locale, error),
    [locale]
  );
  const fieldErrors = useCallback(
    (error: unknown) => constructionFieldErrors(locale, error),
    [locale]
  );

  return useMemo(
    () => ({
      message,
      isStale: isStaleVersionError,
      isConflict: isConflictError,
      isDomainConflict: isDomainConflictError,
      isBusinessRule: isBusinessRuleError,
      fieldErrors,
      requestId: constructionRequestId,
      requiredPermission: requiredPermissionFromError,
    }),
    [fieldErrors, message]
  );
}

"use client";

// Коркарди ЯГОНАи хатоҳои МАРКАЗИ ҲУҶҶАТ (Phase 13).
//
// Ҳамон қоидаи Phase 5–12: корбар ҳеҷ гоҳ матни хоми серверро намебинад —
// калиди намоиш ҳамеша аз рӯи `code` сохта мешавад ва аз луғати
// `@buildhub/i18n` (`documents.errors.*`) гирифта мешавад.
//
// *** ЧАРО ДУ ХАТОИ ДЕЛЕГАТСИЯ ФУНКСИЯИ ҶУДО ДОРАНД ***
// `approval_delegation_invalid` панҷ сабаби ВОҚЕАН гуногун дорад ва ҳар яке
// қадами ДИГАРи ислоҳ талаб мекунад: делегати дигар / тартиби санаҳо / тирезаи
// кӯтоҳтар / навъи дуруст / корбари фаъол. Паёми умумии «Делегатсия қабул
// нашуд» корбарро дар доира мегардонд — ӯ як майдонро иваз мекунад, ҳамон
// паёмро мегирад ва ҳеҷ гоҳ намефаҳмад, ки хато дар куҷост. Ин маҳз ҳамон
// намунаи `webhookForbidReason`-и Phase 12 аст.
//
// `approval_delegation_cycle` бошад коди ҶУДОст ва ҳеҷ гоҳ бо якум омехта
// намешавад: он маънои «ҷуфти дигар интихоб кун»-ро дорад, на «маълумотро
// ислоҳ кун».

import { useCallback, useMemo } from "react";
import { ApiClientError } from "@buildhub/api-client";
import {
  DEFAULT_LOCALE,
  delegationReasonMessage,
  documentsErrorMessage,
  hasTranslation,
  translate,
  type Locale,
} from "@buildhub/i18n";
import { isDocumentErrorCode, type ApiErrorDetailField } from "@buildhub/types";
import { useLocale } from "../../../locale";

/** Калиди майдони «умумӣ» — ҳамон номе, ки DRF истифода мебарад. */
export const NON_FIELD_KEY = "non_field_errors";

const UNKNOWN_KEY = "documents.errors.unknown";
const FORBIDDEN_KEY = "documents.errors.permission_denied";
const NOT_FOUND_KEY = "documents.errors.not_found";
const RATE_LIMIT_KEY = "documents.errors.rate_limited";
const FALLBACK_FIELD_KEY = "documents.errors.validation_error";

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
 * Ихтилофи ВЕРСИЯ.
 *
 * Ин домен коди `*_stale_version`-и худӣ НАДОРАД: ягона mutation-и versioned
 * (`PATCH /delegations/{id}/`) аз `lock_and_check`-и умумӣ мегузарад ва
 * `stale_version`-и транспортро мепартояд. Аз ин рӯ ин ҷо ЯК код санҷида
 * мешавад — на ду, мисли Phase 12.
 */
export function isStaleVersionError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.code === "stale_version";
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
 * Ҳадди дархост пур шуд (429).
 *
 * Барои саҳифаи ҷустуҷӯ ин ҳолати ОДДӢ аст, на садама: сарҳад throttle-и ҷудо
 * дорад (`document_search`) ва корбари фаъол метавонад ба он бархӯрад. Он
 * бояд паёми фаҳмо гирад, на «хатои номаълум».
 */
export function isRateLimitedError(error: unknown): error is ApiClientError {
  return (
    error instanceof ApiClientError && (error.status === 429 || error.code === "rate_limited")
  );
}

/** Оё ин коди домени маркази ҳуҷҷат аст? */
export function isDocumentCode(code: string): boolean {
  return isDocumentErrorCode(code);
}

/** `request_id`-и хато; сатри холӣ агар набошад. */
export function documentRequestId(error: unknown): string {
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
 * Сабаби `422 approval_delegation_invalid` — сатри `details.reason`.
 *
 * Сатри холӣ маънои «ин хатои ДИГАР аст»-ро дорад, на «сабаб номаълум»:
 * даъваткунанда бояд битавонад ин дуро фарқ кунад, вагарна ҳар хатои дигари
 * форма низ паёми делегатсияро мегирифт.
 */
export function delegationInvalidReason(error: unknown): string {
  if (!(error instanceof ApiClientError) || error.code !== "approval_delegation_invalid") {
    return "";
  }
  const record = detailRecord(error);
  const reason = record === null ? null : record.reason;
  return typeof reason === "string" && reason !== "" ? reason : "unknown";
}

/** Оё ин маҳз хатои ҲАЛҚАи делегатсия аст (`422 approval_delegation_cycle`)? */
export function isDelegationCycleError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.code === "approval_delegation_cycle";
}

/**
 * Занҷири ҳалқа аз `details.chain`.
 *
 * Массиви холӣ маънои «ин хатои дигар аст»-ро дорад. Занҷир ID-ҳои узвият аст
 * ва ҳамчун МАТН нишон дода мешавад: он барои маъмур далел аст, на барои
 * корбари одӣ.
 */
export function delegationCycleChain(error: unknown): string[] {
  if (!isDelegationCycleError(error)) return [];
  const record = detailRecord(error);
  const chain = record === null ? null : record.chain;
  return Array.isArray(chain) ? chain.filter((item): item is string => typeof item === "string") : [];
}

/** Ҳадди рӯзи делегатсия аз `details.max_days` (сабаби `duration`). */
export function delegationMaxDays(error: unknown): number | null {
  const record = detailRecord(error);
  if (record === null) return null;
  const value = record.max_days;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Кодҳои НОШИНОСИ доира аз `details.unknown` (сабаби `scope`). */
export function unknownDelegationKinds(error: unknown): string[] {
  const record = detailRecord(error);
  if (record === null) return [];
  const unknown = record.unknown;
  return Array.isArray(unknown)
    ? unknown.filter((item): item is string => typeof item === "string")
    : [];
}

/** Иҷозати ЛОЗИМӢ аз `details`, агар backend онро гуфта бошад. */
export function requiredPermissionFromError(error: unknown): string {
  const record = detailRecord(error);
  if (record === null) return "";
  const value = record.required_permission;
  return typeof value === "string" ? value : "";
}

/**
 * Сабаби `422 business_rule_violation` — масалан `self_approval_forbidden`.
 *
 * Сабад ин кодро аз сервисҳои домен мегирад (муаллиф ҳуҷҷати худро тасдиқ
 * карда наметавонад). Сатри холӣ = «ин хатои дигар аст».
 */
export function businessRuleReason(error: unknown): string {
  if (!isBusinessRuleError(error)) return "";
  const record = detailRecord(error);
  const reason = record === null ? null : record.reason;
  return typeof reason === "string" ? reason : "";
}

// --- калид ва паём -----------------------------------------------------------

/**
 * Калиди i18n барои паёми хато — функсияи СОФ.
 *
 * Тартиб: коди домен -> калиди мавҷуда (`hasTranslation`) -> статуси HTTP ->
 * шабака -> unknown.
 */
export function documentErrorKey(error: unknown): string {
  if (isNetworkError(error)) return UNKNOWN_KEY;

  if (error instanceof ApiClientError) {
    if (error.code) {
      if (isDocumentCode(error.code)) return `documents.errors.${error.code}`;
      const key = `documents.errors.${error.code}`;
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
 * Барои `approval_delegation_invalid` паёми УМУМӢ бо ҷумлаи САБАБ иваз
 * мешавад: «Делегатсия қабул нашуд» ба корбар ҳеҷ чиз намегӯяд, «Санаи анҷом
 * бояд аз санаи оғоз дертар бошад» бошад қадами баъдиро медиҳад.
 *
 * Барои 429 паёми МАХСУСи ҷустуҷӯ гирифта мешавад, агар даъваткунанда онро
 * талаб кунад — ниг. `documentErrorMessageFor` дар саҳифаи ҷустуҷӯ.
 */
export function documentErrorMessageFor(locale: Locale, error: unknown): string {
  const reason = delegationInvalidReason(error);
  if (reason !== "") return delegationReasonMessage(locale, reason);
  const key = documentErrorKey(error);
  const code = key.startsWith("documents.errors.")
    ? key.slice("documents.errors.".length)
    : "unknown";
  return documentsErrorMessage(locale, code, translate(locale, key));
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
export function documentFieldErrors(locale: Locale, error: unknown): Record<string, string> {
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
    const message = documentErrorMessageFor(locale, error);
    for (const name of names) result[name] = message;
  }

  return result;
}

// --- hook --------------------------------------------------------------------

export interface DocumentErrorHelpers {
  message: (error: unknown) => string;
  isStale: (error: unknown) => boolean;
  isConflict: (error: unknown) => boolean;
  isBusinessRule: (error: unknown) => boolean;
  isForbidden: (error: unknown) => boolean;
  isNotFound: (error: unknown) => boolean;
  isRateLimited: (error: unknown) => boolean;
  /** Сабаби делегатсия ё сатри холӣ, агар хато аз дарвозаи делегатсия набошад. */
  delegationReason: (error: unknown) => string;
  isDelegationCycle: (error: unknown) => boolean;
  cycleChain: (error: unknown) => string[];
  maxDays: (error: unknown) => number | null;
  unknownKinds: (error: unknown) => string[];
  businessReason: (error: unknown) => string;
  fieldErrors: (error: unknown) => Record<string, string>;
  /** `request_id`-и сервер — ҳар ҳолати хато онро НИШОН медиҳад. */
  requestId: (error: unknown) => string;
  requiredPermission: (error: unknown) => string;
}

/** Ёрдамчиёни хато барои забони ҶОРӢ. Ҳама функсияҳо `unknown` мегиранд. */
export function useDocumentError(): DocumentErrorHelpers {
  const { locale } = useLocale();

  const message = useCallback(
    (error: unknown) =>
      error === null || error === undefined ? "" : documentErrorMessageFor(locale, error),
    [locale]
  );
  const fieldErrors = useCallback(
    (error: unknown) => documentFieldErrors(locale, error),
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
      isRateLimited: isRateLimitedError,
      delegationReason: delegationInvalidReason,
      isDelegationCycle: isDelegationCycleError,
      cycleChain: delegationCycleChain,
      maxDays: delegationMaxDays,
      unknownKinds: unknownDelegationKinds,
      businessReason: businessRuleReason,
      fieldErrors,
      requestId: documentRequestId,
      requiredPermission: requiredPermissionFromError,
    }),
    [fieldErrors, message]
  );
}

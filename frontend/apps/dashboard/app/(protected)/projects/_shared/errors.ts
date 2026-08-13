// Коркарди ягонаи хатоҳои API барои саҳифаҳои Лоиҳа/Бино.
//
// ҚОИДАҲО:
// * матни хато ҳамеша аз рӯи `code`-и backend тарҷума мешавад — на аз матни он;
// * 409 `stale_version` бояд паёми маҳаллӣ нишон диҳад ВА маълумотро аз нав
//   бор кунад (саҳифаҳо `isStaleVersion` -> `reload()` мекунанд);
// * хатоҳои майдонӣ (масалан такрори код дар иерархия) алоҳида нишон дода
//   мешаванд, то корбар бидонад кадом майдон нодуруст аст.

import { ApiClientError } from "@buildhub/api-client";
import { errorMessage, translate, type Locale } from "@buildhub/i18n";
import type { ApiErrorDetailField } from "@buildhub/types";

/** Паёми маҳаллишудаи хато (аз рӯи `code`). */
export function apiMessage(locale: Locale, error: unknown): string {
  if (error instanceof ApiClientError) {
    return errorMessage(locale, error.code, error.message || undefined);
  }
  return translate(locale, "error.internal_error");
}

/** Оё сабт аз ҷониби каси дигар тағйир ёфт? (бояд refetch шавад). */
export function isStaleVersion(error: unknown): boolean {
  if (!(error instanceof ApiClientError)) return false;
  // 409-и такрор (duplicate) версия нест — саҳифаро аз нав бор кардан лозим нест.
  if (duplicateField(error) !== null) return false;
  return error.code === "stale_version" || error.code === "conflict" || error.status === 409;
}

/**
 * Оё ин 404 аст? (масалан рақами саҳифа аз ҳудуд берун — DRF `Invalid page`).
 */
export function isNotFound(error: unknown): boolean {
  return error instanceof ApiClientError && error.status === 404;
}

/** Хатоҳои майдонӣ аз `details` (агар онҳо массив бошанд). */
export function fieldErrors(error: unknown): ApiErrorDetailField[] {
  if (!(error instanceof ApiClientError)) return [];
  const { details } = error;
  return Array.isArray(details) ? details : [];
}

/**
 * Тафсилоти 409 `plan_limit_reached`, ё `null`.
 *
 * *** ЧАРО ИН ҶУДО АЗ `fieldErrors` АСТ ***
 * `details`-и ин хато ОБЪЕКТ аст (`{resource, current, limit, upgrade_required}`),
 * на массиви хатоҳои майдонӣ. `fieldErrors` танҳо массивро мефаҳмад, бинобар ин
 * рақамҳо ба корбар ҲЕҶ ГОҲ намерасиданд ва ӯ танҳо «ҳад пур шуд»-и умумиро
 * медид — бе он ки бидонад КАДОМ захира ва ЧАНД аз ЧАНД.
 */
export interface PlanLimitDetail {
  resource: string;
  current: number;
  limit: number;
}

export function planLimitDetail(error: unknown): PlanLimitDetail | null {
  if (!(error instanceof ApiClientError)) return null;
  if (error.status !== 409 || error.code !== "plan_limit_reached") return null;
  const { details } = error;
  if (!details || Array.isArray(details)) return null;
  const record = details as Record<string, unknown>;
  const { resource, current, limit } = record;
  // Бе `resource` рақамҳо маъно надоранд — ҳеҷ чиз СОХТА намешавад.
  if (typeof resource !== "string" || resource === "") return null;
  if (typeof current !== "number" || typeof limit !== "number") return null;
  return { resource, current, limit };
}

/**
 * Номи майдоне, ки такрор шудааст, ё `null`.
 *
 * Иерархия такрорро ҳамчун 409 `conflict` бо
 * `details = {reason: "duplicate", field: "..."}` бармегардонад — ин бо
 * «версия кӯҳна шуд» омехта нашавад, вагарна корбар паёми нодуруст мебинад.
 */
export function duplicateField(error: unknown): string | null {
  if (!(error instanceof ApiClientError)) return null;
  const { details } = error;
  if (!details || Array.isArray(details)) return null;
  const record = details as Record<string, unknown>;
  if (record.reason !== "duplicate") return null;
  return typeof record.field === "string" ? record.field : "";
}

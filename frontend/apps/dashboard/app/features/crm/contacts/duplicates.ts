// Хондани `details`-и хатои `duplicate_contact`.
//
// ЧАРО ФАЙЛИ ҶУДОГОНА. `ApiError.details` типи `Record<string, unknown>` дорад
// — яъне ҳар майдони он `unknown` аст ва бе тафтиш истифода шуда наметавонад.
// Ду роҳи нодуруст мавҷуд аст: `as ContactDuplicateDetails` (дурӯғ, ки ҳангоми
// тағйири backend ба хатои иҷроӣ мебарад) ва `any` (мамнӯъ). Роҳи дуруст —
// тафтиши воқеии шакл, ки ин ҷо ЯК бор навишта мешавад ва соф аст, бинобар ин
// бе render санҷида мешавад.

import { ApiClientError } from "@buildhub/api-client";
import type { ContactDuplicateCandidate } from "@buildhub/types";

/** Коди хатои backend барои дубликати контакт. */
export const DUPLICATE_CONTACT_CODE = "duplicate_contact";

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

/** Як номзади дубликат ё `null`, агар шакл мувофиқ набошад. */
function candidateOf(value: unknown): ContactDuplicateCandidate | null {
  const record = asRecord(value);
  if (record === null) return null;
  const { id, display_name: displayName } = record;
  if (typeof id !== "string" || id === "") return null;
  return {
    id,
    display_name: typeof displayName === "string" ? displayName : "",
    matched_on: asStringArray(record.matched_on),
  };
}

/**
 * Номзадҳои дубликат аз ҳар хатои дилхоҳ.
 *
 * Ҳам хатои 409 `duplicate_contact` ва ҳам хатои 403-и «иҷозати `force` нест»
 * ҳамон шакли `details`-ро доранд, бинобар ин як функсия ҳардуро мехонад.
 * Барои ҳар хатои дигар массиви ХОЛӢ бармегардад — даъваткунанда ҳеҷ шарти
 * иловагӣ нависад.
 */
export function duplicateCandidates(error: unknown): ContactDuplicateCandidate[] {
  if (!(error instanceof ApiClientError)) return [];
  const details = asRecord(error.details);
  if (details === null) return [];
  const raw = details.duplicates;
  if (!Array.isArray(raw)) return [];
  const result: ContactDuplicateCandidate[] = [];
  for (const item of raw) {
    const candidate = candidateOf(item);
    if (candidate !== null) result.push(candidate);
  }
  return result;
}

/**
 * Коди иҷозате, ки барои сохтани дубликат лозим аст — АЗ ХУДИ ХАТО.
 *
 * Сервер онро дар `force_permission` мефиристад. Агар набошад, `null`
 * бармегардад ва даъваткунанда ба константаи маҳаллӣ мегузарад — бинобар ин
 * тағйири коди backend UI-ро намешиканад.
 */
export function duplicateForcePermission(error: unknown): string | null {
  if (!(error instanceof ApiClientError)) return null;
  const details = asRecord(error.details);
  const code = details?.force_permission;
  return typeof code === "string" && code !== "" ? code : null;
}

/** Оё ин маҳз хатои дубликат аст (409 `duplicate_contact`)? */
export function isDuplicateContactError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.code === DUPLICATE_CONTACT_CODE;
}

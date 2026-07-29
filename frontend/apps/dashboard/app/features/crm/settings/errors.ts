// Хониши `details`-и хатоҳои ЛУҒАТ.
//
// Қабати муштарак (`shared/errors.ts`) хатоҳои УМУМИро мефаҳмад: массиви
// валидатсия ва объекти `{field}`/`{fields}`. Луғатҳо ду ҳолати ХОСИ худро
// доранд, ки он ҷо ҷой надоранд, зеро танҳо дар ин домен вомехӯранд:
//
//   1. коди такрорӣ — 409 бо `details.reason === "duplicate_code"`
//      (`services_dictionaries._duplicate_code`);
//   2. сатри СИСТЕМАВӢ — 400 бо `details.reason`-и мушаххас ва рӯйхати
//      `fields`/`editable_fields` (`services_dictionaries.guard_system_entry`).
//
// Ҳарду функсия СОФанд ва аз React вобаста нестанд.

import { ApiClientError } from "@buildhub/api-client";

/** `details`-и хато ҳамчун объект (на массив, на `null`). */
function detailObject(error: unknown): Record<string, unknown> | null {
  if (!(error instanceof ApiClientError)) return null;
  const { details } = error;
  if (details === null || details === undefined || Array.isArray(details)) return null;
  return details;
}

/**
 * Оё сервер такрори `code`-ро рад кард?
 *
 * Санҷиш маҳз аз рӯи `reason` меравад, на аз рӯи статуси 409: дар ҳамин домен
 * ихтилофи дигар низ шуда метавонад ва «коди такрорӣ» паёми нодуруст мебуд.
 */
export function isDuplicateCodeError(error: unknown): boolean {
  return detailObject(error)?.reason === "duplicate_code";
}

/** Кодҳои сабаби қулфи сатри системавӣ — маҳз ҳамонҳое, ки backend медиҳад. */
const SYSTEM_LOCK_REASONS: readonly string[] = [
  "system_dictionary_code_is_immutable",
  "system_dictionary_cannot_be_deactivated",
  "system_dictionary_field_is_immutable",
];

/** Оё хато ба қулфи сатри системавӣ тааллуқ дорад? */
export function isSystemLockError(error: unknown): boolean {
  const reason = detailObject(error)?.reason;
  return typeof reason === "string" && SYSTEM_LOCK_REASONS.includes(reason);
}

/**
 * Майдонҳое, ки дар сатри системавӣ тағйир дода намешаванд.
 *
 * Сарчашма — `details.fields`-и ҳамон хато. Рӯйхат дар frontend такрор
 * НАМЕШАВАД: агар backend рӯйхати `SYSTEM_EDITABLE_FIELDS`-ро тағйир диҳад, UI
 * худаш дуруст мемонад.
 */
export function systemLockedFields(error: unknown): readonly string[] {
  const fields = detailObject(error)?.fields;
  if (!Array.isArray(fields)) return [];
  return fields.filter((item): item is string => typeof item === "string");
}

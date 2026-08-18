// Доимиҳои МАРКАЗИ РИОЯИ ҚОНУН (Phase 17) — иҷозатҳо, роҳ ва ёварони ФОРМАТ.
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо қиматҳои
// собит ва функсияҳои СОФ, то ҳам саҳифа ва ҳам тест онро бе дарахти React
// ворид кунанд (ҳамон нақшаи `features/saas/shared/constants.ts`).

import { formatDate, type Locale } from "@buildhub/i18n";
import { COMPLIANCE_PERMISSIONS } from "@buildhub/types";

// =============================================================================
// 1. Иҷозатҳо — АЗ РЕЕСТРИ BACKEND, на аз тахмин
// =============================================================================
//
// `COMPLIANCE_PERMISSIONS` дар `@buildhub/types` нусхаи ДАСТИИ се рамзест, ки
// `apps/permissions/constants.py` сабт кардааст ва `services_export`/
// `services_deletion` онҳоро месанҷанд. Саҳифа ҳеҷ рамзро дар ҷои кор
// намесозад.
//
// *** ЧАРО САҲИФА ГЕЙТИ УМУМӢ НАДОРАД ***
// Амали ХУДӢ — содироти маълумоти ХУДАМ ва дархости несткунии ҳисоби ХУДАМ —
// ҳеҷ иҷозат намехоҳад: гейти `services_*._resolve_subject`/`resolve_subject`
// онро ошкоро сарфи назар мекунад. Гузоштани тамоми саҳифа пушти
// `compliance.export_company` маънои «барои гирифтани маълумоти худатон аз
// маъмур иҷозат пурсед»-ро дошт — маҳз он чизе, ки backend қасдан рад кардааст.
// Аз ин рӯ ин ҷо ТАНҲО амалҳои САТҲИ ШИРКАТ гейт доранд.

export const COMPLIANCE_PERMISSION_CODES = COMPLIANCE_PERMISSIONS;

/** Роҳи саҳифа — ҳар истинод аз ҳамин ҷо меояд. */
export const COMPLIANCE_ROUTE = "/settings/company/compliance";

// =============================================================================
// 2. Ёварони формат
// =============================================================================

/** Матни холии ягона — дар ҳама ҷадвалҳо айнан ҳамин аломат. */
export const EMPTY_TEXT = "—";

/** Сана барои намоиш; қимати холӣ -> `EMPTY_TEXT`. */
export function complianceDateText(
  locale: Locale,
  value: string | null | undefined
): string {
  if (value === null || value === undefined || value === "") return EMPTY_TEXT;
  return formatDate(locale, value);
}

/**
 * UUID барои сарлавҳаи `Idempotency-Key`.
 *
 * НУСХАИ ХУДИ ин домен аст ва ин қасдан: қоидаи лоиҳа мегӯяд, ки ҳар домен
 * ёварони худро дорад, то тағйири домени дигар ин саҳифаро нашиканад.
 * `crypto.randomUUID` дар муҳити тест ё контексти ғайри-secure метавонад
 * набошад — набудани он набояд амалро вайрон кунад. Fallback сифати
 * криптографӣ надорад ва ба он ниёз ҳам нест: калид танҳо бояд ЯГОНА бошад.
 */
export function newComplianceIdempotencyKey(): string {
  const cryptoRef = globalThis.crypto as Crypto | undefined;
  if (cryptoRef !== undefined && typeof cryptoRef.randomUUID === "function") {
    return cryptoRef.randomUUID();
  }
  const random = () => Math.floor(Math.random() * 0x100000000).toString(16);
  return `bh-compliance-${Date.now().toString(16)}-${random()}-${random()}`;
}

// =============================================================================
// 3. Коди хатои сервер — ЯК ҷои хониш
// =============================================================================

/**
 * Коди хатои `ApiClientError`, ё `"unknown"`.
 *
 * Саҳифа `instanceof`-ро истифода намебарад: дар тест ва дар сарҳади дубора
 * бастабандишуда хато метавонад аз realm-и дигари JS ояд ва шарти сахт онро
 * хомӯшона ба ҳолати «Хатогӣ»-и бе матн мебурд. Хониши сохторӣ кофист —
 * `ApiClientError` майдонҳои ҲАМВОРи `code`/`status`/`requestId`/`details`
 * дорад (на `payload`-и лона).
 */
export function errorCodeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && code !== "" ? code : "unknown";
}

/** `request_id` барои матни дастгирӣ; `null` агар набошад. */
export function errorRequestId(error: unknown): string | null {
  const requestId = (error as { requestId?: unknown } | null)?.requestId;
  return typeof requestId === "string" && requestId !== "" ? requestId : null;
}

/**
 * Рамзи иҷозати НАРАСИДА аз `details.required_permission`.
 *
 * `services_*` онро ошкоро мефиристад (`err.PermissionDenied(details={...})`)
 * — маҳз ҳамин рамз ба корбар нишон дода мешавад, то вай надонад «чизе манъ
 * аст», балки бидонад ЧӢ аз маъмур пурсад.
 */
export function requiredPermissionOf(error: unknown): string | null {
  const details = (error as { details?: unknown } | null)?.details as
    | { required_permission?: unknown }
    | null
    | undefined;
  const code = details?.required_permission;
  return typeof code === "string" && code !== "" ? code : null;
}

/** Оё хато маҳз «иҷозат нест» аст? */
export function isPermissionError(error: unknown): boolean {
  return errorCodeOf(error) === "permission_denied";
}

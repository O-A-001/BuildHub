// Гейтҳо, муҳофизҳо ва хониши филтрҳо барои содироти CRM.
//
// Ҳамаи функсияҳо СОФанд ва аз React вобаста нестанд — то қоидаҳо бе render
// санҷида шаванд.

import {
  CRM_EXPORT_FORMATS,
  CRM_EXPORT_STATUSES,
  CRM_EXPORT_TARGETS,
  type CrmExportFilterValues,
  type CrmExportFormat,
  type CrmExportStatus,
  type CrmExportTarget,
} from "@buildhub/types";
import { ApiClientError } from "@buildhub/api-client";

/**
 * Иҷозатҳои ҲАТМИИ ҳар домен — нусхаи `services_exports.EXPORT_GATES`.
 *
 * Ҳама якҷоя талаб мешаванд (`check_export_gate` дар ҳалқа месанҷад). Ҳамон
 * конвенсияи `features/crm/navigation.ts`: код дар frontend ихтироъ намешавад,
 * балки аз backend нусхабардорӣ мешавад. Санҷиши ҳақиқӣ дар сервер аст — ин ҷо
 * танҳо он аст, ки корбар домени барояш дастнораси набинад ва баъд 403 нагирад.
 */
export const CRM_EXPORT_GATES: Readonly<Record<CrmExportTarget, readonly string[]>> = {
  contacts: ["crm_contact.export"],
  leads: ["crm_lead.export"],
  opportunities: ["crm_opportunity.view", "crm_lead.export"],
  activities: ["crm_activity.view", "crm_lead.export"],
  showings: ["crm_showing.view", "crm_lead.export"],
  reservations: ["reservation.export"],
};

/** Бе ин иҷозат телефон ва почта дар файл НИҚОБ мешаванд. */
export const CRM_EXPORT_SENSITIVE_PERMISSION = "crm_contact.view_sensitive";

/** Бе ин иҷозат фаъолияти хусусӣ ба файл намеафтад. */
export const CRM_EXPORT_PRIVATE_PERMISSION = "crm_activity.view_private";

/** Функсияи санҷиши иҷозат (`useAuth().hasPermission`). */
export type CrmPermissionCheck = (code: string) => boolean;

/** Оё корбар ин доменро содир карда метавонад? */
export function canExportTarget(
  target: CrmExportTarget,
  hasPermission: CrmPermissionCheck
): boolean {
  return CRM_EXPORT_GATES[target].every((code) => hasPermission(code));
}

/** Домен-ҳои дастрас бо нигоҳ доштани тартиби қарордод. */
export function allowedExportTargets(
  hasPermission: CrmPermissionCheck
): readonly CrmExportTarget[] {
  return CRM_EXPORT_TARGETS.filter((target) => canExportTarget(target, hasPermission));
}

// --- муҳофизҳои тип -----------------------------------------------------------
export function isExportTarget(value: string): value is CrmExportTarget {
  return (CRM_EXPORT_TARGETS as readonly string[]).includes(value);
}

export function isExportFormat(value: string): value is CrmExportFormat {
  return (CRM_EXPORT_FORMATS as readonly string[]).includes(value);
}

export function isExportStatus(value: string): value is CrmExportStatus {
  return (CRM_EXPORT_STATUSES as readonly string[]).includes(value);
}

// --- филтрҳо аз суроға --------------------------------------------------------
/**
 * Префикси филтрҳои содирот дар query string.
 *
 * *** ЧАРО ПРЕФИКС ***
 * Дар ҳамин саҳифа ДУ манбаи query string ҳаст: филтрҳои худи ҷадвали таърих
 * (`useCrmList` онҳоро `status`/`target`/`format` меномад) ва филтрҳое, ки
 * саҳифаи рӯйхати домен ҳамчун «ҳамин намудро содир кун» мефиристад. Бе
 * префикс `?status=new` ду маънои гуногун медошт ва яке дигареро вайрон
 * мекард. Бо `f.` ҳеҷ бархӯрд нест.
 */
export const CRM_EXPORT_FILTER_PREFIX = "f.";

/** Калиди query барои домени пешакӣ интихобшуда. */
export const CRM_EXPORT_TARGET_PARAM = "export";

/**
 * Филтрҳои содиротро аз суроға мехонад.
 *
 * Қиматҳои холӣ партофта мешаванд: `?f.status=` маънои филтр надорад ва
 * сервер онро ба ҳар ҳол ҳамчун сатри холӣ мегирифт.
 */
export function filtersFromSearch(params: URLSearchParams): CrmExportFilterValues {
  const filters: CrmExportFilterValues = {};
  for (const [key, value] of params.entries()) {
    if (!key.startsWith(CRM_EXPORT_FILTER_PREFIX)) continue;
    const name = key.slice(CRM_EXPORT_FILTER_PREFIX.length);
    if (name === "" || value === "") continue;
    filters[name] = value;
  }
  return filters;
}

/** Домени пешакӣ интихобшуда аз суроға ё `null`. */
export function targetFromSearch(params: URLSearchParams): CrmExportTarget | null {
  const raw = params.get(CRM_EXPORT_TARGET_PARAM) ?? "";
  return isExportTarget(raw) ? raw : null;
}

/**
 * Рӯйхати филтрҳои ИҶОЗАТДОДАШУДА аз хатои 400-и сервер.
 *
 * Backend ҳангоми калиди номаълум `details.allowed`-ро мефиристад
 * (`validate_filters`). Маҳз он сарчашмаи ҳақиқати «кадом филтрҳо мумкинанд»
 * аст: дар frontend ягон рӯйхати сахткодшуда вуҷуд надорад, зеро он аз
 * `FilterSet`-и ҳар домен вобаста аст ва ҳеҷ endpoint онро эълон намекунад.
 */
export function allowedFiltersFromError(error: unknown): readonly string[] {
  if (!(error instanceof ApiClientError)) return [];
  const { details } = error;
  if (details === null || details === undefined || Array.isArray(details)) return [];
  const allowed = details.allowed;
  if (!Array.isArray(allowed)) return [];
  return allowed.filter((item): item is string => typeof item === "string");
}

/**
 * Оё истиноди файл аз рӯи вақт кӯҳна шудааст?
 *
 * Сервер баъди `expires_at` 410 `export_expired` медиҳад ва файлро нест
 * мекунад. UI ҳамон ҳисобро мекунад, то тугмаи бефоида фаъол намонад.
 */
export function isExportExpired(expiresAt: string | null, now: number = Date.now()): boolean {
  if (expiresAt === null) return false;
  const timestamp = Date.parse(expiresAt);
  return Number.isFinite(timestamp) && timestamp <= now;
}

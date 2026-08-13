// Табдили хатои backend ба калиди i18n.
//
// ЧАРО ин ҷо, на дар ҳар саҳифа: оператор ҳеҷ гоҳ набояд коди хом
// (`company_already_suspended`) ё матни хоми backend-ро бинад. Ҳамин ҷо
// қоидаи ягона аст: агар барои коди backend матни тарҷумашуда бошад — ҳамон,
// вагарна калиди fallback-и худи саҳифа.

import { ApiClientError, SupportSessionTtlRangeError } from "@buildhub/api-client";
import { hasTranslation, type Locale } from "@buildhub/i18n";

/**
 * Калиди i18n барои хатои гирифташуда.
 *
 * `fallbackKey` калиди КОНТЕКСТӢ аст (масалан «боздоштан иҷро нашуд»), на
 * паёми умумӣ — вагарна оператор аз хатои шабака ва аз 409-и рақобат ҳамон
 * як ҷумларо мегирифт.
 *
 * *** ДУ МАНБАИ ХАТО ***
 * Ғайр аз `ApiClientError`, домени `platform` як хатои МАҲАЛЛӢ дорад:
 * `SupportSessionTtlRangeError` (TTL > 60) пеш аз шабака партофта мешавад,
 * то як «тир»-и throttle-и `platform_impersonate` бефоида нарасад. Коди он
 * АЙНАН ҳамон коди backend аст, бинобар ин ҳарду роҳ ба ҲАМОН матн мерасанд.
 */
export function platformErrorKey(locale: Locale, error: unknown, fallbackKey: string): string {
  const code =
    error instanceof SupportSessionTtlRangeError
      ? error.code
      : error instanceof ApiClientError
        ? error.code
        : "";
  if (code === "") return fallbackKey;
  const key = `platform.errors.${code}`;
  return hasTranslation(locale, key) ? key : fallbackKey;
}

/**
 * Оё хато маънои «ин ҷо чизе барои дидан нест»-ро дорад.
 *
 * Дарвозаи `IsPlatformStaff` барои корбари бе узвияти платформа 404
 * мепартояд, на 403 — то худи МАВҶУДИЯТи консол пинҳон монад. Дар доираи
 * консол ин ҳолати ОДДӢ аст (нақши нокифоя), на носозии система, ва саҳифаҳо
 * бояд онро аз хатои техникӣ фарқ кунанд.
 */
export function isAccessError(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    (error.status === 404 || error.status === 403 || error.code === "platform_access_denied")
  );
}

/**
 * Ҳолати ПУРРАИ хато барои ҳолатҳои UX-и §9.
 *
 * *** ЧАРО ЯК ОБЪЕКТ, НА СЕ ДАЪВАТИ ҶУДО ***
 * Ҳар саҳифаи ин мавҷ панҷ ҳолатро фарқ мекунад: бор, холӣ, хато,
 * «дастрасӣ нест» (бо коди иҷозат) ва «ёфт нашуд». Пеш аз ин ҳар саҳифа се
 * функсияро алоҳида даъват мекард ва тартиби санҷиш дар ҳар кадом фарқ
 * мекард — дар як ҷо 403 ҳамчун хатои техникӣ, дар ҷои дигар ҳамчун
 * «дастрасӣ нест» хонда мешуд.
 *
 * `requestId` танҳо вақте пур мешавад, ки backend онро ВОҚЕАН фиристода
 * бошад: сатри холӣ дар экран ба оператор рақами қалбакӣ медод, ки ӯ ба
 * тими платформа мефиристод.
 */
export interface PlatformErrorState {
  /** Калиди i18n-и паём. */
  key: string;
  /** `""` — сервер `request_id` надод (масалан хатои шабака). */
  requestId: string;
  /** 403/404-и дарвоза — «ин ҷо чизе барои дидан нест». */
  forbidden: boolean;
  /** 404-и ЗАХИРА (масалан `plan_not_found`) — аз «дастрасӣ нест» ҶУДО. */
  notFound: boolean;
  /** `details.required_permission`-и `platform_access_denied`, агар бошад. */
  requiredPermission: string;
}

/** `details` метавонад массив, объект ё `null` бошад — танҳо объект калид дорад. */
function detailString(error: ApiClientError, key: string): string {
  const details = error.details;
  if (details === null || Array.isArray(details)) return "";
  const value = (details as Record<string, unknown>)[key];
  return typeof value === "string" ? value : "";
}

export function describePlatformError(
  locale: Locale,
  error: unknown,
  fallbackKey: string
): PlatformErrorState {
  const key = platformErrorKey(locale, error, fallbackKey);
  if (!(error instanceof ApiClientError)) {
    return { key, requestId: "", forbidden: false, notFound: false, requiredPermission: "" };
  }
  return {
    key,
    requestId: error.requestId ?? "",
    forbidden: error.status === 403 || error.code === "platform_access_denied",
    // `IsPlatformStaff` барои корбари бе узвият низ 404 медиҳад, вале он
    // коди `platform_access_denied` дорад — ҳамин фарқ ду ҳолатро ҷудо
    // мекунад ва саҳифа матни дурустро интихоб мекунад.
    notFound: error.status === 404 && error.code !== "platform_access_denied",
    requiredPermission: detailString(error, "required_permission"),
  };
}

/**
 * Калидҳои НОШИНОСИ `plan_feature_unknown` ҳамчун сатри омода.
 *
 * `details` шакли ЯГОНА дорад (`services_plans._unknown`):
 * `{field, unknown: [...], known: [...]}`. Саҳифа маҳз калиди АЙБДОРРО
 * нишон медиҳад — вагарна оператор дар рӯйхати 14 имконият кадомашро хато
 * навиштааст, намедонист.
 */
export function unknownPlanKeys(error: unknown): string[] {
  if (!(error instanceof ApiClientError) || error.code !== "plan_feature_unknown") return [];
  const details = error.details;
  if (details === null || Array.isArray(details)) return [];
  const unknown = (details as Record<string, unknown>).unknown;
  return Array.isArray(unknown) ? unknown.filter((item): item is string => typeof item === "string") : [];
}

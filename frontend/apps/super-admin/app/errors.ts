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

// Табдили қимати хоми backend ба матни ХОНДАШАВАНДА барои харидор.
//
// *** ЧАРО ЯК ҶОЙ ***
// Ҳар саҳифаи портал ҳамон се саволро дорад: «агар `null` бошад чӣ нависем»,
// «масоҳатро чӣ тавр формат кунем» ва «ҳолати `contract_pending`-ро чӣ тавр
// нависем». Ҳар нусхаи ин мантиқ як имконияти нав буд, ки коди хом ба экран
// барояд. Ин ҷо ЯГОНА қоида: агар тарҷума набошад — «маълумот нест», ҳеҷ гоҳ
// худи код.
//
// Файл `.ts` аст, на `.tsx`: ин ҷо ҳеҷ JSX нест — танҳо сатр ва класс.

import { formatDecimal, hasTranslation, type Locale } from "@buildhub/i18n";

/** `t`-и `useLocale()` — ҳамин имзо дар ҳамаи саҳифаҳо. */
export type Translate = (key: string) => string;

/** «маълумот нест» — ЯГОНА ҷои ин матн. */
export function noData(t: Translate): string {
  return t("customerPortal.common.value.none");
}

/** Матн ё «маълумот нест» (сатри холии backend низ «нест» ҳисоб мешавад). */
export function textOrNone(t: Translate, value: string | null | undefined): string {
  return typeof value === "string" && value.trim() !== "" ? value : noData(t);
}

/**
 * Адад ё «маълумот нест».
 *
 * `0` қимати ҲАҚИҚӢ аст ва ҳамчун `0` намоиш дода мешавад — санҷиш маҳз
 * `null`/`undefined`-ро мебинад, на `falsy`-ро.
 */
export function numberOrNone(t: Translate, value: number | null | undefined): string {
  return value === null || value === undefined ? noData(t) : String(value);
}

/**
 * Масоҳат: «62,50 м²».
 *
 * Қимат Decimal-и САТР аст ва ҳеҷ гоҳ ба `number` табдил намеёбад
 * (`formatDecimal` бо BigInt кор мекунад).
 */
export function areaOrNone(
  locale: Locale,
  t: Translate,
  value: string | null | undefined
): string {
  if (value === null || value === undefined || value === "") return noData(t);
  return `${formatDecimal(locale, value, 2)} ${t("customerPortal.common.value.squareMeters")}`;
}

/** Ҳиссаи моликият: «50,00 %». */
export function percentOrNone(
  locale: Locale,
  t: Translate,
  value: string | null | undefined
): string {
  if (value === null || value === undefined || value === "") return noData(t);
  return `${formatDecimal(locale, value, 2)} %`;
}

/**
 * Ҳолати алоқа ба ҷумлаи фаҳмо (§96).
 *
 * Агар backend ҳолати НАВ илова кунад ва тарҷума ҳанӯз набошад, харидор
 * «маълумот нест» мебинад — на `handover_pending`. Коди хом ҳеҷ гоҳ ба экран
 * намебарояд.
 */
export function statusText(locale: Locale, t: Translate, status: string): string {
  const key = `customerPortal.properties.status.${status}`;
  return hasTranslation(locale, key) ? t(key) : noData(t);
}

/**
 * Навъи ороиш (`finishing_type`) ба матн.
 *
 * *** ЧАРО КАЛИДИ `public.apartments.` ***
 * Ҳамон луғате истифода мешавад, ки сомонаи ОММАВӢ дорад — он аллакай барои
 * ХАРИДОР навишта шудааст («Калид ба даст», на «turnkey»). Нусхаи дуюми
 * ҳамон шаш матн дар namespace-и портал ду ҷои тарҷума месохт.
 */
export function finishingText(locale: Locale, t: Translate, code: string): string {
  const key = `public.apartments.finishing.${code}`;
  return code !== "" && hasTranslation(locale, key) ? t(key) : noData(t);
}

/** Нақши муштарӣ (харидор/ҳамхаридор/…) — ҳамон қоидаи `statusText`. */
export function roleText(locale: Locale, t: Translate, role: string): string {
  const key = `customerPortal.properties.role.${role}`;
  return hasTranslation(locale, key) ? t(key) : noData(t);
}

/**
 * Классҳои CSS-и нишонаи ҳолат.
 *
 * *** РАНГ ЯГОНА НИШОНА НЕСТ (§95) ***
 * Ранг танҳо ТАКРОРи маънист: дар канори он ҳамеша МАТН меистад
 * (`statusText`) ва нуқтаи шакли пур/холӣ. Корбари ранггумкунанда ҳеҷ
 * маълумотро гум намекунад.
 */
export function statusTone(status: string): string {
  switch (status) {
    case "handed_over":
      return "badge badge--done";
    case "contracted":
    case "active":
      return "badge badge--ok";
    case "cancelled":
      return "badge badge--off";
    default:
      // `reserved`, `contract_pending`, `handover_pending` ва ҳар ҳолати нав.
      return "badge badge--wait";
  }
}

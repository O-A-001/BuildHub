"use client";

// Форматкунии бахшҳои аналитикӣ (Phase 10.7–10.9).
//
// *** СЕ ҚОИДАИ ОҲАНИН ***
//
// 1. **Ҳеҷ `parseFloat` дар намоиши пул.** Ҳар маблағ `DecimalString` аст ва
//    ҳамон тавр форматкунӣ мешавад (`formatMoney`/`formatDecimal` бо BigInt
//    кор мекунанд). `Number.parseFloat` танҳо дар `chartValue()`-и қабати
//    муштарак иҷозат аст — он ҷо натиҷа ба ГЕОМЕТРИЯ меравад ва ҳеҷ гоҳ ба
//    экран.
//
// 2. **Блоки `available: false` ҲОЛАТИ СЕЮМ аст.** На хато ва на «холӣ». Ду
//    предикати ин ҷо (`isAvailable`) ба TypeScript имкон медиҳанд, ки шохаро
//    худаш танг кунад — саҳифа наметавонад рақами блоки дастнорасро бихонад.
//
// 3. **Каср ва фоиз ду чизи гуногунанд.** Backend `_rate` -ро ҳамчун каср
//    0..1 бо чор рақам ва `_percent` -ро ҳамчун 0..100 медиҳад. Зарб ба 100
//    дар мизоҷ ҲИСОБИ КЛИЕНТ мебуд (§31), бинобар ин каср ҳамчун каср нишон
//    дода мешавад.

import type { Locale } from "@buildhub/i18n";
import type {
  ExecutiveSectionBlock,
  ExecutiveSectionRowIdentity,
} from "@buildhub/types";
import { EMPTY_TEXT, countText, decimalText, moneyText, percentText } from "../shared";
import { has } from "../overview";

// =============================================================================
// 1. Блокҳои шартӣ
// =============================================================================

/**
 * Оё блок хондашаванда аст.
 *
 * Predicate аст, на `boolean`-и оддӣ: пас аз он TypeScript медонад, ки
 * майдонҳои мазмун вуҷуд доранд ва хондани онҳо бехатар аст.
 */
export function isAvailable<T>(
  block: ExecutiveSectionBlock<T> | null | undefined
): block is T & { available: true } {
  return block !== null && block !== undefined && block.available === true;
}

/**
 * Калиди сабаби блоки дастнорас.
 *
 * Ҳеҷ гоҳ сатри холӣ намедиҳад: агар backend рӯзе `reason_key`-ро фаромӯш
 * кунад, корбар ҳамоно матни фаҳморо мебинад, на ҷои холӣ.
 */
export function unavailableReasonKey<T>(
  block: ExecutiveSectionBlock<T> | null | undefined
): string {
  if (block === null || block === undefined || block.available === true) {
    return "executive.sections.unavailableHint";
  }
  const key = block.reason_key;
  return typeof key === "string" && key !== "" ? key : "executive.sections.unavailableHint";
}

// =============================================================================
// 2. Асъор
// =============================================================================

/**
 * Асъори бахш — аз аввалин сатри `by_project`, ки онро дорад.
 *
 * *** ЧАРО НЕ АЗ ЛИФОФА ***
 * Ҷамъбастҳои бахш (`project_costs`, `inventory_value` …) майдони `currency`
 * НАДОРАНД: асъор ба ЛОИҲА баста аст, на ба ширкат. Бе `view_financial`
 * калиди `currency` умуман дар сатр нест — ва он гоҳ маблағ ҳамчун адади
 * оддӣ форматкунӣ мешавад, на бо аломати асъори тахминӣ.
 */
export function sectionCurrency(
  rows: readonly (ExecutiveSectionRowIdentity & { currency?: string })[] | undefined
): string {
  for (const row of rows ?? []) {
    if (has(row, "currency") && typeof row.currency === "string" && row.currency !== "") {
      return row.currency;
    }
  }
  return "";
}

// =============================================================================
// 3. Форматкунакҳо
// =============================================================================

/** Маблағ; агар асъор номаълум бошад — адади даҳӣ, бе аломати сохта. */
export function amountText(
  locale: Locale,
  value: string | null | undefined,
  currency: string
): string {
  if (value === null || value === undefined || value === "") return EMPTY_TEXT;
  return currency === "" ? decimalText(locale, value, 2) : moneyText(locale, value, currency);
}

/** Каср 0..1 (`_rate`) — ба фоиз табдил дода НАМЕШАВАД (ниг. қоидаи 3). */
export function rateText(locale: Locale, value: string | null | undefined): string {
  return decimalText(locale, value, 4);
}

/** Фоизи 0..100, ки сервер аллакай ҳисоб кардааст (`_percent`). */
export function sectionPercentText(locale: Locale, value: string | null | undefined): string {
  return percentText(locale, value, 2);
}

/** Адади бутуни сервер. */
export function sectionCountText(locale: Locale, value: number | null | undefined): string {
  return countText(locale, value);
}

/** Миқдори моддӣ (`_amount`) — ду рақами аср, бе асъор. */
export function quantityText(locale: Locale, value: string | null | undefined): string {
  return decimalText(locale, value, 2);
}

/**
 * Соат бо `null`-и МАЪНОДОР.
 *
 * `null` ин ҷо «ҳанӯз ягон нуқс ҳал нашудааст» аст, на «сифр соат» — ду
 * ҷавоби тамоман гуногун. Матни fallback аз даъваткунанда меояд.
 */
export function hoursText(
  locale: Locale,
  value: string | null | undefined,
  fallback: string
): string {
  if (value === null || value === undefined || value === "") return fallback;
  return decimalText(locale, value, 2);
}

/**
 * Номи моҳ барои сатри `TruncMonth`.
 *
 * `null` дар маълумоти воқеӣ вомехӯрад (шартномаи бе санаи имзо) ва он
 * набояд ҳамчун сана форматкунӣ шавад.
 */
export function monthText(
  locale: Locale,
  value: string | null | undefined,
  fallback: string
): string {
  if (value === null || value === undefined || value === "") return fallback;
  const parts = value.split("-");
  const year = parts[0] ?? "";
  const month = parts[1] ?? "";
  if (year === "" || month === "") return fallback;
  return new Intl.DateTimeFormat(locale === "tg" ? "ru" : locale, {
    year: "numeric",
    month: "short",
  }).format(new Date(Number(year), Number(month) - 1, 1));
}

/**
 * Матни сатили пиршавӣ: `0–30 рӯз` ё `180 рӯз ва зиёдтар`.
 *
 * Аз ҷузъҳои ТАРҶУМАШУДА сохта мешавад, на аз ҷумлаи тайёр бо placeholder —
 * тести parity ҳар `{name}`-ро сурх мекунад.
 */
export function agingBucketLabel(
  t: (key: string) => string,
  fromDays: number,
  toDays: number | null
): string {
  const unit = t("executive.sections.sales.bucketDays");
  if (toDays === null) return `${fromDays} ${unit} ${t("executive.sections.sales.bucketPlus")}`;
  return `${fromDays}–${toDays} ${unit}`;
}

/**
 * Номи қадами воронка; қадами НОШИНОС худи кодро НАМЕДИҲАД.
 *
 * §127: агар CRM рӯзе қадами нав илова кунад, роҳбар «Номаълум»-ро мебинад,
 * на `ready_for_contract`-и хом.
 */
export function funnelStepLabel(t: (key: string) => string, step: string): string {
  const key = `executive.sections.sales.funnelStep.${step}`;
  const text = t(key);
  return text === key ? t("executive.common.unknown") : text;
}

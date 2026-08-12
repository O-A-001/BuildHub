"use client";

// Форматкунии қиматҳои сатри лоиҳа ва кортҳо (Phase 10.3/10.4).
//
// *** ДУ ҚОИДАИ ОҲАНИН ***
//
// 1. **`key in obj`, на `obj[key] != null`.** `services_engine._mask_row`
//    майдони домени манъшударо аз ҷавоб БЕРУН мекунад. `row.budget != null`
//    ҳарду ҳолатро («шумо ҳақ надоред» ва «сифр») ба ЯК натиҷа меовард ва
//    корбари бе `executive.view_financial` корти «0,00»-ро медид — яъне рақами
//    сохта. `has(row, "budget")` маҳз ҳамин фарқро нигоҳ медорад.
//
// 2. **Ҳеҷ `parseFloat` дар намоиш.** Ҳар маблағ ва фоиз `DecimalString` аст
//    ва ҳамон тавр форматкунӣ мешавад (`formatMoney`/`formatDecimal` бо
//    BigInt кор мекунанд). `Number.parseFloat` танҳо дар `chartValue()`-и
//    қабати муштарак иҷозат аст — он ҷо натиҷа ба ГЕОМЕТРИЯ меравад.

import type { Locale } from "@buildhub/i18n";
import type { ExecutiveKPIValue, ExecutiveProjectRow } from "@buildhub/types";
import {
  EMPTY_TEXT,
  countText,
  dateText,
  decimalText,
  moneyText,
  percentText,
} from "../shared";

/**
 * Оё калид дар ҷавоб ҲАСТ.
 *
 * Ин ягона роҳи дурусти санҷиши иҷозат дар ин домен аст — ниг. эзоҳи модул.
 */
export function has<T extends object>(row: T | null | undefined, key: string): boolean {
  return row !== null && row !== undefined && Object.prototype.hasOwnProperty.call(row, key);
}

/** Майдонҳои МАБЛАҒ — бо асъори сатр форматкунӣ мешаванд. */
export const MONEY_FIELDS: ReadonlySet<string> = new Set([
  "budget",
  "current_budget",
  "committed",
  "actual",
  "paid",
  "invoiced",
  "outstanding",
  "etc",
  "eac",
  "vac",
  "inventory_value_total",
  "inventory_value_sold",
  "receivables_scheduled",
  "receivables_paid",
  "receivables_outstanding",
  "receivables_overdue",
]);

/** Фоизи 0..100, ки сервер аллакай ҳисоб кардааст (`_percent`). */
export const PERCENT_FIELDS: ReadonlySet<string> = new Set([
  "variance_percent",
  "margin_percent",
  "sell_through_rate",
  "collection_rate",
  "progress_planned",
  "progress_actual",
  "progress_variance",
]);

/**
 * Ҳисса 0..1 (`_rate`) — ба ФОИЗ табдил дода НАМЕШАВАД.
 *
 * Зарб ба 100 ҳисоби клиент мебуд; сервер ин рақамро қасдан ҳамчун каср
 * медиҳад ва мо онро бо чор рақам нишон медиҳем.
 */
export const RATE_FIELDS: ReadonlySet<string> = new Set([
  "milestone_on_time_rate",
  "inspection_pass_rate",
]);

export const DATE_FIELDS: ReadonlySet<string> = new Set(["progress_as_of"]);

export const BOOLEAN_FIELDS: ReadonlySet<string> = new Set([
  "at_risk",
  "progress_at_risk",
  "progress_stale",
]);

export interface FieldFormatContext {
  locale: Locale;
  t: (key: string) => string;
  /** Асъори сатр; холӣ бошад маблағ ҳамчун адади оддӣ форматкунӣ мешавад. */
  currency: string;
}

/**
 * Як қимати сатри лоиҳа ҳамчун матн.
 *
 * `unknown` мегирад ва ҳеҷ гоҳ `throw` намекунад: набори майдонҳо ба иҷозат
 * вобаста аст ва навъи дақиқи ҳар кадоме дар runtime маълум нест.
 */
export function fieldText(
  context: FieldFormatContext,
  field: string,
  value: unknown
): string {
  const { locale, t, currency } = context;
  if (value === null || value === undefined || value === "") return EMPTY_TEXT;

  if (BOOLEAN_FIELDS.has(field)) {
    return value === true ? t("common.yes") : t("common.no");
  }
  if (DATE_FIELDS.has(field)) return dateText(locale, String(value));
  if (MONEY_FIELDS.has(field)) {
    return currency === ""
      ? decimalText(locale, String(value))
      : moneyText(locale, String(value), currency);
  }
  if (PERCENT_FIELDS.has(field)) return percentText(locale, String(value), 2);
  if (RATE_FIELDS.has(field)) return decimalText(locale, String(value), 4);
  if (typeof value === "number") return countText(locale, value);
  if (typeof value === "boolean") return value ? t("common.yes") : t("common.no");
  return decimalText(locale, String(value));
}

/** Асъори сатр — бе `executive.view_financial` калид умуман нест. */
export function rowCurrency(row: Pick<ExecutiveProjectRow, "currency"> | null | undefined): string {
  return has(row, "currency") && typeof row?.currency === "string" ? row.currency : "";
}

/** Матни номи майдон — ҳеҷ калиди хом ба экран намерасад (§127). */
export function fieldLabel(t: (key: string) => string, field: string): string {
  const key = `executive.field.${field}`;
  const text = t(key);
  return text === key ? field : text;
}

// =============================================================================
// KPI
// =============================================================================

/**
 * Қимати KPI аз рӯи ВОҲИДи он.
 *
 * `currency` ин ҷо намеояд: `kpis/values/` асъорро НАМЕДИҲАД (он ба ширкат
 * вобаста аст ва дар сатри лоиҳа мебошад), бинобар ин маблағ ҳамчун адади
 * даҳӣ форматкунӣ мешавад ва воҳид дар паҳлӯи он ҳамчун МАТН меистад.
 */
export function kpiValueText(
  locale: Locale,
  kpi: Pick<ExecutiveKPIValue, "unit" | "value">
): string {
  if (kpi.value === null) return EMPTY_TEXT;
  switch (kpi.unit) {
    case "percent":
      return percentText(locale, kpi.value, 2);
    case "count":
      return decimalText(locale, kpi.value, 0);
    case "ratio":
      return decimalText(locale, kpi.value, 4);
    default:
      return decimalText(locale, kpi.value, 2);
  }
}

/**
 * Самти фарқ аз рӯи АЛОМАТи сатр, на аз рӯи `parseFloat`.
 *
 * Дар ru/tg ҷудокунандаи касрӣ вергул аст ва `Number.parseFloat("−12,5")`
 * натиҷаи нодуруст медод. Аломат ин ҷо аз худи сатри сервер хонда мешавад —
 * он ҳамеша шакли мошинии `-12.50` дорад.
 */
export function deltaDirection(delta: string | null): "up" | "down" | "flat" {
  if (delta === null || delta === "") return "flat";
  if (delta.startsWith("-")) return "down";
  if (/^0+(\.0+)?$/.test(delta)) return "flat";
  return "up";
}

/** Барои KPI-и `lower_is_better` коҳиш хабари ХУБ аст. */
export function invertDeltaTone(direction: string): boolean {
  return direction === "lower_is_better";
}

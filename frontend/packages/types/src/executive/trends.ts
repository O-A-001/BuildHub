// Тренди ченакҳо (Phase 10.9 — §81, §82, §136).
//
// Сарчашма: `backend/apps/executive/services_trends.py` ва `views_trends.py`.
//
// *** §136 — ҶАВОБ БОЯД ГӮЯД, КИ РАҚАМ АЗ КУҶОСТ ***
// `source` ду қимат дорад: `snapshot` (суратҳои яхкардашуда) ва `live` (ҳанӯз
// ягон сурат нест — ЯК нуқтаи имрӯза аз ҳисоби зинда). Бе ин майдон роҳбар ду
// графики шабеҳро якхела мехонд. UI ҲАТМАН онро нишон медиҳад.

import type { DecimalString, ISODate, ISODateTime, UUID } from "../index";

/** Тирезаҳои §82 — калидҳои `services_trends.TREND_WINDOWS`. */
export const EXECUTIVE_TREND_WINDOWS = ["7d", "30d", "90d", "12m"] as const;

export type ExecutiveTrendWindow = (typeof EXECUTIVE_TREND_WINDOWS)[number];

/** Пешфарзи backend (`services_trends.DEFAULT_WINDOW`). */
export const EXECUTIVE_TREND_DEFAULT_WINDOW: ExecutiveTrendWindow = "30d";

/**
 * 11 ченаки `services_trends.TREND_METRICS` бо ҳамон тартиб.
 *
 * Рӯйхат ҚАСДАН кӯтоҳ аст: сурат бояд арзон бошад. UI ин рӯйхатро танҳо
 * барои санҷиши қарордод дорад — интихобкунанда ҲАМЕША аз
 * `GET trends/metrics/` пур мешавад, зеро он ченаки МАНЪШУДАро мебарорад.
 */
export const EXECUTIVE_TREND_METRIC_CODES = [
  "sales.units_sold",
  "sales.value_sold",
  "cash.collected",
  "customers.receivables_overdue",
  "customers.receivables_overdue_items",
  "construction.progress_actual",
  "finance.budget",
  "finance.actual",
  "finance.forecast",
  "quality.defects_critical_open",
  "workforce.headcount",
  "risk.open_risks",
] as const;

export type ExecutiveTrendMetricCode = (typeof EXECUTIVE_TREND_METRIC_CODES)[number];

/** Воҳиди ченак — `TrendMetric.unit`. */
export const EXECUTIVE_TREND_UNITS = ["count", "currency", "percent"] as const;

export type ExecutiveTrendUnit = (typeof EXECUTIVE_TREND_UNITS)[number];

/** Ҷамъкунак — `AGG_SUM`/`AGG_AVG`. «Пешрафт 40%»-и ду лоиҳа 80% намешавад. */
export const EXECUTIVE_TREND_AGGREGATES = ["sum", "avg"] as const;

export type ExecutiveTrendAggregate = (typeof EXECUTIVE_TREND_AGGREGATES)[number];

/** §136 — `SOURCE_SNAPSHOT`/`SOURCE_LIVE`. */
export const EXECUTIVE_TREND_SOURCES = ["snapshot", "live"] as const;

export type ExecutiveTrendSource = (typeof EXECUTIVE_TREND_SOURCES)[number];

/** Ҳадди нуқтаҳои ҷавоб (`services_trends.MAX_POINTS`). */
export const EXECUTIVE_TREND_MAX_POINTS = 400;

/** Як банди реестр — `GET /executive/trends/metrics/`. */
export interface ExecutiveTrendMetric {
  code: ExecutiveTrendMetricCode | (string & {});
  /** `executive.trend.<code>` — калиди i18n, на матн. */
  name_key: string;
  unit: ExecutiveTrendUnit | (string & {});
  aggregate: ExecutiveTrendAggregate | (string & {});
  /** Иҷозати домен; ченаки манъшуда дар рӯйхат УМУМАН нест (§107). */
  permission: string;
}

export interface ExecutiveTrendMetricList {
  count: number;
  windows: ExecutiveTrendWindow[];
  metrics: ExecutiveTrendMetric[];
}

/** Як нуқтаи диаграмма. Қимат ҲАМЕША сатр аст — ҳеҷ `number`. */
export interface ExecutiveTrendPoint {
  date: ISODate;
  value: DecimalString;
}

/**
 * Як сатри ҷадвал.
 *
 * `delta`/`delta_percent` дар СЕРВЕР ҳисоб мешаванд: агар мизоҷ онҳоро
 * мешумурд, веб ва мобил ду фоизи гуногун нишон медоданд. `null` дар сатри
 * АВВАЛ (пешина нест) ва ҳангоми пешинаи сифр.
 */
export interface ExecutiveTrendTableRow {
  date: ISODate;
  value: DecimalString;
  delta: DecimalString | null;
  delta_percent: DecimalString | null;
}

export interface ExecutiveTrendFilters {
  project: UUID | null;
  portfolio: UUID | null;
}

export interface ExecutiveTrend {
  metric: ExecutiveTrendMetricCode | (string & {});
  name_key: string;
  unit: ExecutiveTrendUnit | (string & {});
  aggregate: ExecutiveTrendAggregate | (string & {});
  window: ExecutiveTrendWindow;
  date_from: ISODate;
  date_to: ISODate;
  /** §136 — «аз сурат» ё «зинда». */
  source: ExecutiveTrendSource;
  /** Санаи охирини маълумот; `null` = ягон нуқта нест. */
  as_of: ISODate | null;
  /** Барои диаграмма. */
  points: ExecutiveTrendPoint[];
  /** Барои ҷадвал — ҲАМЕША дар DOM (§124). */
  table: ExecutiveTrendTableRow[];
  generated_at: ISODateTime;
  filters: ExecutiveTrendFilters;
}

/**
 * Параметрҳои `GET /executive/trends/`.
 *
 * `metric` ҲАТМИСТ (ченаки ношинос → 400); `window` ихтиёрӣ (ношинос → 422).
 */
export interface ExecutiveTrendParams {
  metric: string;
  window?: ExecutiveTrendWindow;
}

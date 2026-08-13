// Ҷамъбасти биллинги платформа — `GET /api/v1/platform/billing/summary/`
// (`PlatformBillingSummarySerializer`, §21).
//
// Таърифи ДАҚИҚИ ҳар рақам дар docstring-и
// `services_platform_billing.billing_summary` аст ва тестҳои Python маҳз
// ҳамон таърифҳоро бо рақами дақиқ месанҷанд. Ин ҷо танҳо ШАКЛ тавсиф
// мешавад — ҳеҷ формула дар мизоҷ такрор намешавад.

import type { DecimalString, ISODateTime } from "../index";

/** `{count, amount}` — шакли ЯГОНАИ ҳар «сатили пулӣ»-и ҷамъбаст. */
export interface PlatformMoneyBucket {
  count: number;
  amount: DecimalString;
}

/**
 * Як сатри тақсими планҳо.
 *
 * `plan_code`/`plan_name` метавонанд `""` бошанд (обунаи бе план) — ҳамон
 * қоидаи `PlatformSubscriptionRow`.
 */
export interface PlatformPlanDistributionRow {
  plan_code: string;
  plan_name: string;
  count: number;
  mrr: DecimalString;
}

/**
 * Ҷамъбасти §21.
 *
 * *** ЧАРО `active_subscriptions` АЗ ҶАМЪИ MRR ФАРҚ МЕКУНАД ***
 * MRR `grace_period`-ро ҲАМ мегирад (шартнома ҳанӯз амал мекунад), вале
 * `active_subscriptions` танҳо `status == active`-ро мешуморад. «Чанд
 * муштарии солим дорем» ва «чанд пул интизорем» ду саволи гуногунанд ва як
 * рақам ҳардуро ҷавоб дода наметавонад.
 *
 * `trials_ending_window_days` худи сервер тирезаро эълон мекунад (7 рӯз) —
 * UI онро сахткод НАМЕКУНАД, вагарна тағйири backend матни саҳифаро дурӯғ
 * мекард.
 */
export interface PlatformBillingSummary {
  mrr: DecimalString;
  /** `mrr × 12` — ҳамеша аз MRR, на аз ҷамъи нархи солона. */
  arr: DecimalString;
  currency: string;
  active_subscriptions: number;
  trials_ending: number;
  trials_ending_window_days: number;
  overdue_invoices: PlatformMoneyBucket;
  paid_this_month: PlatformMoneyBucket;
  churn_count: number;
  plan_distribution: PlatformPlanDistributionRow[];
  period_start: ISODateTime;
  period_end: ISODateTime;
  generated_at: ISODateTime;
}

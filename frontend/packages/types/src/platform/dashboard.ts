// Метрикаҳои саҳифаи асосии консоли платформа —
// `GET /api/v1/platform/dashboard/` (`PlatformDashboardSerializer`).

import type { DecimalString, ISODateTime } from "../index";
import type { PlatformCurrency } from "./common";

/** `CompanyCountersSerializer` — шумориши ширкатҳо аз рӯи ҳолат. */
export interface PlatformCompanyCounters {
  total: number;
  active: number;
  suspended: number;
  pending: number;
  archived: number;
}

/** `SubscriptionCountersSerializer` — шумориши обунаҳо аз рӯи ҳолат. */
export interface PlatformSubscriptionCounters {
  total: number;
  active: number;
  trial: number;
  past_due: number;
  grace_period: number;
  cancelled: number;
  expired: number;
}

/**
 * Снапшоти §16.
 *
 * *** `mrr`/`arr` САТРАНД ВА САТР МЕМОНАНД ***
 * `services_dashboard` онҳоро ҳамчун `Decimal(16, 2)` ҳисоб мекунад ва
 * `DecimalField` онҳоро ҳамчун сатр мефиристад. Ҳар `parseFloat`/`Number()`
 * дар роҳи то экран рақами дигарро месозад: плани солонаи 14 400 ба 12
 * тақсим мешавад ва думи бинарии он дар ҷамъбасти саҳифа намоён мегардад.
 * Саҳифаи `dashboard` ин сатрҳоро АЙНАН нишон медиҳад (форматкунӣ бо
 * `formatMoney`-и BigInt) ва тести компонентӣ маҳз инро месанҷад.
 *
 * `storage_bytes` бошад `number` аст — он `IntegerField` мебошад ва ҳеҷ
 * дақиқии касрӣ надорад; `Number.MAX_SAFE_INTEGER` (9 ПБ) барои ҳаҷми
 * захираи платформа ҳудуди воқеӣ нест.
 */
export interface PlatformDashboard {
  companies: PlatformCompanyCounters;
  subscriptions: PlatformSubscriptionCounters;
  /** Даромади моҳонаи такроршаванда — сатри Decimal-и СЕРВЕР. */
  mrr: DecimalString;
  /** ARR = MRR × 12, низ дар СЕРВЕР ҳисоб шуда. */
  arr: DecimalString;
  currency: PlatformCurrency;
  new_companies_30d: number;
  active_users: number;
  storage_bytes: number;
  generated_at: ISODateTime;
}

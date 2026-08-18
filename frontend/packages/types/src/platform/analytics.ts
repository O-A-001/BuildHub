// Аналитикаи ПЛАТФОРМА — `GET /api/v1/platform/analytics/` (Phase 11.32).
//
// *** ЧАРО ИН ДОМЕН ТО ҲОЛО ТИП НАДОШТ ***
// Сарҳад дар backend пурра навишта, тестшуда ва дар `openapi.yaml` буд, вале
// дар мизоҷ ҳеҷ файле онро намедонист — саҳифаи «Аналитика» умуман вуҷуд
// надошт. Ин қарзи ОШКОР дар ҳисоботи мавҷи биллинг сабт шуда буд ва Phase
// 17 онро мебандад.
//
// *** ДАРВОЗА: `platform.usage_view`, НА `billing_manage` ***
// Саҳифа саволи МАҲСУЛОТ мепурсад («тамоюли рушд чӣ гуна аст?»), на саволи
// муҳосибӣ. Маълумоти нозуки молиявӣ (рӯйхати ҳисобномаҳо, пардохтҳо, қарзи
// ҳар ширкат) дар ин ҷавоб НЕСТ — танҳо ҷамъбасти умумӣ (MRR/ARR ва тақсими
// планҳо). Аз ин рӯ ҳар СЕ нақш онро мебинанд.

import type { DecimalString, ISODateTime } from "../index";

/**
 * Як нуқтаи қатори моҳона.
 *
 * `month` шакли `YYYY-MM` дорад ва САТР аст, на сана: ин калиди ГУРӮҲбандӣ
 * мебошад ва рӯзи дохили моҳ маъно надорад. Моҳи БЕ ягон сатр ҳамоно дар
 * қатор мемонад бо `count: 0` — қатори «сӯрохдор» хатти тамоюлро мешикаст.
 */
export interface PlatformMonthPoint {
  month: string;
  count: number;
}

/**
 * Conversion-и КОГОРТАИ trial.
 *
 * ФОРМУЛА (`services_analytics.trial_conversion`): махраҷ — обунаҳое, ки дар
 * тиреза бо trial ОҒОЗ шудаанд; сурат — маҳз аз ҲАМОН обунаҳо онҳое, ки
 * баъдтар ҳодисаи `activated`/`plan_changed` гирифтаанд.
 *
 * *** `rate` `null` МЕШАВАД ВА ИН БО `0` ЯК ХЕЛ НЕСТ ***
 * Когортаи ХОЛӢ `null` медиҳад («ҳанӯз ҳеҷ trial набуд»), дар ҳоле ки `0`
 * маънои «ҳеҷ trial табдил наёфт»-ро дорад. Як нишондиҳанда барои ҳарду
 * ҳолат ба хулосаи нодурусти фурӯш мебурд.
 */
export interface PlatformTrialConversion {
  cohort: number;
  converted: number;
  /** Фоиз бо як рақами баъди вергул; `null` — когорта ХОЛӢ буд. */
  rate: number | null;
  window_months: number;
  window_start: ISODateTime;
}

/**
 * Тақсими истифода аз рӯи метрикаи `limit_registry`.
 *
 * Манбаъ `CompanyUsage` аст — он КЭШ мебошад, на манбаи ҳақиқат. Барои
 * ҳисоботи ТАМОЮЛӢ ин дақиқӣ кофист; санҷиши ҲАД ҳамон тавр аз resolver
 * мегузарад ва ба ин рақам такя намекунад. Ҳар метрикаи реестр ҳамеша дар
 * ҷавоб ҳаст (`0`-ҳо низ), то мизоҷ набудани калидро худаш тафсир накунад.
 */
export interface PlatformUsageDistributionRow {
  metric: string;
  companies: number;
  total: number;
  /** `total / companies`, ё `0` вақте ҳеҷ ширкат ин метрикаро надорад. */
  average: number;
}

/** Як сатри тақсими планҳо — ҳамон шакли `billing/summary/`. */
export interface PlatformAnalyticsPlanRow {
  plan_code: string;
  plan_name: string;
  count: number;
  mrr: DecimalString;
}

/**
 * `GET /platform/analytics/?months=` — ҳамаи метрикаҳои саҳифа дар ЯК ҷавоб.
 *
 * `months` 1..36 (`MIN_MONTHS`/`MAX_MONTHS`), пешфарз 12. Қимати берун аз ин
 * ҳудуд 400 (`out_of_range`) мегирад.
 *
 * `mrr`/`arr` САТРИ `Decimal(16, 2)` мебошанд ва ҳеҷ гоҳ ба `number` табдил
 * намешаванд — ҳамон қоидаи тамоми домени `platform`. Диаграммаҳои саҳифа
 * танҳо аз қаторҳои АДАДӢ (`count`) сохта мешаванд.
 */
export interface PlatformAnalytics {
  window_months: number;
  companies_by_month: PlatformMonthPoint[];
  subscriptions_by_month: PlatformMonthPoint[];
  trial_conversion: PlatformTrialConversion;
  active_subscriptions: number;
  mrr: DecimalString;
  arr: DecimalString;
  currency: string;
  /** Обунаҳои ЯГОНАИ дорои ҳодисаи `cancelled`/`expired` дар ҳар моҳ. */
  churn_by_month: PlatformMonthPoint[];
  plan_distribution: PlatformAnalyticsPlanRow[];
  /** ШУМОРА, на маблағ: `past_due` ё `open`-и мӯҳлатгузашта. */
  overdue_invoices: number;
  usage_distribution: PlatformUsageDistributionRow[];
  generated_at: ISODateTime;
}

/**
 * Ҳудуди `?months=` — ҳамон `MIN_MONTHS`/`MAX_MONTHS`-и `views_analytics.py`.
 *
 * UI танҳо қиматҳои дохили ин ҳудудро пешниҳод мекунад: дархости берун аз
 * ҳудуд 400 мегирифт ва як «тир»-и throttle-и `platform_read` бефоида сарф
 * мешуд.
 */
export const PLATFORM_ANALYTICS_MIN_MONTHS = 1;
export const PLATFORM_ANALYTICS_MAX_MONTHS = 36;
export const PLATFORM_ANALYTICS_DEFAULT_MONTHS = 12;

export interface PlatformAnalyticsFilters {
  months?: number;
}

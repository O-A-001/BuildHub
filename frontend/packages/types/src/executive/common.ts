// Типҳои БАЗАВИИ Маркази назорати роҳбарият (Phase 10).
//
// *** САРЧАШМАИ ҲАҚИҚАТ ***
// Ҳар луғат ва ҳар майдони ин папка аз коди backend гирифта шудааст:
// `backend/apps/executive/kpi_registry.py` (домен, воҳид, ҷиҳат),
// `services_engine.py` (давра, сатри лоиҳа, маскаи иҷозат),
// `services_health.py` (ҳолати саломатӣ ва ченакҳо),
// `services_kpi.py` (ҳолати ҳадаф),
// `services_dashboard.py` (кортҳо, масъалаҳо, бахшҳо).
// Тести қарордоди `api-client/src/executive/__tests__/contract.test.ts`
// ҳарду тарафро дуҷониба муқоиса мекунад.
//
// *** ҚОИДАИ ҲАЛКУНАНДАИ ИН ДОМЕН: МАЙДОНИ МАНЪШУДА НЕСТ, НА `null` ***
// `services_engine._mask_row` майдонҳои домени манъшударо аз ҷавоб БЕРУН
// мекунад — на бо `null`, балки умуман набуда. Аз ин рӯ ҳар майдони ба
// иҷозат вобаста ин ҷо ИХТИЁРӢ (`?`) эълон мешавад ва UI бояд
// `"budget" in row`-ро санҷад, НА `row.budget != null`: `null` маънои «сифр»
// дорад ва набудани майдон маънои «шумо инро дида наметавонед».

import type { DecimalString, ISODate, ISODateTime, UUID } from "../index";

// =============================================================================
// 1. Давра (§44) — `services_engine.PERIOD_CODES`
// =============================================================================

/**
 * Кодҳои давраи ҳисобот. Тартиб АЙНАН ҳамон тартиби Python аст — тести
 * қарордод онро месанҷад.
 *
 * `custom` ҲАТМАН ҳарду санаро мехоҳад (`date_from` ва `date_to`), вагарна
 * backend `EXECUTIVE_DATE_RANGE_INVALID` (422) медиҳад.
 */
export const EXECUTIVE_PERIODS = ["today", "7d", "30d", "quarter", "year", "custom"] as const;

export type ExecutivePeriod = (typeof EXECUTIVE_PERIODS)[number];

/** Пешфарзи backend (`services_engine.DEFAULT_PERIOD`). */
export const EXECUTIVE_DEFAULT_PERIOD: ExecutivePeriod = "30d";

/**
 * Давраи АМАЛКУНАНДА, ки сервер дар ҳар ҷавоб такрор мекунад
 * (`services_engine.period_echo`). Мизоҷ ҳеҷ гоҳ санаҳоро худаш ҳисоб
 * намекунад — «30 рӯзи охир» дар сервер ҳал мешавад.
 */
export interface ExecutivePeriodEcho {
  code: ExecutivePeriod;
  date_from: ISODate;
  date_to: ISODate;
}

/**
 * Филтрҳои УМУМИИ ҳамаи endpoint-ҳои Марказ
 * (`views_dashboard.ExecutiveQueryParamsSerializer`). Ҳамаашон ихтиёрӣ.
 */
export interface ExecutiveQueryParams {
  period?: ExecutivePeriod;
  date_from?: ISODate;
  date_to?: ISODate;
  project?: UUID;
  portfolio?: UUID;
}

/**
 * Лифофаи умумии ҳар ҷавоби ҳисоботии Марказ: «кай сохта шуд» ва «кадом
 * давра». Ҳар ҷавоб ҳатман инро дорад, бинобар ин типҳои мушаххас онро
 * мерос мегиранд.
 */
export interface ExecutiveEnvelope {
  generated_at: ISODateTime;
  period: ExecutivePeriodEcho;
}

// =============================================================================
// 2. Реестри KPI — `kpi_registry.py`
// =============================================================================

/** 13 домени KPI (§12). Тартиб ҳамон тартиби `KPI_DOMAINS`-и Python. */
export const KPI_DOMAINS = [
  "sales",
  "inventory",
  "construction",
  "schedule",
  "finance",
  "cash",
  "procurement",
  "warehouse",
  "workforce",
  "quality",
  "customers",
  "handover",
  "risk",
] as const;

export type KPIDomain = (typeof KPI_DOMAINS)[number];

/** Ҷиҳати «хубӣ» — `KPI_DIRECTIONS`. `informational` ҳадаф қабул намекунад. */
export const KPI_DIRECTIONS = [
  "higher_is_better",
  "lower_is_better",
  "target_range",
  "informational",
] as const;

export type KPIDirection = (typeof KPI_DIRECTIONS)[number];

/**
 * Воҳиди ченак — `KPI_UNITS`. UI аз рӯи ин форматкуниро интихоб мекунад:
 * `currency` -> `formatMoney`, `percent` -> `percentText` ва ғ.
 * `currency` АСЪОРи мушаххасро намегӯяд — он дар сатри лоиҳа меояд.
 */
export const KPI_UNITS = [
  "count",
  "currency",
  "percent",
  "days",
  "hours",
  "ratio",
  "score",
] as const;

export type KPIUnit = (typeof KPI_UNITS)[number];

/**
 * Ҳолати KPI нисбат ба ҳадаф — `services_kpi.STATUS_VALUES`.
 *
 * Ҳисоб дар СЕРВЕР меравад ва такрори он дар мизоҷ манъ аст: ду ҳисобкунак
 * рӯзе як рақамро дар мобил зард ва дар веб сабз мекарданд.
 */
export const KPI_STATUSES = ["good", "warning", "critical", "no_target"] as const;

export type KPIStatus = (typeof KPI_STATUSES)[number];

// =============================================================================
// 3. Саломатӣ — `services_health.py`
// =============================================================================

/** Ҳолати умумии лоиҳа — `HEALTH_STATUSES`. */
export const HEALTH_STATUSES = ["healthy", "watch", "at_risk", "critical"] as const;

export type HealthStatus = (typeof HEALTH_STATUSES)[number];

/** Ҳолати ЯК ченак — `STATUS_GOOD/WARNING/CRITICAL/UNKNOWN`. */
export const DIMENSION_STATUSES = ["good", "warning", "critical", "unknown"] as const;

export type DimensionStatus = (typeof DIMENSION_STATUSES)[number];

/**
 * Шаш ченаки мустақил — `DIMENSION_CODES`.
 *
 * Танҳо `schedule`/`cost`/`quality` ҳукм мебароранд (`CRITICAL_DIMENSIONS`):
 * `critical`-и онҳо фавран тамоми лоиҳаро `critical` мекунад.
 */
export const DIMENSION_CODES = [
  "schedule",
  "cost",
  "quality",
  "procurement",
  "workforce",
  "customer",
] as const;

export type DimensionCode = (typeof DIMENSION_CODES)[number];

/** Ченакҳое, ки ҳукм мебароранд — `services_health.CRITICAL_DIMENSIONS`. */
export const BLOCKING_DIMENSION_CODES = ["schedule", "cost", "quality"] as const;

// =============================================================================
// 4. Кодҳои хатои домен — блоки «Phase 10» дар `apps/common/api/errors.py`
// =============================================================================

/**
 * 17 коди хатои Phase 10 бо ҳамон ТАРТИБи `ErrorCode`.
 *
 * Тести қарордод ин рӯйхатро бо блоки Python дуҷониба муқоиса мекунад:
 * коди фаромӯшшуда маънои паёми «хатогии номаълум» дар назди роҳбарро дошт.
 */
export const EXECUTIVE_DOMAIN_ERROR_CODES = [
  "executive_access_denied",
  "executive_project_not_found",
  "executive_portfolio_not_found",
  "kpi_not_found",
  "kpi_target_invalid",
  "portfolio_membership_invalid",
  "risk_not_found",
  "risk_transition_invalid",
  "risk_assessment_invalid",
  "alert_not_found",
  "alert_transition_invalid",
  "alert_already_resolved",
  "executive_date_range_invalid",
  "executive_wrong_tenant",
  "executive_stale_version",
  "executive_snapshot_not_found",
  "executive_saved_view_not_found",
] as const;

export type ExecutiveDomainErrorCode = (typeof EXECUTIVE_DOMAIN_ERROR_CODES)[number];

/** Коди хатои Марказ ё ҳар коди дигари платформа. */
export type ExecutiveErrorCodeLike = ExecutiveDomainErrorCode | (string & {});

// =============================================================================
// 5. Иҷозатҳо — `services_engine.EXECUTIVE_PERMISSION_CODES`
// =============================================================================

/**
 * Кодҳое, ки ба МАЗМУНи ҷавоб таъсир мекунанд (маҳз онҳо ба калиди кэши
 * backend мераванд). `manage_*` ва `export` ин ҷо ҚАСДАН нестанд.
 */
export const EXECUTIVE_VIEW_PERMISSION_CODES = [
  "executive.view",
  "executive.view_company",
  "executive.view_customers",
  "executive.view_financial",
  "executive.view_operations",
  "executive.view_portfolio",
  "executive.view_sales",
  "executive.view_sensitive",
  "executive.view_workforce",
] as const;

export type ExecutiveViewPermissionCode = (typeof EXECUTIVE_VIEW_PERMISSION_CODES)[number];

/** Ҳудуди муқоиса (§22) — `services_dashboard.COMPARE_MIN/COMPARE_MAX`. */
export const EXECUTIVE_COMPARE_MIN = 2;
export const EXECUTIVE_COMPARE_MAX = 10;

/** Ҳадди рӯйхати масъалаҳо — `services_dashboard.MAX_ACTION_ITEMS`. */
export const EXECUTIVE_MAX_ACTION_ITEMS = 50;

/** Ҷамъбасти маблағии дилхоҳ — ҳамеша сатр, ҳеҷ гоҳ `number`. */
export type ExecutiveMoney = DecimalString;

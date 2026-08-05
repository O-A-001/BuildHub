// Типҳои analytics-и модули анбор (Phase 6.9).
//
// САРЧАШМА: `backend/apps/warehouse/views_analytics.py` (serializer-ҳои
// ҳуҷҷатии OpenAPI) + `services_analytics.py` (шакли ВОҚЕИИ ҷавоб).
// Роҳҳо: `ANALYTICS_URLPATTERNS` — `analytics/stock/`,
// `analytics/consumption/`, `analytics/movements/`.
//
// *** ЧАРО МИҚДОРҲО САТРАНД ***
// Қабати service ҳеҷ ҷо `float` надорад: миқдор сатри Decimal-и 3-рақама аст
// (`_qty` → квант 0.001). Шумораҳои оддӣ `IntegerField` мемонанд.

import type { DecimalString, ISODate, ISODateTime, UUID } from "./common";
import type { StockMovementType } from "./stock";

// =============================================================================
// Филтрҳо
// =============================================================================
/**
 * `views_analytics.WarehouseAnalyticsQuerySerializer` — query-string.
 *
 * `type` аст, на `interface` — ҳамон дарси `WarehouseListParams`:
 * `ApiClient.buildQuery` танҳо alias-и типи объектро мепазирад.
 */
export type WarehouseAnalyticsQuery = {
  date_from?: ISODate;
  date_to?: ISODate;
  warehouse?: UUID;
  project?: UUID;
  material?: UUID;
};

/** `views_analytics.WarehouseAnalyticsFiltersSerializer` — ЭХОи филтрҳои ТАТБИҚШУДА. */
export interface WarehouseAnalyticsAppliedFilters {
  warehouse: string | null;
  project: string | null;
  material: string | null;
}

/** Печонаи ҳар се ҷавоб (`services_analytics._envelope`). */
export interface WarehouseAnalyticsEnvelope {
  date_from: ISODate | null;
  date_to: ISODate | null;
  generated_at: ISODateTime;
  filters: WarehouseAnalyticsAppliedFilters;
}

// =============================================================================
// STOCK — `GET /warehouse/analytics/stock/`
// =============================================================================
/**
 * `views_analytics.WarehouseStockAnalyticsSerializer`.
 *
 * ЯГОНА endpoint-и КЭШШАВАНДА. «Кам»/«тамом» дар сатҳи МАВОД ҳисоб мешавад,
 * на slot (ниг. docstring-и service): аввал GROUP BY material, баъд муқоиса
 * бо `reorder_level`.
 */
export interface WarehouseStockAnalytics extends WarehouseAnalyticsEnvelope {
  cached: boolean;
  low_stock_materials: number;
  out_of_stock_materials: number;
  on_hand_total: DecimalString;
  reserved_total: DecimalString;
  in_transit_total: DecimalString;
  /** Партияҳои OK бо мӯҳлати то 30 рӯз, ки ҲАНӮЗ захира доранд. */
  expiring_batches: number;
  quarantine_batches: number;
  pending_stock_counts: number;
}

// =============================================================================
// CONSUMPTION — `GET /warehouse/analytics/consumption/`
// =============================================================================
/** Сатри `by_project` — истеъмоли як лоиҳа. */
export interface WarehouseConsumptionProjectRow {
  project_id: string;
  quantity: DecimalString;
}

/** Сатри `by_material` — истеъмоли як мавод (бо SKU барои намоиш). */
export interface WarehouseConsumptionMaterialRow {
  material_id: string;
  sku: string;
  quantity: DecimalString;
}

/** Сатри `by_month` (`TruncMonth`); `month` рӯзи аввали моҳ аст. */
export interface WarehouseConsumptionMonthRow {
  month: ISODate | null;
  quantity: DecimalString;
}

/**
 * `views_analytics.WarehouseConsumptionAnalyticsSerializer`.
 *
 * Танҳо ҳисоботҳои submitted/approved ҳисоб мешаванд — draft ҳанӯз факт нест.
 */
export interface WarehouseConsumptionAnalytics extends WarehouseAnalyticsEnvelope {
  by_project: WarehouseConsumptionProjectRow[];
  by_material: WarehouseConsumptionMaterialRow[];
  by_month: WarehouseConsumptionMonthRow[];
}

// =============================================================================
// MOVEMENTS — `GET /warehouse/analytics/movements/`
// =============================================================================
/** Сатри `by_day` — шумори ҳаракатҳои постшудаи як рӯз. */
export interface WarehouseMovementDayRow {
  day: ISODate;
  movements: number;
}

/**
 * `views_analytics.WarehouseMovementAnalyticsSerializer`.
 *
 * Танҳо ҳаракатҳои ПОСТШУДА; тирезаи пешфарз 30 рӯзи охир аст ва марзҳои
 * воқеӣ дар `window_from`/`window_to` эхо мешаванд. `by_type` ҲАМАИ
 * навъҳоро дорад (сифрҳо ҳам) — service онро аз `MovementType.values` месозад.
 */
export interface WarehouseMovementAnalytics extends WarehouseAnalyticsEnvelope {
  window_from: ISODate;
  window_to: ISODate;
  total: number;
  by_type: Record<StockMovementType, number>;
  by_day: WarehouseMovementDayRow[];
}

// Типҳои analytics-и модули таҷҳизот (Phase 6.9).
//
// САРЧАШМА: `backend/apps/equipment/views_analytics.py`
// (`EquipmentAnalyticsSerializer`) + `services_analytics.py` (`overview`).
// Роҳ ЯКТО аст: `GET /equipment/analytics/` — парки таҷҳизот аз ҳашт домени
// сохтмон хурдтар аст ва тақсим ба чанд endpoint фоида намедод.
//
// Давра НЕСТ: overview ҳолати ҲОЗИРАи паркро нишон медиҳад, бинобар ин
// query танҳо ду филтри контекст дорад (лоиҳа, категория).

import type { DecimalString, ISODateTime, UUID } from "./common";
import type { EquipmentStatus } from "./equipment";

/**
 * `views_analytics.EquipmentAnalyticsQuerySerializer` — query-string.
 *
 * `type` аст, на `interface` — ҳамон дарси `EquipmentListParams`:
 * `ApiClient.buildQuery` танҳо alias-и типи объектро мепазирад.
 */
export type EquipmentAnalyticsQuery = {
  project?: UUID;
  category?: UUID;
};

/** `views_analytics.EquipmentAnalyticsFiltersSerializer` — ЭХОи филтрҳои ТАТБИҚШУДА. */
export interface EquipmentAnalyticsAppliedFilters {
  project: string | null;
  category: string | null;
}

/**
 * `views_analytics.EquipmentAnalyticsSerializer` — ҷавоби ЯГОНА (кэшдор).
 *
 * * `utilization_rate` — сатри 0…1 (квант 0.0001): ҳиссаи `assigned + in_use`
 *   аз парки корӣ (`retired` ба махраҷ намедарояд);
 * * `downtime_resolved_hours` — ҷамъи соатҳо (квант 0.01), `null` агар ягон
 *   корношоямии ҳалшуда набошад;
 * * `overdue_maintenance` = нақшаҳои гузашта + сабтҳои дермонда — ҷамъ дар
 *   СЕРВЕР ҳисоб мешавад, на дар клиент.
 */
export interface EquipmentAnalytics {
  generated_at: ISODateTime;
  filters: EquipmentAnalyticsAppliedFilters;
  cached: boolean;
  fleet_total: number;
  by_status: Record<EquipmentStatus, number>;
  utilization_rate: DecimalString;
  available: number;
  assignments_active: number;
  assignments_overdue: number;
  assignments_returned: number;
  downtime_open: number;
  downtime_open_high: number;
  downtime_resolved: number;
  downtime_resolved_hours: DecimalString | null;
  maintenance_plans_active: number;
  maintenance_plans_overdue: number;
  maintenance_records_open: number;
  maintenance_records_overdue: number;
  overdue_maintenance: number;
}

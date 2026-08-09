"use client";

// Ҷамъбасти таҳлилии парк (Phase 6.9).
//
// Ҳоло МАНБАИ ЯГОНА `GET /equipment/analytics/` аст
// (`client.equipment.analytics.overview()`): ҳамаи рақамҳо дар СЕРВЕР бо як
// ҷавоби кэшдор ҳисоб мешаванд — workaround-и пешинаи count-ҳои саҳифабандӣ
// (даҳҳо дархости `page_size=1`) дигар лозим нест.
//
// Интерфейси `EquipmentOverview` ҚАСДАН ҳамон монд (ваъдаи шарҳи пешина):
// ҳам `/equipment` ва ҳам `/equipment/analytics` бе тағйир кор мекунанд.

import { useAuth } from "@buildhub/auth";
import type { ApiClient } from "@buildhub/api-client";
import type { EquipmentStatus } from "@buildhub/types";
import { useEquipmentQuery, type EquipmentQueryState } from "./shared";

export interface EquipmentOverview {
  fleetTotal: number;
  byStatus: Record<EquipmentStatus, number>;
  /** Фоизи `assigned + in_use` аз парк; `null` агар парк холӣ бошад. */
  utilizationRate: string | null;
  assignmentsActive: number;
  assignmentsOverdue: number;
  downtimeOpen: number;
  downtimeOpenHigh: number;
  downtimeResolved: number;
  maintenanceOpen: number;
  /** Нақшаҳои фаъоли аз мӯҳлат гузашта (`next_due_at < ҳозир`). */
  plansOverdue: number;
}

/**
 * Ҳиссаи серверии 0…1 (сатри Decimal, квант 0.0001) -> фоиз барои НАМОИШ.
 *
 * Ин ҳисоби домен нест — танҳо форматкунии таносубе, ки сервер аллакай
 * ҳисоб кардааст (`services_analytics._rate`).
 */
function ratePercentText(rate: string): string {
  return (Number.parseFloat(rate) * 100).toFixed(1);
}

/** Ҷамъбасти паркро аз ҷавоби endpoint-и analytics месозад (бе ҷамъи клиентӣ). */
export async function fetchEquipmentOverview(client: ApiClient): Promise<EquipmentOverview> {
  const data = await client.equipment.analytics.overview();
  return {
    fleetTotal: data.fleet_total,
    byStatus: data.by_status,
    // Парки холӣ «0%» не, балки «маънӣ надорад» аст — ҳамон қарордоди пешина.
    utilizationRate: data.fleet_total === 0 ? null : ratePercentText(data.utilization_rate),
    assignmentsActive: data.assignments_active,
    assignmentsOverdue: data.assignments_overdue,
    downtimeOpen: data.downtime_open,
    downtimeOpenHigh: data.downtime_open_high,
    downtimeResolved: data.downtime_resolved,
    maintenanceOpen: data.maintenance_records_open,
    plansOverdue: data.maintenance_plans_overdue,
  };
}

/** Hook-и ҷамъбаст барои саҳифаҳои `/equipment` ва `/equipment/analytics`. */
export function useEquipmentOverview(): EquipmentQueryState<EquipmentOverview> {
  const { client } = useAuth();
  return useEquipmentQuery<EquipmentOverview>(() => fetchEquipmentOverview(client), {
    deps: [],
  });
}

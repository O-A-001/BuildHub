// Доимиҳои workspace-и таҷҳизот (Phase 6.8) — роҳҳо, иҷозатҳо, namespace-ҳои
// i18n, пешфарзи филтрҳо. Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент
// намесозад — ҳам саҳифа ва ҳам тест онро бе дарахти React ворид мекунанд.
//
// МАНБАЪҲО:
//   backend/apps/equipment/views.py           (filterset_fields, ordering)
//   backend/apps/equipment/views_analytics.py (иҷозати analytics)
//   backend/apps/permissions                  (кодҳои warehouse.*)

import type { WarehousePermission } from "@buildhub/types";

// =============================================================================
// 1. Иҷозатҳо
// =============================================================================

/**
 * Модули таҷҳизот кодҳои `warehouse.*`-ро истифода мебарад (қарори W3):
 * коди `equipment.*` дар реестри permissions вуҷуд НАДОРАД.
 *
 *   * view   — ҳамаи рӯйхатҳо/тафсилот/analytics;
 *   * manage — CRUD, start-maintenance, амалҳои сабти хизматрасонӣ,
 *              корношоямӣ (create/resolve), ҳуҷҷатҳо, нақшаҳо;
 *   * issue  — assign/return ва сабти истифода (usage-log create).
 */
export const EQUIPMENT_PERMISSIONS = {
  view: "warehouse.view",
  manage: "warehouse.manage",
  issue: "warehouse.issue",
} as const satisfies Record<string, WarehousePermission>;

// =============================================================================
// 2. Роҳҳо
// =============================================================================

/** Роҳҳои бахш — ҳар истиноди UI аз ҳамин ҷо меояд (§21). */
export const equipmentRoutes = {
  list: "/equipment",
  new: "/equipment/new",
  item: (id: string): string => `/equipment/${id}`,
  assignments: "/equipment/assignments",
  maintenance: "/equipment/maintenance",
  maintenanceRecord: (id: string): string => `/equipment/maintenance/${id}`,
  downtime: "/equipment/downtime",
  analytics: "/equipment/analytics",
} as const;

// =============================================================================
// 3. Namespace-ҳои i18n
// =============================================================================

/** Namespace-ҳо барои `EquipmentStatusBadge` — як код дар ду гурӯҳ ≠ як матн. */
export const EQUIPMENT_NAMESPACES = {
  status: "equipment.status",
  ownership: "equipment.ownership",
  meterType: "equipment.meterType",
  assignmentStatus: "equipment.assignmentStatus",
  maintenanceKind: "equipment.maintenanceKind",
  maintenanceStatus: "equipment.maintenanceStatus",
  downtimeSeverity: "equipment.downtimeSeverity",
  downtimeStatus: "equipment.downtimeStatus",
  documentKind: "equipment.documentKind",
} as const;

// =============================================================================
// 4. Пешфарзи филтрҳо
// =============================================================================
//
// ҚОИДА: ҳар филтр пешфарзи ХОЛӢ (`""`) дорад, то `useQueryState` онро аз URL
// ҳазф кунад. Номҳо АЙНАН аз `filterset_fields`-и ViewSet-ҳо — номи худсохт
// аз ҷониби DRF хомӯшона партофта мешавад.

/** `/equipment` — `EquipmentViewSet.filterset_fields` + `ordering_fields`. */
export const ITEM_FILTER_DEFAULTS = {
  search: "",
  status: "",
  category: "",
  ownership: "",
  ordering: "code",
};

export type ItemFilterValues = typeof ITEM_FILTER_DEFAULTS;

export const ITEM_ORDERING_OPTIONS = [
  "code",
  "-code",
  "name",
  "-name",
  "status",
  "-created_at",
] as const;

/** `/equipment/assignments` — `EquipmentAssignmentViewSet`. */
export const ASSIGNMENT_FILTER_DEFAULTS = {
  equipment: "",
  project: "",
  status: "",
  ordering: "-started_at",
};

export type AssignmentFilterValues = typeof ASSIGNMENT_FILTER_DEFAULTS;

export const ASSIGNMENT_ORDERING_OPTIONS = [
  "-started_at",
  "started_at",
  "-returned_at",
  "-created_at",
] as const;

/** `/equipment/maintenance` — `EquipmentMaintenanceRecordViewSet`. */
export const MAINTENANCE_FILTER_DEFAULTS = {
  equipment: "",
  status: "",
  kind: "",
  ordering: "-created_at",
};

export type MaintenanceFilterValues = typeof MAINTENANCE_FILTER_DEFAULTS;

export const MAINTENANCE_ORDERING_OPTIONS = [
  "-created_at",
  "-scheduled_at",
  "scheduled_at",
  "-completed_at",
] as const;

/** `/equipment/downtime` — `EquipmentDowntimeViewSet`. */
export const DOWNTIME_FILTER_DEFAULTS = {
  equipment: "",
  status: "",
  severity: "",
  ordering: "-started_at",
};

export type DowntimeFilterValues = typeof DOWNTIME_FILTER_DEFAULTS;

export const DOWNTIME_ORDERING_OPTIONS = [
  "-started_at",
  "started_at",
  "-ended_at",
  "-created_at",
] as const;

// =============================================================================
// 5. Амалҳои вобаста ба ҳолат
// =============================================================================

/**
 * Аз кадом ҳолатҳо кадом amal-и таҷҳизот дастрас аст.
 *
 * МАНБАЪ: `services_equipment.assign/return_equipment/start_maintenance`.
 * Ин танҳо гейти UI аст — қарори ниҳоӣ дар сервер, ва хатои 422-и он ба
 * корбар graceful нишон дода мешавад.
 */
export const EQUIPMENT_ACTION_STATUSES = {
  /** Таъин танҳо аз ҳолати `available`. */
  assign: ["available"],
  /** Баргардонӣ вақте маъно дорад, ки таъини фаъол ҳаст. */
  return: ["assigned", "in_use"],
  /** Оғози хизматрасонӣ аз ҳар ҳолати кории ғайри-таъмир. */
  startMaintenance: ["available", "assigned", "in_use", "out_of_service"],
} as const;

/** Амалҳои сабти хизматрасонӣ аз рӯи ҳолат (`services_equipment`). */
export const MAINTENANCE_ACTION_STATUSES = {
  schedule: ["planned"],
  start: ["planned", "scheduled"],
  complete: ["in_progress"],
  cancel: ["planned", "scheduled", "in_progress"],
} as const;

// =============================================================================
// 6. toQuery
// =============================================================================

/**
 * Филтрҳои холиро аз дархост МЕПАРТОЯД ва `"true"`/`"false"`-ро ба boolean
 * табдил медиҳад (`?is_active=` дар `BooleanFilter` хатои 400 медиҳад).
 */
export function toQuery(
  params: Record<string, unknown>,
  booleanKeys: readonly string[] = ["is_active"]
): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    if (booleanKeys.includes(key)) {
      if (value === "true" || value === true) result[key] = true;
      else if (value === "false" || value === false) result[key] = false;
      continue;
    }
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      result[key] = value;
    }
  }
  return result;
}

/** Матни санаи ISO (танҳо қисми сана) ё fallback. */
export function dateText(value: string | null | undefined, fallback = "—"): string {
  return value === null || value === undefined || value === "" ? fallback : value.slice(0, 10);
}

/** Матни вақти ISO (сана + соат:дақиқа) ё fallback. */
export function dateTimeText(value: string | null | undefined, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  return value.length >= 16 ? `${value.slice(0, 10)} ${value.slice(11, 16)}` : value;
}

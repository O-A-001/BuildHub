// API-и категорияҳо, таҷҳизот, таъинҳо ва сабти истифода (Phase 6.8).
//
// Гузаришҳои ҳолати таҷҳизот танҳо аз action-ҳо мераванд
// (assign/return/start-maintenance) — PATCH-и одӣ statusро намебинад.

import type { Paginated, UUID } from "@buildhub/types";
import type {
  Equipment,
  EquipmentAssignBody,
  EquipmentAssignment,
  EquipmentAssignmentFilters,
  EquipmentCategory,
  EquipmentCategoryCreateBody,
  EquipmentCategoryUpdateBody,
  EquipmentCreateBody,
  EquipmentFilters,
  EquipmentListParams,
  EquipmentMaintenanceRecord,
  EquipmentReturnBody,
  EquipmentStartMaintenanceBody,
  EquipmentUpdateBody,
  EquipmentUsageLog,
  EquipmentUsageLogCreateBody,
  EquipmentUsageLogFilters,
} from "@buildhub/types/src/equipment";
import { EQUIPMENT_ROOT, type EquipmentHttp } from "./http";

const CATEGORIES = `${EQUIPMENT_ROOT}categories/`;
const EQUIPMENT = `${EQUIPMENT_ROOT}equipment/`;
const ASSIGNMENTS = `${EQUIPMENT_ROOT}assignments/`;
const USAGE_LOGS = `${EQUIPMENT_ROOT}usage-logs/`;

export function createEquipmentCategoriesApi(http: EquipmentHttp) {
  return {
    list(params?: EquipmentListParams): Promise<Paginated<EquipmentCategory>> {
      return http.getList<EquipmentCategory>(CATEGORIES, { ...params });
    },
    get(id: UUID): Promise<EquipmentCategory> {
      return http.get<EquipmentCategory>(`${CATEGORIES}${id}/`);
    },
    create(body: EquipmentCategoryCreateBody): Promise<EquipmentCategory> {
      return http.post<EquipmentCategory>(CATEGORIES, body);
    },
    update(
      id: UUID,
      body: EquipmentCategoryUpdateBody,
      expectedVersion: number
    ): Promise<EquipmentCategory> {
      return http.patch<EquipmentCategory>(
        `${CATEGORIES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },
    /** Категорияи дорои таҷҳизот ҳазф намешавад — 409. */
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${CATEGORIES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createEquipmentItemsApi(http: EquipmentHttp) {
  return {
    list(params?: EquipmentFilters): Promise<Paginated<Equipment>> {
      return http.getList<Equipment>(EQUIPMENT, { ...params });
    },

    get(id: UUID): Promise<Equipment> {
      return http.get<Equipment>(`${EQUIPMENT}${id}/`);
    },

    create(body: EquipmentCreateBody): Promise<Equipment> {
      return http.post<Equipment>(EQUIPMENT, body);
    },

    update(id: UUID, body: EquipmentUpdateBody, expectedVersion: number): Promise<Equipment> {
      return http.patch<Equipment>(`${EQUIPMENT}${id}/`, http.withVersion(body, expectedVersion));
    },

    /** Таҷҳизоти дорои таъини фаъол ҳазф намешавад — 409. */
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${EQUIPMENT}${id}/`, http.withVersion({}, expectedVersion));
    },

    /** Таъин ба лоиҳа — ҷавоб ТАЪИНи нав аст (201), на таҷҳизот. */
    assign(
      id: UUID,
      body: EquipmentAssignBody,
      expectedVersion: number,
      idempotencyKey?: string
    ): Promise<EquipmentAssignment> {
      return http.post<EquipmentAssignment>(
        `${EQUIPMENT}${id}/assign/`,
        http.withVersion(body, expectedVersion),
        idempotencyKey
      );
    },

    /** Баргардонӣ аз лоиҳа — ҷавоб таъини ПӮШИДАШУДА аст. */
    returnEquipment(
      id: UUID,
      body: EquipmentReturnBody,
      expectedVersion: number,
      idempotencyKey?: string
    ): Promise<EquipmentAssignment> {
      return http.post<EquipmentAssignment>(
        `${EQUIPMENT}${id}/return/`,
        http.withVersion(body, expectedVersion),
        idempotencyKey
      );
    },

    /** Оғози хизматрасонӣ — ҷавоб САБТИ хизматрасонӣ аст (201). */
    startMaintenance(
      id: UUID,
      body: EquipmentStartMaintenanceBody,
      expectedVersion: number
    ): Promise<EquipmentMaintenanceRecord> {
      return http.post<EquipmentMaintenanceRecord>(
        `${EQUIPMENT}${id}/start-maintenance/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createEquipmentAssignmentsApi(http: EquipmentHttp) {
  return {
    /** Танҳо хониш: таъин аз `/equipment/{id}/assign/` пайдо мешавад. */
    list(params?: EquipmentAssignmentFilters): Promise<Paginated<EquipmentAssignment>> {
      return http.getList<EquipmentAssignment>(ASSIGNMENTS, { ...params });
    },
    get(id: UUID): Promise<EquipmentAssignment> {
      return http.get<EquipmentAssignment>(`${ASSIGNMENTS}${id}/`);
    },
  };
}

export function createEquipmentUsageLogsApi(http: EquipmentHttp) {
  return {
    list(params?: EquipmentUsageLogFilters): Promise<Paginated<EquipmentUsageLog>> {
      return http.getList<EquipmentUsageLog>(USAGE_LOGS, { ...params });
    },
    get(id: UUID): Promise<EquipmentUsageLog> {
      return http.get<EquipmentUsageLog>(`${USAGE_LOGS}${id}/`);
    },
    /** Изи append-only: сохтан ҳаст, таҳрир/ҳазф нест (қоидаи ledger). */
    create(
      body: EquipmentUsageLogCreateBody,
      idempotencyKey?: string
    ): Promise<EquipmentUsageLog> {
      return http.post<EquipmentUsageLog>(USAGE_LOGS, body, idempotencyKey);
    },
  };
}

export type EquipmentCategoriesApi = ReturnType<typeof createEquipmentCategoriesApi>;
export type EquipmentItemsApi = ReturnType<typeof createEquipmentItemsApi>;
export type EquipmentAssignmentsApi = ReturnType<typeof createEquipmentAssignmentsApi>;
export type EquipmentUsageLogsApi = ReturnType<typeof createEquipmentUsageLogsApi>;

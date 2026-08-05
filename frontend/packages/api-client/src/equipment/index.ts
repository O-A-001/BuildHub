// Композитсияи API-и модули таҷҳизот (Phase 6.8) — ҳамон нақшаи
// `construction/index.ts`.
//
// Калиди `items` (на `equipment`): `api.equipment.equipment.list()` номи
// такрории бемаъно медод; `api.equipment.items.list()` хондашаванда аст.

import {
  createEquipmentAssignmentsApi,
  createEquipmentCategoriesApi,
  createEquipmentItemsApi,
  createEquipmentUsageLogsApi,
} from "./equipment";
import {
  createEquipmentDocumentsApi,
  createEquipmentDowntimesApi,
  createEquipmentMaintenancePlansApi,
  createEquipmentMaintenanceRecordsApi,
} from "./maintenance";
import type { EquipmentHttp } from "./http";

export function createEquipmentApi(http: EquipmentHttp) {
  return {
    categories: createEquipmentCategoriesApi(http),
    items: createEquipmentItemsApi(http),
    assignments: createEquipmentAssignmentsApi(http),
    usageLogs: createEquipmentUsageLogsApi(http),
    maintenancePlans: createEquipmentMaintenancePlansApi(http),
    maintenanceRecords: createEquipmentMaintenanceRecordsApi(http),
    downtimes: createEquipmentDowntimesApi(http),
    documents: createEquipmentDocumentsApi(http),
  };
}

export type EquipmentApi = ReturnType<typeof createEquipmentApi>;

export type { EquipmentHttp } from "./http";
export { EQUIPMENT_ROOT } from "./http";

export * from "./equipment";
export * from "./maintenance";

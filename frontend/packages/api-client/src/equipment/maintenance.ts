// API-и хизматрасонӣ, корношоямӣ ва ҳуҷҷатҳои таҷҳизот (Phase 6.8).

import type { Paginated, UUID } from "@buildhub/types";
import type {
  EquipmentDocument,
  EquipmentDocumentCreateBody,
  EquipmentDocumentFilters,
  EquipmentDocumentUpdateBody,
  EquipmentDowntime,
  EquipmentDowntimeCreateBody,
  EquipmentDowntimeFilters,
  EquipmentDowntimeResolveBody,
  EquipmentMaintenancePlan,
  EquipmentMaintenancePlanCreateBody,
  EquipmentMaintenancePlanFilters,
  EquipmentMaintenancePlanUpdateBody,
  EquipmentMaintenanceRecord,
  EquipmentMaintenanceRecordCreateBody,
  EquipmentMaintenanceRecordFilters,
  MaintenanceCompleteBody,
  MaintenanceScheduleBody,
} from "@buildhub/types/src/equipment";
import { EQUIPMENT_ROOT, type EquipmentHttp } from "./http";

const PLANS = `${EQUIPMENT_ROOT}maintenance-plans/`;
const RECORDS = `${EQUIPMENT_ROOT}maintenance-records/`;
const DOWNTIMES = `${EQUIPMENT_ROOT}downtimes/`;
const DOCUMENTS = `${EQUIPMENT_ROOT}documents/`;

export function createEquipmentMaintenancePlansApi(http: EquipmentHttp) {
  return {
    list(params?: EquipmentMaintenancePlanFilters): Promise<Paginated<EquipmentMaintenancePlan>> {
      return http.getList<EquipmentMaintenancePlan>(PLANS, { ...params });
    },
    get(id: UUID): Promise<EquipmentMaintenancePlan> {
      return http.get<EquipmentMaintenancePlan>(`${PLANS}${id}/`);
    },
    /** Ақаллан яке аз interval_days ё interval_meter ҳатмист. */
    create(body: EquipmentMaintenancePlanCreateBody): Promise<EquipmentMaintenancePlan> {
      return http.post<EquipmentMaintenancePlan>(PLANS, body);
    },
    update(
      id: UUID,
      body: EquipmentMaintenancePlanUpdateBody,
      expectedVersion: number
    ): Promise<EquipmentMaintenancePlan> {
      return http.patch<EquipmentMaintenancePlan>(
        `${PLANS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${PLANS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createEquipmentMaintenanceRecordsApi(http: EquipmentHttp) {
  return {
    list(
      params?: EquipmentMaintenanceRecordFilters
    ): Promise<Paginated<EquipmentMaintenanceRecord>> {
      return http.getList<EquipmentMaintenanceRecord>(RECORDS, { ...params });
    },

    get(id: UUID): Promise<EquipmentMaintenanceRecord> {
      return http.get<EquipmentMaintenanceRecord>(`${RECORDS}${id}/`);
    },

    create(body: EquipmentMaintenanceRecordCreateBody): Promise<EquipmentMaintenanceRecord> {
      return http.post<EquipmentMaintenanceRecord>(RECORDS, body);
    },

    /** planned -> scheduled бо вақти мушаххас. */
    schedule(
      id: UUID,
      body: MaintenanceScheduleBody,
      expectedVersion: number
    ): Promise<EquipmentMaintenanceRecord> {
      return http.post<EquipmentMaintenanceRecord>(
        `${RECORDS}${id}/schedule/`,
        http.withVersion(body, expectedVersion)
      );
    },

    start(id: UUID, expectedVersion: number): Promise<EquipmentMaintenanceRecord> {
      return http.post<EquipmentMaintenanceRecord>(
        `${RECORDS}${id}/start/`,
        http.withVersion({}, expectedVersion)
      );
    },

    /** Анҷом — арзиш/иҷрокунанда ихтиёрӣ (идемпотент дар backend). */
    complete(
      id: UUID,
      body: MaintenanceCompleteBody,
      expectedVersion: number
    ): Promise<EquipmentMaintenanceRecord> {
      return http.post<EquipmentMaintenanceRecord>(
        `${RECORDS}${id}/complete/`,
        http.withVersion(body, expectedVersion)
      );
    },

    cancel(id: UUID, expectedVersion: number): Promise<EquipmentMaintenanceRecord> {
      return http.post<EquipmentMaintenanceRecord>(
        `${RECORDS}${id}/cancel/`,
        http.withVersion({}, expectedVersion)
      );
    },
  };
}

export function createEquipmentDowntimesApi(http: EquipmentHttp) {
  return {
    list(params?: EquipmentDowntimeFilters): Promise<Paginated<EquipmentDowntime>> {
      return http.getList<EquipmentDowntime>(DOWNTIMES, { ...params });
    },
    get(id: UUID): Promise<EquipmentDowntime> {
      return http.get<EquipmentDowntime>(`${DOWNTIMES}${id}/`);
    },
    create(body: EquipmentDowntimeCreateBody): Promise<EquipmentDowntime> {
      return http.post<EquipmentDowntime>(DOWNTIMES, body);
    },
    /** Пӯшидани корношоямӣ — `ended_at` ихтиёрӣ (пешфарз: ҳозир). */
    resolve(
      id: UUID,
      body: EquipmentDowntimeResolveBody,
      expectedVersion: number
    ): Promise<EquipmentDowntime> {
      return http.post<EquipmentDowntime>(
        `${DOWNTIMES}${id}/resolve/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createEquipmentDocumentsApi(http: EquipmentHttp) {
  return {
    list(params?: EquipmentDocumentFilters): Promise<Paginated<EquipmentDocument>> {
      return http.getList<EquipmentDocument>(DOCUMENTS, { ...params });
    },
    get(id: UUID): Promise<EquipmentDocument> {
      return http.get<EquipmentDocument>(`${DOCUMENTS}${id}/`);
    },
    /** `file` бояд FileObject-и тайёр бошад (ready/uploaded). */
    create(body: EquipmentDocumentCreateBody): Promise<EquipmentDocument> {
      return http.post<EquipmentDocument>(DOCUMENTS, body);
    },
    update(
      id: UUID,
      body: EquipmentDocumentUpdateBody,
      expectedVersion: number
    ): Promise<EquipmentDocument> {
      return http.patch<EquipmentDocument>(
        `${DOCUMENTS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${DOCUMENTS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export type EquipmentMaintenancePlansApi = ReturnType<typeof createEquipmentMaintenancePlansApi>;
export type EquipmentMaintenanceRecordsApi = ReturnType<
  typeof createEquipmentMaintenanceRecordsApi
>;
export type EquipmentDowntimesApi = ReturnType<typeof createEquipmentDowntimesApi>;
export type EquipmentDocumentsApi = ReturnType<typeof createEquipmentDocumentsApi>;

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

// =============================================================================
// Аксҳои шикаст
// =============================================================================
//
// *** ЧАРО ТИПҲО ИН ҶО ЭЪЛОН МЕШАВАНД ***
// Ҳамон сабаби `warehouse/receiving.ts`: ҷои устувори онҳо
// `packages/types/src/equipment` аст, вале он пакет ба ин мавҷ тааллуқ надорад.
// Эълон айнан `EquipmentDowntimeAttachmentSerializer`-ро такрор мекунад.

/** Навъи акс — ҳамон `EquipmentDowntimeAttachment.Kind`-и backend. */
export type EquipmentDowntimeAttachmentKind =
  | "breakdown"
  | "repair"
  | "part"
  | "document"
  | "other";

/**
 * Сатри акси шикаст.
 *
 * `downtime` дар backend бо `pk_field=UUIDField` сатр карда мешавад (вагарна
 * ҷавоби кэшшудаи `@idempotent` дар `json.dumps` мешикаст), бинобар ин ин ҷо
 * `UUID` аст, на объект.
 */
export interface EquipmentDowntimeAttachment {
  id: UUID;
  downtime: UUID;
  photo_kind: string;
  caption: string;
  captured_at: string | null;
  file_name: string;
  /** `pending` = байтҳо ҳанӯз нарасидаанд; `ready` = қадами `complete` шуд. */
  file_status: string;
  content_type: string;
  size: number;
  created_at: string;
  updated_at: string;
  row_version: number;
}

/** Бадани қадами 1 — ҳамон майдонҳои `DowntimeAttachmentUploadSerializer`. */
export interface EquipmentDowntimeAttachmentUploadBody {
  filename: string;
  content_type: string;
  size: number;
  photo_kind?: EquipmentDowntimeAttachmentKind;
  caption?: string;
}

/** Ҷавоби қадами 1; `upload` дар backend `DictField`-и БЕ схема аст. */
export interface EquipmentDowntimeAttachmentUploadResponse {
  attachment: EquipmentDowntimeAttachment;
  upload: unknown;
}

/** Ҷавоби `download-url` — URL-и имзошудаи КӮТОҲУМР. */
export interface EquipmentDowntimeAttachmentDownloadUrl {
  url: string;
  expires_in: number;
}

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
      expectedVersion: number,
      idempotencyKey?: string
    ): Promise<EquipmentMaintenanceRecord> {
      return http.post<EquipmentMaintenanceRecord>(
        `${RECORDS}${id}/complete/`,
        http.withVersion(body, expectedVersion),
        idempotencyKey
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

    // --- аксҳои шикаст ------------------------------------------------------
    // Ҳамон ҷараёни сеқадама, ки `warehouse.goodsReceipts` дорад: presign ->
    // `PUT`-и мустақим ба анбор -> `complete`. Байт аз ин пакет НАМЕГУЗАРАД.

    /** Қадами 1 — сатри акс месозад ва URL-и имзошударо медиҳад. */
    requestAttachmentUpload(
      id: UUID,
      body: EquipmentDowntimeAttachmentUploadBody,
      idempotencyKey?: string
    ): Promise<EquipmentDowntimeAttachmentUploadResponse> {
      return http.post<EquipmentDowntimeAttachmentUploadResponse>(
        `${DOWNTIMES}${id}/attachments/`,
        body,
        idempotencyKey
      );
    },

    /**
     * Қадами 3 — тасдиқи анҷоми боркунӣ.
     *
     * `expectedVersion` версияи ХУДИ АКС аст (аз `attachment.row_version`-и
     * қадами 1), на версияи шикаст — ду объект, ду ҳисобкунак.
     */
    completeAttachment(
      id: UUID,
      attachmentId: UUID,
      expectedVersion: number,
      checksum?: string,
      idempotencyKey?: string
    ): Promise<EquipmentDowntimeAttachment> {
      return http.post<EquipmentDowntimeAttachment>(
        `${DOWNTIMES}${id}/attachments/${attachmentId}/complete/`,
        http.withVersion(checksum === undefined ? {} : { checksum }, expectedVersion),
        idempotencyKey
      );
    },

    /** URL-и кӯтоҳумри боркашӣ — `POST`, зеро ҳар боркашӣ audit мешавад. */
    attachmentDownloadUrl(
      id: UUID,
      attachmentId: UUID
    ): Promise<EquipmentDowntimeAttachmentDownloadUrl> {
      return http.post<EquipmentDowntimeAttachmentDownloadUrl>(
        `${DOWNTIMES}${id}/attachments/${attachmentId}/download-url/`,
        {}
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

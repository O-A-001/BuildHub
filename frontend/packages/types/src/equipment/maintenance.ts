// Хизматрасонӣ, корношоямӣ ва ҳуҷҷатҳои таҷҳизот (Phase 6.8).
//
// САРЧАШМА: `backend/apps/equipment/serializers.py`
// (`EquipmentMaintenancePlanSerializer`, `EquipmentMaintenanceRecordSerializer`,
// `EquipmentDowntimeSerializer`, `EquipmentDocumentSerializer`) ва
// `models_equipment.py`.

import type {
  DecimalString,
  EquipmentListParams,
  EquipmentRowVersionFields,
  ISODate,
  ISODateTime,
  UUID,
} from "./common";

// --- Enum-ҳо -----------------------------------------------------------------

/** `MaintenanceKind` (сатҳи модул). */
export const MAINTENANCE_KINDS = ["preventive", "corrective", "inspection", "calibration"] as const;
export type MaintenanceKind = (typeof MAINTENANCE_KINDS)[number];

/** `EquipmentMaintenanceRecord.Status`. */
export const MAINTENANCE_RECORD_STATUSES = [
  "planned",
  "scheduled",
  "in_progress",
  "completed",
  "cancelled",
] as const;
export type MaintenanceRecordStatus = (typeof MAINTENANCE_RECORD_STATUSES)[number];

/** `EquipmentDowntime.Severity`. */
export const EQUIPMENT_DOWNTIME_SEVERITIES = ["low", "medium", "high"] as const;
export type EquipmentDowntimeSeverity = (typeof EQUIPMENT_DOWNTIME_SEVERITIES)[number];

/** `EquipmentDowntime.Status`. */
export const EQUIPMENT_DOWNTIME_STATUSES = ["open", "resolved"] as const;
export type EquipmentDowntimeStatus = (typeof EQUIPMENT_DOWNTIME_STATUSES)[number];

/** `EquipmentDocument.Kind`. */
export const EQUIPMENT_DOCUMENT_KINDS = [
  "registration",
  "certificate",
  "manual",
  "inspection",
  "insurance",
  "service_report",
] as const;
export type EquipmentDocumentKind = (typeof EQUIPMENT_DOCUMENT_KINDS)[number];

// --- Нақшаи хизматрасонӣ -----------------------------------------------------

/** `EquipmentMaintenancePlanSerializer`. */
export interface EquipmentMaintenancePlan extends EquipmentRowVersionFields {
  id: UUID;
  equipment: UUID;
  kind: MaintenanceKind;
  interval_days: number | null;
  interval_meter: DecimalString | null;
  next_due_at: ISODateTime | null;
  next_due_meter: DecimalString | null;
  is_active: boolean;
}

/** Ақаллан яке аз `interval_days` ё `interval_meter` ҳатмист. */
export interface EquipmentMaintenancePlanCreateBody {
  equipment: UUID;
  kind: MaintenanceKind;
  interval_days?: number | null;
  interval_meter?: DecimalString | null;
  next_due_at?: ISODateTime | null;
  next_due_meter?: DecimalString | null;
  is_active?: boolean;
}

export type EquipmentMaintenancePlanUpdateBody = Partial<EquipmentMaintenancePlanCreateBody>;

/** Филтрҳои `GET /equipment/maintenance-plans/`. */
export type EquipmentMaintenancePlanFilters = EquipmentListParams & {
  equipment?: UUID;
  kind?: MaintenanceKind;
  is_active?: boolean;
};

// --- Сабти хизматрасонӣ ------------------------------------------------------

/** `EquipmentMaintenanceRecordSerializer`. */
export interface EquipmentMaintenanceRecord extends EquipmentRowVersionFields {
  id: UUID;
  equipment: UUID;
  plan: UUID | null;
  kind: MaintenanceKind;
  /** Танҳо хониш — гузаришҳо аз schedule/start/complete/cancel. */
  status: MaintenanceRecordStatus;
  scheduled_at: ISODateTime | null;
  started_at: ISODateTime | null;
  completed_at: ISODateTime | null;
  cost: DecimalString | null;
  notes: string;
  performed_by: string;
}

/** Бадани create — `status`/`started_at`/`completed_at` read-only. */
export interface EquipmentMaintenanceRecordCreateBody {
  equipment: UUID;
  plan?: UUID | null;
  kind: MaintenanceKind;
  scheduled_at?: ISODateTime | null;
  cost?: DecimalString | null;
  notes?: string;
  performed_by?: string;
}

/** `EquipmentStartMaintenanceSerializer` бе `expected_version`. */
export interface EquipmentStartMaintenanceBody {
  kind: MaintenanceKind;
  plan?: UUID | null;
  notes?: string;
}

/** `MaintenanceScheduleSerializer` бе `expected_version`. */
export interface MaintenanceScheduleBody {
  scheduled_at: ISODateTime;
}

/** `MaintenanceCompleteSerializer` бе `expected_version`. */
export interface MaintenanceCompleteBody {
  cost?: DecimalString | null;
  performed_by?: string;
  notes?: string;
}

/** Филтрҳои `GET /equipment/maintenance-records/`. */
export type EquipmentMaintenanceRecordFilters = EquipmentListParams & {
  equipment?: UUID;
  plan?: UUID;
  kind?: MaintenanceKind;
  status?: MaintenanceRecordStatus;
};

// --- Корношоямӣ --------------------------------------------------------------

/** `EquipmentDowntimeSerializer`. */
export interface EquipmentDowntime extends EquipmentRowVersionFields {
  id: UUID;
  equipment: UUID;
  started_at: ISODateTime;
  /** Танҳо хониш — аз амали `resolve` пур мешавад. */
  ended_at: ISODateTime | null;
  reason: string;
  severity: EquipmentDowntimeSeverity;
  maintenance: UUID | null;
  /** Танҳо хониш. */
  status: EquipmentDowntimeStatus;
  /** Аксҳои шикаст (Phase 15) — танҳо хониш. */
  attachments: EquipmentDowntimeAttachment[];
}

/**
 * `EquipmentDowntimeAttachmentSerializer` — акси шикаст.
 *
 * *** ЧАРО ID-и ФАЙЛ ДАР ИН ҶО НЕСТ ***
 * `/api/v1/files/{id}/download-url/`-и умумӣ танҳо `file.view`-ро талаб
 * мекунад. Додани id-и файл боркаширо аз ПАҲЛУИ дарвозаи таҷҳизот мекушод —
 * ва сабти audit «файл гирифта шуд» мебуд, на «акси шикаст гирифта шуд».
 * Мизоҷ файлро танҳо аз `…/attachments/{id}/download-url/` мегирад.
 */
export interface EquipmentDowntimeAttachment extends EquipmentRowVersionFields {
  id: UUID;
  downtime: UUID;
  photo_kind: string;
  caption: string;
  captured_at: ISODateTime | null;
  file_name: string;
  file_status: string;
  content_type: string;
  size: number;
}

export interface EquipmentDowntimeCreateBody {
  equipment: UUID;
  reason: string;
  severity?: EquipmentDowntimeSeverity;
  started_at?: ISODateTime;
  maintenance?: UUID | null;
}

/** `DowntimeResolveSerializer` бе `expected_version`. */
export interface EquipmentDowntimeResolveBody {
  ended_at?: ISODateTime | null;
}

/** Филтрҳои `GET /equipment/downtimes/`. */
export type EquipmentDowntimeFilters = EquipmentListParams & {
  equipment?: UUID;
  severity?: EquipmentDowntimeSeverity;
  status?: EquipmentDowntimeStatus;
};

// --- Ҳуҷҷатҳо ----------------------------------------------------------------

/** `EquipmentDocumentSerializer`. */
export interface EquipmentDocument extends EquipmentRowVersionFields {
  id: UUID;
  equipment: UUID;
  kind: EquipmentDocumentKind;
  file: UUID;
  title: string;
  expires_at: ISODate | null;
}

export interface EquipmentDocumentCreateBody {
  equipment: UUID;
  kind: EquipmentDocumentKind;
  file: UUID;
  title: string;
  expires_at?: ISODate | null;
}

export type EquipmentDocumentUpdateBody = Partial<EquipmentDocumentCreateBody>;

/** Филтрҳои `GET /equipment/documents/`. */
export type EquipmentDocumentFilters = EquipmentListParams & {
  equipment?: UUID;
  kind?: EquipmentDocumentKind;
};

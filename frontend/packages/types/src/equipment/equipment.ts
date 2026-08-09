// Таҷҳизот, категорияҳо, таъин ва сабти истифода (Phase 6.8).
//
// САРЧАШМА: `backend/apps/equipment/serializers.py` ва `models_equipment.py`.
//
// `status` ва `meter_value` ҚАСДАН дар ҳеҷ бадани навишт нестанд: гузаришҳо
// танҳо аз action-ҳо (assign/return/start-maintenance) ва ҳисобкунак танҳо
// аз `usage-logs` мегузаранд.

import type {
  DecimalString,
  EquipmentAuditFields,
  EquipmentListParams,
  EquipmentRowVersionFields,
  ISODate,
  ISODateTime,
  UUID,
} from "./common";

// --- Enum-ҳо (аз `models_equipment.py`) --------------------------------------

/** `Equipment.Ownership`. */
export const EQUIPMENT_OWNERSHIPS = ["owned", "rented", "leased"] as const;
export type EquipmentOwnership = (typeof EQUIPMENT_OWNERSHIPS)[number];

/** `Equipment.Status`. */
export const EQUIPMENT_STATUSES = [
  "available",
  "assigned",
  "in_use",
  "maintenance",
  "out_of_service",
  "retired",
] as const;
export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number];

/** `Equipment.MeterType`. */
export const EQUIPMENT_METER_TYPES = ["none", "hours", "km"] as const;
export type EquipmentMeterType = (typeof EQUIPMENT_METER_TYPES)[number];

/** `EquipmentAssignment.Status`. */
export const EQUIPMENT_ASSIGNMENT_STATUSES = ["active", "returned", "overdue"] as const;
export type EquipmentAssignmentStatus = (typeof EQUIPMENT_ASSIGNMENT_STATUSES)[number];

// --- Категория ---------------------------------------------------------------

/** `EquipmentCategorySerializer`. */
export interface EquipmentCategory extends EquipmentAuditFields {
  id: UUID;
  name: string;
  code: string;
}

export interface EquipmentCategoryCreateBody {
  name: string;
  code: string;
}

export type EquipmentCategoryUpdateBody = Partial<EquipmentCategoryCreateBody>;

// --- Таҷҳизот ----------------------------------------------------------------

/** `EquipmentSerializer`. */
export interface Equipment extends EquipmentAuditFields {
  id: UUID;
  code: string;
  name: string;
  category: UUID | null;
  manufacturer: string;
  model_name: string;
  serial_number: string;
  year: number | null;
  ownership: EquipmentOwnership;
  /** Танҳо хониш — гузаришҳо аз action-ҳо. */
  status: EquipmentStatus;
  warehouse: UUID | null;
  /** Танҳо хониш — аз assign/return таъин мешавад. */
  current_project: UUID | null;
  meter_type: EquipmentMeterType;
  /** Танҳо хониш — аз `usage-logs` монотонӣ пеш меравад. */
  meter_value: DecimalString;
  maintenance_interval_value: DecimalString | null;
  maintenance_interval_days: number | null;
  last_maintenance_at: ISODateTime | null;
  notes: string;
}

/** Бадани навишт — БЕ майдонҳои read-only-и боло. */
export interface EquipmentCreateBody {
  code: string;
  name: string;
  category?: UUID | null;
  manufacturer?: string;
  model_name?: string;
  serial_number?: string;
  year?: number | null;
  ownership?: EquipmentOwnership;
  warehouse?: UUID | null;
  meter_type?: EquipmentMeterType;
  maintenance_interval_value?: DecimalString | null;
  maintenance_interval_days?: number | null;
  notes?: string;
}

export type EquipmentUpdateBody = Partial<EquipmentCreateBody>;

/** Филтрҳои `GET /equipment/equipment/`. */
export type EquipmentFilters = EquipmentListParams & {
  status?: EquipmentStatus;
  category?: UUID;
  ownership?: EquipmentOwnership;
  warehouse?: UUID;
  current_project?: UUID;
};

// --- Таъин -------------------------------------------------------------------

/** `EquipmentAssignmentSerializer` — сохтан танҳо аз `assign`-и таҷҳизот. */
export interface EquipmentAssignment extends EquipmentRowVersionFields {
  id: UUID;
  equipment: UUID;
  project: UUID;
  task: UUID | null;
  responsible: UUID;
  started_at: ISODateTime;
  expected_return_at: ISODateTime | null;
  returned_at: ISODateTime | null;
  condition_out: string;
  condition_in: string;
  status: EquipmentAssignmentStatus;
}

/** `EquipmentAssignSerializer` бе `expected_version`. */
export interface EquipmentAssignBody {
  project: UUID;
  responsible: UUID;
  task?: UUID | null;
  started_at?: ISODateTime | null;
  expected_return_at?: ISODateTime | null;
  condition_out?: string;
}

/** `EquipmentReturnSerializer` бе `expected_version`. */
export interface EquipmentReturnBody {
  condition_in?: string;
  returned_at?: ISODateTime | null;
}

/** Филтрҳои `GET /equipment/assignments/`. */
export type EquipmentAssignmentFilters = EquipmentListParams & {
  equipment?: UUID;
  project?: UUID;
  task?: UUID;
  responsible?: UUID;
  status?: EquipmentAssignmentStatus;
};

// --- Сабти истифода ----------------------------------------------------------

/** `EquipmentUsageLogSerializer` — изи append-only: таҳрир/ҳазф нест. */
export interface EquipmentUsageLog extends EquipmentRowVersionFields {
  id: UUID;
  equipment: UUID;
  date: ISODate;
  hours: DecimalString | null;
  meter_reading: DecimalString | null;
  operator_label: string;
  project: UUID | null;
  task: UUID | null;
  notes: string;
}

/** Ақаллан яке аз `hours` ё `meter_reading` ҳатмист (валидатсияи backend). */
export interface EquipmentUsageLogCreateBody {
  equipment: UUID;
  date: ISODate;
  hours?: DecimalString | null;
  meter_reading?: DecimalString | null;
  operator_label?: string;
  project?: UUID | null;
  task?: UUID | null;
  notes?: string;
}

/** Филтрҳои `GET /equipment/usage-logs/`. */
export type EquipmentUsageLogFilters = EquipmentListParams & {
  equipment?: UUID;
  project?: UUID;
  task?: UUID;
  date?: ISODate;
};

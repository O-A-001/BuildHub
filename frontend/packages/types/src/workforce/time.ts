// Корвақт, изофакорӣ, рухсатӣ ва дастрасӣ (Phase 8.6–8.7 — Time & Leave).
//
// Сарчашма: `apps/workforce/serializers_time.py` + `models_time.py` +
// `views_time.py` (availability) + `services_time.py` (worker_availability).
//
// *** ҶАМЪҲО ВА СТАТУС НАВИШТА НАМЕШАВАНД ***
// `regular/overtime_minutes`-и varaqa кэши деривативии СЕРВЕР аст; ҳолат
// танҳо аз action-ҳо мегузарад. Varaqaи `locked` тамоман тағйирнопазир аст
// (422 `timesheet_already_locked`).

import type { ISODate, UUID, WorkforceAuditFields, WorkforceListParams } from "./common";

// --- Enum-ҳо ------------------------------------------------------------------

/** `TimesheetStatus`. */
export type TimesheetStatus =
  | "draft"
  | "submitted"
  | "approved"
  | "rejected"
  | "reopened"
  | "locked";

export const TIMESHEET_STATUSES = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "reopened",
  "locked",
] as const satisfies readonly TimesheetStatus[];

/** `TimesheetEntrySource` — фарқи «дастӣ» аз «тавлиди системавӣ». */
export type TimesheetEntrySource = "attendance" | "manual" | "task" | "daily_report";

export const TIMESHEET_ENTRY_SOURCES = [
  "attendance",
  "manual",
  "task",
  "daily_report",
] as const satisfies readonly TimesheetEntrySource[];

/** `OvertimeStatus`. */
export type OvertimeStatus = "draft" | "submitted" | "approved" | "rejected" | "cancelled";

export const OVERTIME_STATUSES = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "cancelled",
] as const satisfies readonly OvertimeStatus[];

/** `LeaveKind`. */
export type LeaveKind = "annual" | "sick" | "unpaid" | "emergency" | "training" | "other";

export const LEAVE_KINDS = [
  "annual",
  "sick",
  "unpaid",
  "emergency",
  "training",
  "other",
] as const satisfies readonly LeaveKind[];

/** `LeaveStatus`. */
export type LeaveStatus = "draft" | "submitted" | "approved" | "rejected" | "cancelled";

export const LEAVE_STATUSES = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "cancelled",
] as const satisfies readonly LeaveStatus[];

/** Ҳадди sanity: дар як рӯз аз 24 соат зиёд кор буда наметавонад. */
export const MAX_DAY_MINUTES = 24 * 60;

// --- Timesheet ----------------------------------------------------------------

/** `TimesheetSerializer` — ҷамъҳо кэши деривативии сервер. */
export interface Timesheet extends WorkforceAuditFields {
  id: UUID;
  worker: UUID;
  worker_display: string;
  worker_number: string;
  period_start: ISODate;
  period_end: ISODate;
  status: TimesheetStatus;
  regular_minutes: number;
  overtime_minutes: number;
  approved_by: UUID | null;
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `TimesheetWriteSerializer` — ҷамъҳо ва `status` ҚАСДАН нестанд. */
export interface TimesheetWriteBody {
  worker?: UUID;
  period_start?: ISODate;
  period_end?: ISODate;
}

/** Бадани `POST timesheets/`. */
export interface TimesheetCreateBody extends TimesheetWriteBody {
  worker: UUID;
  period_start: ISODate;
  period_end: ISODate;
}

export type TimesheetFilters = WorkforceListParams & {
  status?: TimesheetStatus;
  worker?: UUID;
};

/** `TimesheetEntrySerializer` — як рӯз × лоиҳа (ва ихтиёран вазифа). */
export interface TimesheetEntry extends WorkforceAuditFields {
  id: UUID;
  timesheet: UUID;
  date: ISODate;
  project: UUID;
  /** `project.name` — ҷадвали сатрҳо номи лоиҳаро нишон медиҳад, на UUID. */
  project_name: string;
  task: UUID | null;
  regular_minutes: number;
  overtime_minutes: number;
  notes: string;
  source: TimesheetEntrySource;
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `TimesheetEntryWriteSerializer`; `source=attendance` танҳо аз generate. */
export interface TimesheetEntryWriteBody {
  timesheet?: UUID;
  date?: ISODate;
  project?: UUID;
  task?: UUID | null;
  regular_minutes?: number;
  overtime_minutes?: number;
  notes?: string;
  source?: TimesheetEntrySource;
}

/** Бадани `POST timesheet-entries/`. */
export interface TimesheetEntryCreateBody extends TimesheetEntryWriteBody {
  timesheet: UUID;
  date: ISODate;
  project: UUID;
}

export type TimesheetEntryFilters = WorkforceListParams & {
  timesheet?: UUID;
  project?: UUID;
  task?: UUID;
  date?: ISODate;
  source?: TimesheetEntrySource;
};

// --- Изофакорӣ ----------------------------------------------------------------

/** `OvertimeRequestSerializer`. */
export interface OvertimeRequest extends WorkforceAuditFields {
  id: UUID;
  worker: UUID;
  worker_display: string;
  worker_number: string;
  date: ISODate;
  minutes: number;
  reason: string;
  status: OvertimeStatus;
  approver: UUID | null;
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `OvertimeRequestWriteSerializer` — таҳрир танҳо дар draft. */
export interface OvertimeRequestWriteBody {
  worker?: UUID;
  date?: ISODate;
  minutes?: number;
  reason?: string;
}

/** Бадани `POST overtime-requests/`. */
export interface OvertimeRequestCreateBody extends OvertimeRequestWriteBody {
  worker: UUID;
  date: ISODate;
  minutes: number;
}

export type OvertimeRequestFilters = WorkforceListParams & {
  status?: OvertimeStatus;
  worker?: UUID;
  date?: ISODate;
};

// --- Рухсатӣ ------------------------------------------------------------------

/** `LeaveTypeSerializer` — `quota_days` ТАНҲО маълумотист (балансе нест). */
export interface LeaveType extends WorkforceAuditFields {
  id: UUID;
  code: string;
  name: string;
  kind: LeaveKind;
  quota_days: number | null;
  created_by: UUID | null;
  updated_by: UUID | null;
}

export interface LeaveTypeWriteBody {
  code?: string;
  name?: string;
  kind?: LeaveKind;
  quota_days?: number | null;
}

/** Бадани `POST leave-types/`. */
export interface LeaveTypeCreateBody extends LeaveTypeWriteBody {
  code: string;
  name: string;
}

export type LeaveTypeFilters = WorkforceListParams & {
  kind?: LeaveKind;
};

/** `LeaveRequestSerializer` — overlap танҳо байни ТАСДИҚШУДАҲО месанҷад. */
export interface LeaveRequest extends WorkforceAuditFields {
  id: UUID;
  worker: UUID;
  worker_display: string;
  worker_number: string;
  leave_type: UUID;
  leave_type_code: string;
  start_date: ISODate;
  end_date: ISODate;
  /** Нисфирӯза — барои ҳисобот; ба overlap таъсир намекунад. */
  partial_day: boolean;
  reason: string;
  status: LeaveStatus;
  approved_by: UUID | null;
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `LeaveRequestWriteSerializer` — таҳрир танҳо дар draft. */
export interface LeaveRequestWriteBody {
  worker?: UUID;
  leave_type?: UUID;
  start_date?: ISODate;
  end_date?: ISODate;
  partial_day?: boolean;
  reason?: string;
}

/** Бадани `POST leave-requests/`. */
export interface LeaveRequestCreateBody extends LeaveRequestWriteBody {
  worker: UUID;
  leave_type: UUID;
  start_date: ISODate;
  end_date: ISODate;
}

export type LeaveRequestFilters = WorkforceListParams & {
  status?: LeaveStatus;
  worker?: UUID;
  leave_type?: UUID;
};

// --- Дастрасӣ (availability) — роҳи СОБИТ -------------------------------------

/**
 * Шаш ҳолати `services_time.worker_availability` бо ҳамин афзалият:
 * suspended > unavailable > on_leave > certification_block > assigned >
 * available.
 */
export type WorkerAvailabilityStatus =
  | "available"
  | "assigned"
  | "on_leave"
  | "unavailable"
  | "certification_block"
  | "suspended";

export const WORKER_AVAILABILITY_STATUSES = [
  "available",
  "assigned",
  "on_leave",
  "unavailable",
  "certification_block",
  "suspended",
] as const satisfies readonly WorkerAvailabilityStatus[];

/**
 * Тафсилоти ҳолат: `unavailable` -> `{worker_status}`, `certification_block`
 * -> `{missing}` (рӯйхати кодҳои certification_type), `assigned` ->
 * `{assignments}` (ID-ҳо). Барои дигар ҳолатҳо объекти ХОЛӢ.
 */
export interface WorkerAvailabilityDetails {
  worker_status?: string;
  missing?: string[];
  assignments?: UUID[];
}

/** Як сатри ҷавоби availability. */
export interface WorkerAvailabilityRow {
  worker_id: UUID;
  worker_number: string;
  date: ISODate;
  status: WorkerAvailabilityStatus;
  details: WorkerAvailabilityDetails;
}

/** Параметрҳои `GET availability/` — бе `date` имрӯз (Asia/Dushanbe). */
export type WorkerAvailabilityParams = {
  date?: ISODate;
  worker?: UUID;
};

/** Ҷавоби `GET availability/`. */
export interface WorkerAvailabilityResponse {
  date: ISODate;
  results: WorkerAvailabilityRow[];
}

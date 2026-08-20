// Бастҳо, ҳозирӣ ва ҳузур дар объект (Phase 8.5 — Shifts & Attendance).
//
// Сарчашма: `apps/workforce/serializers_attendance.py` +
// `models_attendance.py` + `views_attendance.py` (роҳҳои собит) +
// `services_attendance.py` (site_presence, daily_report_comparison,
// bulk_schedule_team, CORRECTABLE_FIELDS).
//
// *** МАЙДОНҲОИ ҲОСИЛӢ НАВИШТА НАМЕШАВАНД ***
// Ҳамаи дақиқаҳо (worked/late/early_leave/overtime) ва `planned_start/end`
// танҳо аз тарафи СЕРВЕР ҳисоб мешаванд. Сабти аслӣ таҳрир намешавад — ҳар
// ислоҳ танҳо тавассути action-и `correct` (бо сабаби ҳатмӣ) меравад.
//
// *** МАРЗИ НИМАШАБ ***
// Басти шабона (`crosses_midnight`) САНАИ ОҒОЗро асос мегирад: `date`-и
// баст ва сабти ҳозирӣ ҳарду рӯзи ОҒОЗи бастанд, ҳатто агар check-out фардо
// бошад.

import type { ISODate, ISODateTime, UUID, WorkforceAuditFields, WorkforceListParams } from "./common";

// --- Enum-ҳо ------------------------------------------------------------------

/** `WorkShiftStatus`. */
export type WorkShiftStatus = "scheduled" | "in_progress" | "completed" | "cancelled";

export const WORK_SHIFT_STATUSES = [
  "scheduled",
  "in_progress",
  "completed",
  "cancelled",
] as const satisfies readonly WorkShiftStatus[];

/** `AttendanceStatus`. */
export type AttendanceStatus =
  | "scheduled"
  | "present"
  | "late"
  | "absent"
  | "partial"
  | "on_leave"
  | "sick"
  | "excused"
  | "missing_checkout"
  | "cancelled";

export const ATTENDANCE_STATUSES = [
  "scheduled",
  "present",
  "late",
  "absent",
  "partial",
  "on_leave",
  "sick",
  "excused",
  "missing_checkout",
  "cancelled",
] as const satisfies readonly AttendanceStatus[];

/** `AttendanceSource`. */
export type AttendanceSource = "manual" | "supervisor" | "web" | "import" | "system";

export const ATTENDANCE_SOURCES = [
  "manual",
  "supervisor",
  "web",
  "import",
  "system",
] as const satisfies readonly AttendanceSource[];

/**
 * `services_attendance.CORRECTABLE_FIELDS` — майдонҳое, ки action-и
 * `correct` иваз карда метавонад (бо тартиби алифбоӣ, чун дар serializer
 * `sorted()` меравад).
 */
export type AttendanceCorrectableField =
  | "break_minutes"
  | "check_in"
  | "check_out"
  | "early_leave_minutes"
  | "late_minutes"
  | "overtime_minutes"
  | "source"
  | "status"
  | "worked_minutes";

export const ATTENDANCE_CORRECTABLE_FIELDS = [
  "break_minutes",
  "check_in",
  "check_out",
  "early_leave_minutes",
  "late_minutes",
  "overtime_minutes",
  "source",
  "status",
  "worked_minutes",
] as const satisfies readonly AttendanceCorrectableField[];

// --- Қолиби баст --------------------------------------------------------------

/** `ShiftTemplateSerializer`. */
export interface ShiftTemplate extends WorkforceAuditFields {
  id: UUID;
  name: string;
  /** "HH:MM:SS". */
  start_time: string;
  end_time: string;
  break_minutes: number;
  /** Эълони ошкорои басти шабона — на ҳосили `end < start`. */
  crosses_midnight: boolean;
  /** Дермонӣ то ин дақиқа афв мешавад (`late_minutes = 0`). */
  grace_minutes: number;
  created_by: UUID | null;
  updated_by: UUID | null;
}

export interface ShiftTemplateWriteBody {
  name?: string;
  start_time?: string;
  end_time?: string;
  break_minutes?: number;
  crosses_midnight?: boolean;
  grace_minutes?: number;
}

/** Бадани `POST shift-templates/`. */
export interface ShiftTemplateCreateBody extends ShiftTemplateWriteBody {
  name: string;
  start_time: string;
  end_time: string;
}

export type ShiftTemplateFilters = WorkforceListParams & {
  crosses_midnight?: boolean;
};

// --- Баст ---------------------------------------------------------------------

/** `WorkShiftSerializer` — `planned_*` ҳисоби сервер, дар сатр сабтшуда. */
export interface WorkShift extends WorkforceAuditFields {
  id: UUID;
  /** Маҳз яке аз worker/team пур аст (XOR-и база). */
  worker: UUID | null;
  worker_number: string | null;
  /** `worker.display_name` — бо басти дастагӣ `null` аст (XOR-и база). */
  worker_display: string | null;
  team: UUID | null;
  /** `team.code` — бо басти инфиродӣ `null` аст (XOR-и база). */
  team_code: string | null;
  /** `team.name` — бо басти инфиродӣ `null` аст (XOR-и база). */
  team_name: string | null;
  project: UUID;
  template: UUID;
  template_name: string;
  /** Санаи ОҒОЗи баст (марзи нимашаб). */
  date: ISODate;
  planned_start: ISODateTime;
  planned_end: ISODateTime;
  status: WorkShiftStatus;
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `WorkShiftWriteSerializer` — `planned_*`/`status` ҚАСДАН нестанд. */
export interface WorkShiftWriteBody {
  worker?: UUID | null;
  team?: UUID | null;
  project?: UUID;
  template?: UUID;
  date?: ISODate;
}

/** Бадани `POST shifts/`. */
export interface WorkShiftCreateBody extends WorkShiftWriteBody {
  project: UUID;
  template: UUID;
  date: ISODate;
}

/** `ShiftBulkScheduleSerializer` — то 62 сана дар як дархост. */
export interface ShiftBulkScheduleBody {
  team: UUID;
  project: UUID;
  template: UUID;
  dates: ISODate[];
}

/** Сатри гузаронидашудаи bulk-schedule (сабаб: `busy`/`worker_not_active`). */
export interface ShiftBulkScheduleSkipped {
  worker: UUID;
  /** Номи намоишии корманд — рӯйхат ба чашми корбар нишон дода мешавад. */
  worker_display: string;
  worker_number: string;
  date?: ISODate;
  reason: string;
}

/** Ҷавоби `POST shifts/bulk-schedule/` — идемпотентӣ: бандҳо skip мешаванд. */
export interface ShiftBulkScheduleResult {
  created: UUID[];
  skipped: ShiftBulkScheduleSkipped[];
}

export type WorkShiftFilters = WorkforceListParams & {
  status?: WorkShiftStatus;
  worker?: UUID;
  team?: UUID;
  project?: UUID;
  template?: UUID;
  date?: ISODate;
};

// --- Ҳозирӣ -------------------------------------------------------------------

/** `AttendanceRecordSerializer` — ҳамааш танҳо-хонданӣ (далели пардохт). */
export interface AttendanceRecord extends WorkforceAuditFields {
  id: UUID;
  worker: UUID;
  worker_number: string;
  worker_display: string;
  project: UUID;
  shift: UUID | null;
  /**
   * Номи намоишии баст (аз `shift.template.name`).
   *
   * Бе ин майдон PWA-и саҳроӣ ба коргар UUID-и хом чоп мекард — `shift` калиди
   * бегона аст ва сериализатор ҳеҷ номи намоишӣ надошт. `null` = баст нест ё
   * қолаб ном надорад; ҳаргиз UUID нест.
   */
  shift_name: string | null;
  /** Санаи ОҒОЗи баст, на санаи check-out (марзи нимашаб). */
  date: ISODate;
  check_in: ISODateTime | null;
  check_out: ISODateTime | null;
  worked_minutes: number;
  break_minutes: number;
  late_minutes: number;
  early_leave_minutes: number;
  overtime_minutes: number;
  status: AttendanceStatus;
  source: AttendanceSource;
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `AttendanceCorrectionSerializer` — далели «кӣ, кай, чиро, бо кадом сабаб». */
export interface AttendanceCorrection {
  id: UUID;
  record: UUID;
  field: string;
  old_value: string;
  new_value: string;
  reason: string;
  corrected_by: UUID | null;
  created_at: ISODateTime;
}

/**
 * `AttendanceCheckInSerializer` — `POST attendance/check-in/`.
 *
 * `at` ихтиёрист: супервайзер ҳозирии дастаро баъд аз факт ворид мекунад;
 * иҷозат ҳамоно `manage_attendance` аст.
 */
export interface AttendanceCheckInBody {
  worker: UUID;
  project: UUID;
  shift?: UUID | null;
  source?: AttendanceSource;
  at?: ISODateTime | null;
}

/** `AttendanceCheckOutSerializer` — `POST attendance/check-out/` (idempotent). */
export interface AttendanceCheckOutBody {
  worker: UUID;
  project: UUID;
  at?: ISODateTime | null;
}

/**
 * `AttendanceCorrectionRequestSerializer` БЕ `expected_version`.
 *
 * `new_value`: ISO-datetime (сатр) барои check_in/out, адади дақиқа барои
 * майдонҳои дақиқагӣ, сатри enum барои status/source; табдил дар service.
 */
export interface AttendanceCorrectionRequestBody {
  field: AttendanceCorrectableField;
  new_value: string | number | null;
  reason: string;
}

export type AttendanceRecordFilters = WorkforceListParams & {
  status?: AttendanceStatus;
  source?: AttendanceSource;
  worker?: UUID;
  project?: UUID;
  shift?: UUID;
  date?: ISODate;
};

// --- Роҳҳои собити ҳозирӣ -----------------------------------------------------

/** Параметрҳои `GET attendance/today/` (ҳарду ихтиёрӣ). */
export type AttendanceTodayParams = {
  project?: UUID;
  worker?: UUID;
};

/** Ҷавоби `GET attendance/today/` — сабтҳои рӯзи ҷории маҳаллӣ. */
export interface AttendanceTodayResponse {
  date: ISODate;
  results: AttendanceRecord[];
}

/** Як сатри `services_attendance.site_presence` (checked-in-and-not-out). */
export interface SitePresenceRow {
  record_id: UUID;
  worker_id: UUID;
  worker_number: string;
  worker_display: string;
  date: ISODate;
  check_in: ISODateTime;
  shift_id: UUID | null;
  status: AttendanceStatus;
}

/** Ҷавоби `GET attendance/presence/?project=` — ҳозир дар объект. */
export interface SitePresenceResponse {
  project_id: UUID;
  results: SitePresenceRow[];
}

/** Параметрҳои `GET attendance/daily-report-comparison/` — ҳарду ҲАТМӢ. */
export type DailyReportComparisonParams = {
  project: UUID;
  date: ISODate;
};

/**
 * Ҷавоби муқоисаи ҳозирӣ бо DailySiteReport — ТАНҲО огоҳӣ, ҳеҷ чиз навишта
 * намешавад. `difference = attendance - reported`.
 */
export interface DailyReportComparison {
  project_id: UUID;
  date: ISODate;
  attendance: number;
  reported: number;
  difference: number;
  has_report: boolean;
}

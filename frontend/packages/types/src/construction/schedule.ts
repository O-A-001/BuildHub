// Типҳои ҷадвал, тақвим, marra, вобастагӣ ва baseline (Phase 5.2).
//
// САРЧАШМА: `backend/apps/construction/serializers_schedule.py` +
// `models_schedule.py`. Роҳҳо дар `views_schedule.SCHEDULE_URLPATTERNS`
// (лоиҳа-scoped) ва на дар router — ниг. `api-client/src/construction/schedule.ts`.

import type {
  ConstructionListParams,
  ConstructionVersionBody,
  ISODate,
  ISODateTime,
  UUID,
} from "./common";

// --- Enum-ҳо (аз `models_schedule.py`) ---------------------------------------
/** `ConstructionSchedule.Status`. */
export const CONSTRUCTION_SCHEDULE_STATUSES = ["draft", "active", "locked", "archived"] as const;
export type ConstructionScheduleStatus = (typeof CONSTRUCTION_SCHEDULE_STATUSES)[number];

/** `ConstructionMilestone.Status`. */
export const CONSTRUCTION_MILESTONE_STATUSES = [
  "planned",
  "at_risk",
  "achieved",
  "missed",
  "cancelled",
] as const;
export type ConstructionMilestoneStatus = (typeof CONSTRUCTION_MILESTONE_STATUSES)[number];

/** `TaskDependency.DependencyType`. */
export const TASK_DEPENDENCY_TYPES = [
  "finish_to_start",
  "start_to_start",
  "finish_to_finish",
  "start_to_finish",
] as const;
export type TaskDependencyType = (typeof TASK_DEPENDENCY_TYPES)[number];

/** `NonWorkingDay.Kind`. */
export const NON_WORKING_DAY_KINDS = [
  "holiday",
  "company",
  "weather",
  "maintenance",
  "other",
] as const;
export type NonWorkingDayKind = (typeof NON_WORKING_DAY_KINDS)[number];

// --- Тақвим ------------------------------------------------------------------
/**
 * `serializers_schedule.WorkingCalendarSerializer`.
 *
 * `working_days` рақами рӯзҳои ҳафта аст (`0`=душанбе, чунон ки
 * `services_calendar.normalize_working_days` месозад), на ном.
 */
export interface WorkingCalendar {
  id: UUID;
  /** `null` = тақвими СИРКАТӢ (барои ҳамаи лоиҳаҳо). */
  project: UUID | null;
  code: string;
  name: string;
  timezone: string;
  working_days: number[];
  is_default: boolean;
  description: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `serializers_schedule.WorkingCalendarWriteSerializer`. */
export interface WorkingCalendarWriteBody {
  project?: UUID | null;
  code?: string;
  name?: string;
  timezone?: string;
  working_days?: number[];
  is_default?: boolean;
  description?: string;
}

/** `serializers_schedule.NonWorkingDaySerializer`. */
export interface NonWorkingDay {
  id: UUID;
  calendar: UUID;
  day: ISODate;
  name: string;
  kind: NonWorkingDayKind;
  /** `true` = рӯзи ИЛОВАГИИ корӣ (истисно баръакс, масалан шанбеи корӣ). */
  is_working: boolean;
  note: string;
  created_at: ISODateTime;
}

/** `serializers_schedule.NonWorkingDayWriteSerializer`. */
export interface NonWorkingDayWriteBody {
  day: ISODate;
  name: string;
  kind?: NonWorkingDayKind;
  is_working?: boolean;
  note?: string;
}

/**
 * `serializers_schedule.WorkingCalendarPreviewSerializer` — тақвими ҲАЛШУДА.
 *
 * Танзимот ва натиҷаи он ду чизи гуногунанд: `working_days`-и дуруст бо як
 * рӯзи идона ҳамон ҳафтаро тамоман дигар мекунад.
 */
export interface WorkingCalendarPreview {
  calendar_id: UUID;
  timezone: string;
  today: ISODate;
  working_days: number[];
  holidays: ISODate[];
  extra_working: ISODate[];
}

/** Филтрҳои `GET /construction/calendars/`. */
export type WorkingCalendarFilters = ConstructionListParams & {
  project?: UUID;
  is_default?: boolean;
};

// --- Ҷадвали лоиҳа -----------------------------------------------------------
/**
 * `serializers_schedule.ConstructionScheduleSerializer`.
 *
 * Дар як лоиҳа ЯК ҷадвал (`OneToOneField`), бинобар ин роҳ
 * `projects/{id}/schedule/` аст ва `pk`-и ҷадвал дар URL нест.
 */
export interface ConstructionSchedule {
  id: UUID;
  project: UUID;
  name: string;
  status: ConstructionScheduleStatus;
  calendar: UUID | null;
  /** Санаи «маълумот то кай воқеӣ аст» — асоси ҳисоби форекаст. */
  data_date: ISODate | null;
  notes: string;
  entry_count: number;
  active_baseline_id: UUID | null;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `serializers_schedule.ConstructionScheduleWriteSerializer`. */
export interface ConstructionScheduleWriteBody {
  name?: string;
  calendar?: UUID | null;
  data_date?: ISODate | null;
  notes?: string;
}

/** `serializers_schedule.ScheduleStatusChangeSerializer`. */
export interface ScheduleStatusChangeBody extends ConstructionVersionBody {
  to_status: ConstructionScheduleStatus;
  reason?: string;
}

// --- Сатрҳои ҷадвал ----------------------------------------------------------
/** `serializers_schedule.ScheduleEntrySerializer`. */
export interface ScheduleEntry {
  id: UUID;
  schedule: UUID;
  node: UUID;
  node_code: string;
  node_name: string;
  planned_start: ISODate | null;
  planned_end: ISODate | null;
  actual_start: ISODate | null;
  actual_end: ISODate | null;
  forecast_end: ISODate | null;
  deadline: ISODate | null;
  /** Аз тақвим ҲИСОБ мешавад — на майдони таҳриршаванда. */
  duration_days: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `serializers_schedule.ScheduleEntryCreateSerializer`. */
export interface ScheduleEntryCreateBody {
  node: UUID;
  planned_start?: ISODate | null;
  planned_end?: ISODate | null;
  actual_start?: ISODate | null;
  actual_end?: ISODate | null;
  forecast_end?: ISODate | null;
  deadline?: ISODate | null;
}

/** `serializers_schedule.ScheduleEntryUpdateSerializer`. */
export interface ScheduleEntryUpdateBody extends ConstructionVersionBody {
  planned_start?: ISODate | null;
  planned_end?: ISODate | null;
  actual_start?: ISODate | null;
  actual_end?: ISODate | null;
  forecast_end?: ISODate | null;
  deadline?: ISODate | null;
}

// --- Marra -------------------------------------------------------------------
/** `serializers_schedule.ConstructionMilestoneSerializer`. */
export interface ConstructionMilestone {
  id: UUID;
  project: UUID;
  schedule: UUID | null;
  node: UUID | null;
  code: string;
  name: string;
  description: string;
  planned_date: ISODate;
  actual_date: ISODate | null;
  status: ConstructionMilestoneStatus;
  owner: UUID | null;
  owner_name: string;
  is_critical: boolean;
  /** `FileObject`-и ХУСУСӢ — далели расидан ба marra. */
  evidence: UUID | null;
  /**
   * Матритсаи гузариш аз service меояд — UI ҳеҷ гоҳ онро ҳисоб намекунад.
   * Ниг. `services_schedule.allowed_milestone_targets`.
   */
  allowed_transitions: ConstructionMilestoneStatus[];
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * `serializers_schedule.ConstructionMilestoneWriteSerializer`.
 *
 * `status` қасдан НЕСТ: ҳолат ТАНҲО тавассути `change-status/` иваз мешавад.
 */
export interface ConstructionMilestoneWriteBody {
  node?: UUID | null;
  code?: string;
  name?: string;
  description?: string;
  planned_date?: ISODate;
  owner?: UUID | null;
  is_critical?: boolean;
  evidence?: UUID | null;
}

/** `serializers_schedule.MilestoneStatusChangeSerializer`. */
export interface MilestoneStatusChangeBody extends ConstructionVersionBody {
  to_status: ConstructionMilestoneStatus;
  reason?: string;
  actual_date?: ISODate | null;
}

/** Филтрҳои `GET /construction/projects/{id}/milestones/`. */
export type ConstructionMilestoneFilters = ConstructionListParams & {
  status?: ConstructionMilestoneStatus;
  is_critical?: boolean;
};

// --- Вобастагӣ ---------------------------------------------------------------
/** `serializers_schedule.TaskDependencySerializer`. */
export interface TaskDependency {
  id: UUID;
  project: UUID;
  predecessor: UUID;
  predecessor_code: string;
  successor: UUID;
  successor_code: string;
  dependency_type: TaskDependencyType;
  lag_days: number;
  notes: string;
  created_at: ISODateTime;
  row_version: number;
}

/**
 * `serializers_schedule.TaskDependencyCreateSerializer`.
 *
 * `expected_version` ин ҷо версияи ГРАФ (сатри ҷадвал) аст, на худи вобастагӣ —
 * вагарна ду корбар ҳамзамон ду камон илова карда, давра месохтанд.
 */
export interface TaskDependencyCreateBody extends ConstructionVersionBody {
  predecessor: UUID;
  successor: UUID;
  dependency_type?: TaskDependencyType;
  /** `-365 … 365` (санҷиши backend). */
  lag_days?: number;
  notes?: string;
}

/** `serializers_schedule.ScheduleGraphVersionSerializer` — барои DELETE-и вобастагӣ. */
export type ScheduleGraphVersionBody = ConstructionVersionBody;

// --- Baseline ----------------------------------------------------------------
/** `serializers_schedule.ScheduleBaselineEntrySerializer`. */
export interface ScheduleBaselineEntry {
  id: UUID;
  /** `null`, агар гиреҳ баъд аз гирифтани baseline ҳазф шуда бошад. */
  node: UUID | null;
  node_code: string;
  node_name: string;
  planned_start: ISODate | null;
  planned_end: ISODate | null;
  deadline: ISODate | null;
  duration_days: number;
}

/** `serializers_schedule.ScheduleBaselineSerializer`. */
export interface ScheduleBaseline {
  id: UUID;
  schedule: UUID;
  name: string;
  reason: string;
  is_active: boolean;
  captured_at: ISODateTime;
  captured_by: UUID | null;
  captured_by_name: string;
  entry_count: number;
  superseded_at: ISODateTime | null;
  created_at: ISODateTime;
  row_version: number;
}

/** `serializers_schedule.ScheduleBaselineDetailSerializer`. */
export interface ScheduleBaselineDetail extends ScheduleBaseline {
  entries: ScheduleBaselineEntry[];
}

/**
 * `serializers_schedule.ScheduleBaselineCaptureSerializer`.
 *
 * Бе `supersede: true` baseline-и фаъол ХОМӮШОНА иваз намешавад — 409 мебарояд.
 */
export interface ScheduleBaselineCaptureBody extends ConstructionVersionBody {
  name?: string;
  reason: string;
  supersede?: boolean;
}

/** Як сатри муқоиса — `serializers_schedule.BaselineCompareRowSerializer`. */
export interface BaselineCompareRow {
  node_id: UUID | null;
  node_code: string;
  node_name: string;
  baseline_start: ISODate | null;
  baseline_end: ISODate | null;
  current_start: ISODate | null;
  current_end: ISODate | null;
  start_variance_days: number;
  finish_variance_days: number;
  /** `on_track` | `delayed` | `ahead` | `removed` | `added` (аз service). */
  status: string;
}

/** `serializers_schedule.BaselineCompareSummarySerializer`. */
export interface BaselineCompareSummary {
  total: number;
  on_track: number;
  delayed: number;
  ahead: number;
  removed: number;
  added: number;
  max_finish_slip_days: number;
}

/** `serializers_schedule.BaselineCompareResponseSerializer`. */
export interface BaselineCompareResponse {
  baseline_id: UUID;
  baseline_name: string;
  captured_at: ISODateTime;
  is_active: boolean;
  summary: BaselineCompareSummary;
  rows: BaselineCompareRow[];
}

// --- Critical path -----------------------------------------------------------
/** `serializers_schedule.CriticalPathNodeSerializer`. */
export interface CriticalPathNode {
  node_id: UUID;
  code: string;
  name: string;
  duration_days: number;
  early_start: ISODate;
  early_finish: ISODate;
  late_start: ISODate;
  late_finish: ISODate;
  total_float_days: number;
  is_critical: boolean;
  is_near_critical: boolean;
  is_blocked: boolean;
  blocked_by: UUID[];
  deadline: ISODate | null;
  is_late: boolean;
  days_late: number;
}

/** `serializers_schedule.CriticalPathResponseSerializer`. */
export interface CriticalPathResponse {
  project_start: ISODate | null;
  project_finish: ISODate | null;
  critical_path: UUID[];
  nodes: CriticalPathNode[];
}

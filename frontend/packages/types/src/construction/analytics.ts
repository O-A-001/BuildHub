// Типҳои dashboard, analytics ва timeline-и сохтмон (Phase 5.9).
//
// САРЧАШМА: `backend/apps/construction/serializers_analytics.py` +
// `views_analytics.py` (`ANALYTICS_URLPATTERNS`) + `services_analytics.py`
// (`TIMELINE_ENTITY_TYPES`).
//
// *** ЧАРО ҲАМАИ РАҚАМҲОИ ҲИСОБШУДА САТРАНД ***
// Фоиз, ҳисса, соат ва рӯз дар қабати service `Decimal` мебошанд ва ҳамон
// қарордоди `COERCE_DECIMAL_TO_STRING` онҳоро ба САТР табдил медиҳад (дар
// схема `CharField`). Шумораҳои оддӣ (`total`, `open`, …) бошад `IntegerField`
// мемонанд. Фарқи ин ду дар ҳар тип ҳифз шудааст: `parseFloat` дар ҷои
// нодуруст ҳисоби dashboard-ро ноаён вайрон мекард.
//
// *** ЧАРО ДАВРАИ ПЕШФАРЗ НЕСТ ***
// Ҳамаи майдонҳои филтр ихтиёрианд ва `date_from`/`date_to` пешфарз НАДОРАНД:
// дар сохтмон нисфи маълумот дар ОЯНДА аст ва тирезаи пешфарз нақшаро пинҳон
// мекард (ниг. docstring-и `services_analytics`).

import type { ConstructionHistoryCore, DecimalString, ISODate, ISODateTime, UUID } from "./common";

// =============================================================================
// Филтрҳо
// =============================================================================
/**
 * `serializers_analytics.ConstructionAnalyticsQuerySerializer` — query-string.
 *
 * `type` аст, на `interface`: `buildQuery` index signature-и ноошкорро танҳо
 * ба alias-и типи объект медиҳад (ҳамон қарордоди `ConstructionListParams`).
 *
 * `status`/`severity` бар зидди ИТТИҲОДИ луғатҳои ҳашт домен санҷида мешаванд
 * ва хатои имло 400 мегирад — барои ҳамин `string` аст, на union: рӯйхат аз
 * шаш домен ҷамъ мешавад ва такрори он дар frontend дар ҳар релиз кӯҳна мешуд.
 */
export type ConstructionAnalyticsQuery = {
  date_from?: ISODate;
  date_to?: ISODate;
  project?: UUID;
  building?: UUID;
  phase?: UUID;
  work_package?: UUID;
  manager?: UUID;
  status?: string;
  severity?: string;
};

/** `serializers_analytics.ConstructionTimelineQuerySerializer` — ҳамонҳо + объект. */
export type ConstructionTimelineQuery = ConstructionAnalyticsQuery & {
  entity_type?: ConstructionTimelineEntityType;
  entity_id?: UUID;
  page?: number;
  page_size?: number;
};

/**
 * `serializers_analytics.AnalyticsFiltersSerializer` — ЭХОи филтрҳои амалкунанда.
 *
 * *** ДАРСИ PHASE 4.5 ДАР ЯК ҶУМЛА ***
 * Ин майдон вариантҳои ИНТИХОБ нест — он маҳз он чизест, ки сервер ТАТБИҚ
 * кард. Дар Phase 4.5 frontend ҳамин ном (`filters`)-ро ҳамчун рӯйхати
 * вариантҳо мехонд ва саҳифа холӣ мемонд. Барои ҳамин ном ин ҷо ошкоро
 * `AnalyticsAppliedFilters` аст, на `AnalyticsFilters`.
 */
export interface AnalyticsAppliedFilters {
  project: string | null;
  building: string | null;
  phase: string | null;
  work_package: string | null;
  manager: string | null;
  status: string | null;
  severity: string | null;
}

/** `serializers_analytics._EnvelopeSerializer` — сарлавҳаи ҳар ҷавоби analytics. */
export interface ConstructionAnalyticsEnvelope {
  date_from: ISODate | null;
  date_to: ISODate | null;
  generated_at: ISODateTime;
  filters: AnalyticsAppliedFilters;
}

// =============================================================================
// SUMMARY — `GET /construction/analytics/summary/`
// =============================================================================
/** `serializers_analytics.SummaryProgressSerializer`. */
export interface ConstructionSummaryProgress {
  projects: number;
  planned: DecimalString;
  actual: DecimalString;
  variance: DecimalString;
  at_risk_projects: number;
}

/** `serializers_analytics.SummaryScheduleSerializer`. */
export interface ConstructionSummarySchedule {
  milestones_total: number;
  achieved: number;
  missed: number;
  at_risk: number;
  completion_rate: DecimalString;
}

/** `serializers_analytics.SummaryTasksSerializer`. */
export interface ConstructionSummaryTasks {
  total: number;
  open: number;
  overdue: number;
  blocked: number;
  completed: number;
  completion_rate: DecimalString;
}

/** `serializers_analytics.SummaryDailyReportsSerializer`. */
export interface ConstructionSummaryDailyReports {
  total: number;
  submitted: number;
  approved: number;
  draft: number;
}

/** `serializers_analytics.SummaryInspectionsSerializer`. */
export interface ConstructionSummaryInspections {
  total: number;
  passed: number;
  failed: number;
  pass_rate: DecimalString;
}

/** `serializers_analytics.SummaryDefectsSerializer`. */
export interface ConstructionSummaryDefects {
  total: number;
  open: number;
  overdue: number;
  critical_open: number;
}

/** `serializers_analytics.SummaryDocumentsSerializer`. */
export interface ConstructionSummaryDocuments {
  total: number;
  pending_review: number;
  superseded: number;
  unacknowledged: number;
  expired_certificates: number;
  expiring_certificates: number;
}

/**
 * `serializers_analytics.ConstructionSummarySerializer`.
 *
 * ЯГОНА endpoint-и КЭШШАВАНДА; `cached` ошкоро мегӯяд, ки рақамҳо аз кэш
 * омадаанд — UI метавонад тугмаи «навсозӣ» нишон диҳад.
 */
export interface ConstructionSummary extends ConstructionAnalyticsEnvelope {
  cached: boolean;
  progress: ConstructionSummaryProgress;
  schedule: ConstructionSummarySchedule;
  tasks: ConstructionSummaryTasks;
  daily_reports: ConstructionSummaryDailyReports;
  inspections: ConstructionSummaryInspections;
  defects: ConstructionSummaryDefects;
  documents: ConstructionSummaryDocuments;
}

// =============================================================================
// PROGRESS — `GET /construction/analytics/progress/`
// =============================================================================
/** `serializers_analytics.ProgressTrendPointSerializer`. */
export interface ProgressTrendPoint {
  date: ISODate;
  planned: DecimalString;
  actual: DecimalString;
  variance: DecimalString;
  projects: number;
}

/** `serializers_analytics.ProgressByPhaseSerializer`. */
export interface ProgressByPhase {
  node_id: UUID;
  code: string;
  name: string;
  planned: DecimalString;
  actual: DecimalString;
  variance: DecimalString;
}

/** `serializers_analytics.ProgressByBuildingSerializer`. */
export interface ProgressByBuilding {
  building_id: UUID;
  node_count: number;
  planned: DecimalString;
  actual: DecimalString;
  variance: DecimalString;
}

/** `serializers_analytics.ConstructionProgressAnalyticsSerializer`. */
export interface ConstructionProgressAnalytics extends ConstructionAnalyticsEnvelope {
  projects: number;
  planned: DecimalString;
  actual: DecimalString;
  variance: DecimalString;
  average_delay_days: DecimalString;
  at_risk_projects: number;
  /** Лоиҳаҳое, ки эълони пешрафташон кӯҳна шудааст (`stale_progress_days`). */
  stale_projects: number;
  trend: ProgressTrendPoint[];
  by_phase: ProgressByPhase[];
  by_building: ProgressByBuilding[];
}

// =============================================================================
// SCHEDULE — `GET /construction/analytics/schedule/`
// =============================================================================
/**
 * `serializers_analytics.ScheduleEntryMetricsSerializer`.
 *
 * `average_*` метавонанд `null` бошанд — ҳисоби миёна бе сатр маъно надорад ва
 * `0` дурӯғ мебуд.
 */
export interface ScheduleEntryMetrics {
  total: number;
  not_started: number;
  in_progress: number;
  completed: number;
  on_time: number;
  finished_late: number;
  overdue: number;
  /** Мӯҳлат нагузашт, вале пешгӯӣ лағжид — ҳушдор, на нақз. */
  at_risk: number;
  on_time_rate: DecimalString;
  average_finish_delay_days: DecimalString | null;
  average_overdue_days: DecimalString | null;
  average_delay_days: DecimalString | null;
}

/** `serializers_analytics.ScheduleMilestoneMetricsSerializer`. */
export interface ScheduleMilestoneMetrics {
  total: number;
  planned: number;
  at_risk: number;
  achieved: number;
  missed: number;
  cancelled: number;
  critical_open: number;
  completion_rate: DecimalString;
  on_time_rate: DecimalString;
  average_delay_days: DecimalString | null;
}

/** `serializers_analytics.ConstructionScheduleAnalyticsSerializer`. */
export interface ConstructionScheduleAnalytics extends ConstructionAnalyticsEnvelope {
  entries: ScheduleEntryMetrics;
  milestones: ScheduleMilestoneMetrics;
}

// =============================================================================
// TASKS — `GET /construction/analytics/tasks/`
// =============================================================================
/** `serializers_analytics.TaskStatusBreakdownSerializer` — ҳамаи нӯҳ ҳолат. */
export interface TaskStatusBreakdown {
  draft: number;
  planned: number;
  ready: number;
  in_progress: number;
  blocked: number;
  on_hold: number;
  completed: number;
  verified: number;
  cancelled: number;
}

/** `serializers_analytics.ConstructionTaskAnalyticsSerializer`. */
export interface ConstructionTaskAnalytics extends ConstructionAnalyticsEnvelope {
  total: number;
  by_status: TaskStatusBreakdown;
  /** `overdue`/`blocked` snapshot-и ҲОЗИРАанд, на метрикаи давра. */
  open: number;
  overdue: number;
  blocked: number;
  unassigned: number;
  completion_rate: DecimalString;
  average_open_progress: DecimalString;
  average_verification_hours: DecimalString | null;
  created_in_period: number;
  completed_in_period: number;
  verified_total: number;
}

// =============================================================================
// DAILY REPORTS — `GET /construction/analytics/daily-reports/`
// =============================================================================
/** `serializers_analytics.DailyReportStatusBreakdownSerializer`. */
export interface DailyReportStatusBreakdown {
  draft: number;
  submitted: number;
  approved: number;
  rejected: number;
  reopened: number;
}

/** `serializers_analytics.DailyReportMissingProjectSerializer`. */
export interface DailyReportMissingProject {
  project_id: UUID;
  expected_days: number;
  reported_days: number;
  missing_days: number;
}

/** `serializers_analytics.ConstructionDailyReportAnalyticsSerializer`. */
export interface ConstructionDailyReportAnalytics extends ConstructionAnalyticsEnvelope {
  total: number;
  by_status: DailyReportStatusBreakdown;
  submitted: number;
  approved: number;
  submission_rate: DecimalString;
  approval_rate: DecimalString;
  average_approval_hours: DecimalString | null;
  /** Аз сарлавҳаи ҳисобот (`worker_count`). */
  worker_count_reported: number;
  /** Аз сатрҳои қувваи корӣ — метавонад аз боло фарқ кунад. */
  worker_count_detailed: number;
  worker_hours: DecimalString;
  equipment_entries: number;
  equipment_hours: DecimalString;
  equipment_downtime_hours: DecimalString;
  issues_total: number;
  issues_unresolved: number;
  issues_critical: number;
  missing_window_from: ISODate;
  missing_window_to: ISODate;
  expected_report_days: number;
  reported_days: number;
  missing_days: number;
  /** Танҳо лоиҳаҳои `daily_report_required` ба ин рӯйхат меафтанд. */
  missing_by_project: DailyReportMissingProject[];
}

// =============================================================================
// INSPECTIONS — `GET /construction/analytics/inspections/`
// =============================================================================
/** `serializers_analytics.InspectionStatusBreakdownSerializer`. */
export interface InspectionStatusBreakdown {
  draft: number;
  scheduled: number;
  in_progress: number;
  passed: number;
  failed: number;
  conditional: number;
  cancelled: number;
}

/** `serializers_analytics.CertificateMetricsSerializer` — дар ДУ ҷавоб истифода мешавад. */
export interface CertificateMetrics {
  total: number;
  draft: number;
  issued: number;
  revoked: number;
  expired: number;
  expiring_soon: number;
}

/** `serializers_analytics.ConstructionInspectionAnalyticsSerializer`. */
export interface ConstructionInspectionAnalytics extends ConstructionAnalyticsEnvelope {
  total: number;
  by_status: InspectionStatusBreakdown;
  /** Махраҷи `pass_rate` — танҳо санҷишҳои дорои НАТИҶАи ҳақиқӣ. */
  decided: number;
  pass_rate: DecimalString;
  fail_rate: DecimalString;
  conditional_rate: DecimalString;
  repeat_count: number;
  repeat_rate: DecimalString;
  average_reopened: DecimalString;
  overdue_conditions: number;
  average_duration_hours: DecimalString | null;
  items_checked: number;
  items_failed: number;
  item_fail_rate: DecimalString;
  critical_failures: number;
  inspections_with_critical_failure: number;
  corrective_actions_required: number;
  certificates: CertificateMetrics;
}

// =============================================================================
// DEFECTS — `GET /construction/analytics/defects/`
// =============================================================================
/**
 * `serializers_analytics.DefectStatusBreakdownSerializer`.
 *
 * ДИҚҚАТ: ин ҷо ЧОР ҳолат аст, на нӯҳ — танҳо ҳолатҳои БАСТА. Ҳолатҳои
 * кушода дар `open` ҷамъ мешаванд.
 */
export interface DefectStatusBreakdown {
  resolved: number;
  verified: number;
  rejected: number;
  cancelled: number;
}

/** `serializers_analytics.DefectSeverityBreakdownSerializer`. */
export interface DefectSeverityBreakdown {
  low: number;
  medium: number;
  high: number;
  critical: number;
}

/** `serializers_analytics.DefectCategoryRowSerializer`. */
export interface DefectCategoryRow {
  code: string;
  name: string;
  total: number;
  open: number;
  critical: number;
}

/**
 * `serializers_analytics.DefectLocationRowSerializer`.
 *
 * Ном қасдан `location_label` аст, на `label` — ниг. шарҳи serializer.
 */
export interface DefectLocationRow {
  location_id: UUID;
  location_label: string;
  kind: string;
  total: number;
  open: number;
}

/** `serializers_analytics.ConstructionDefectAnalyticsSerializer`. */
export interface ConstructionDefectAnalytics extends ConstructionAnalyticsEnvelope {
  total: number;
  open: number;
  closed: number;
  overdue: number;
  critical_open: number;
  unassigned: number;
  by_status: DefectStatusBreakdown;
  by_severity: DefectSeverityBreakdown;
  reopened_count: number;
  reopen_rate: DecimalString;
  average_resolution_hours: DecimalString | null;
  average_verification_hours: DecimalString | null;
  by_category: DefectCategoryRow[];
  by_location: DefectLocationRow[];
}

// =============================================================================
// DOCUMENTS — `GET /construction/analytics/documents/`
// =============================================================================
/** `serializers_analytics.DocumentStatusBreakdownSerializer`. */
export interface DocumentStatusBreakdown {
  draft: number;
  under_review: number;
  approved: number;
  rejected: number;
  issued: number;
  superseded: number;
  archived: number;
}

/** `serializers_analytics.DocumentApprovalMetricsSerializer`. */
export interface DocumentApprovalMetrics {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  average_decision_hours: DecimalString | null;
}

/** `serializers_analytics.DocumentDistributionMetricsSerializer`. */
export interface DocumentDistributionMetrics {
  total: number;
  issued: number;
  acknowledged: number;
  unacknowledged: number;
  overdue_acknowledgement: number;
  acknowledgement_rate: DecimalString;
  average_acknowledgement_hours: DecimalString | null;
}

/** `serializers_analytics.ConstructionDocumentAnalyticsSerializer`. */
export interface ConstructionDocumentAnalytics extends ConstructionAnalyticsEnvelope {
  total: number;
  by_status: DocumentStatusBreakdown;
  pending_review: number;
  superseded: number;
  without_revision: number;
  approvals: DocumentApprovalMetrics;
  distributions: DocumentDistributionMetrics;
  certificates: CertificateMetrics;
}

// =============================================================================
// TIMELINE — `GET /construction/timeline/`
// =============================================================================
/**
 * `services_analytics.TIMELINE_ENTITY_TYPES` — АЙНАН ҳамон тартиб.
 *
 * Ин луғати `entity_type`-и ҷадвали ЯГОНАИ `ConstructionStatusHistory` аст.
 * Қимати берун аз рӯйхат 400 мегирад (`_one_of`), бинобар ин union танг аст.
 */
export const CONSTRUCTION_TIMELINE_ENTITY_TYPES = [
  "construction_baseline",
  "construction_defect",
  "construction_dependency",
  "construction_document",
  "construction_document_revision",
  "construction_inspection",
  "construction_inspection_evidence",
  "construction_inspection_template",
  "construction_milestone",
  "construction_quality_certificate",
  "construction_schedule",
  "construction_schedule_entry",
  "construction_task",
  "construction_transmittal",
  "construction_wbs_node",
  "daily_report",
  "progress_evidence",
  "progress_measurement",
  "progress_update",
] as const;
export type ConstructionTimelineEntityType =
  (typeof CONSTRUCTION_TIMELINE_ENTITY_TYPES)[number];

/**
 * `serializers_analytics.ConstructionTimelineEventSerializer`.
 *
 * Ҷавоб САҲИФАБАНДӢ мешавад (`Paginated<ConstructionTimelineEvent>`): таърихи
 * як лоиҳа даҳҳо ҳазор сатр дорад.
 */
export interface ConstructionTimelineEvent extends ConstructionHistoryCore {
  id: UUID;
  entity_type: ConstructionTimelineEntityType;
  entity_id: UUID;
  project: UUID | null;
  changed_by_name: string;
}

// =============================================================================
// Таърихи ЯК объект (`.../history/`) — фарқ аз timeline-и ягона
// =============================================================================
/**
 * Домен-ҳое, ки amali `history/`-и ХУДРО доранд.
 *
 * Ин бо `CONSTRUCTION_TIMELINE_ENTITY_TYPES` ЯК ХЕЛ НЕСТ: ҷадвали таърих
 * рӯйдодҳои ҳамаи навъҳоро нигоҳ медорад, вале роҳи оммавии «таърихи ҳамин
 * объект» танҳо дар панҷ домен вуҷуд дорад:
 *   task         -> `GET /construction/tasks/{id}/history/`        (саҳифабандӣ ДОРАД)
 *   daily_report -> `GET /construction/daily-reports/{id}/history/`
 *   inspection   -> `GET /construction/inspections/{id}/history/`
 *   defect       -> `GET /construction/defects/{id}/history/`
 *   document     -> `GET /construction/documents/{id}/history/`
 * Илова кардани домени бе чунин роҳ маънои сохтани роҳи МАВҶУДНАБУДА мебуд —
 * маҳз ҳамон хатогии Phase 4.5.
 */
export const CONSTRUCTION_TIMELINE_SOURCES = [
  "task",
  "daily_report",
  "inspection",
  "defect",
  "document",
] as const;
export type ConstructionTimelineSource = (typeof CONSTRUCTION_TIMELINE_SOURCES)[number];

/**
 * Сатри `.../history/` — ҷамъи ҲАМАИ шаклҳои таърихи домен.
 *
 * Майдонҳои `?` дар ҳама сарчашмаҳо нестанд:
 *   - `id` дар ҷавоби `inspections/{id}/history/` НЕСТ (view бе serializer);
 *   - `changed_by_name` танҳо дар вазифа ва нуқс ҳаст;
 *   - `entity_type`/`entity_id` дар ҳисоботи рӯзона ва санҷиш НЕСТанд;
 *   - `project` танҳо дар нуқс ҳаст.
 * Барои timeline-и ЯГОНА (`/construction/timeline/`) типи мукаммали
 * `ConstructionTimelineEvent` ҳаст — он ҳамаи ин майдонҳоро ҲАМЕША дорад.
 */
export interface ConstructionTimelineEntry extends ConstructionHistoryCore {
  id?: UUID;
  entity_type?: string;
  entity_id?: UUID;
  project?: UUID | null;
  changed_by_name?: string;
}

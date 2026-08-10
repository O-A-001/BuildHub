// Analytics ва ҳисоботҳои содиротии workforce (Phase 8.9).
//
// Сарчашма: `apps/workforce/services_analytics.py` (шакли ҷавоб),
// `apps/workforce/views_analytics.py` (роҳҳои собит + serializer-и схема),
// `apps/workforce/views_reports.py` ва `services_reports.py`.
//
// *** ЧАРО ҲАР ҶАВОБ «ENVELOPE» ДОРАД ***
// `date_from`/`date_to`/`generated_at`/`filters` дар ҲАР ҷавоб такрор
// мешаванд — рақам бе тиреза ва лаҳзаи ҳисоб исботнопазир аст.
//
// *** ҲЕҶ РЕЙТИНГИ ФАРДӢ ***
// `productivity` ТАНҲО сатҳи лоиҳа дорад (қарори §80) — рейтинги инфиродии
// корманд қасдан вуҷуд надорад ва UI онро насозад.

import type { ISODate, ISODateTime, UUID } from "./common";
import type { AttendanceStatus } from "./attendance";
import type { CertificationStatus } from "./qualification";
import type { ContractorStatus } from "./org";
import type { EmploymentType, WorkerStatus } from "./worker";
import type { LeaveKind } from "./time";

// --- Envelope ва филтрҳо ------------------------------------------------------

/** `WorkforceAnalyticsQuerySerializer` — ҳамаашон ихтиёрӣ; `date` танҳо барои attendance. */
export type WorkforceAnalyticsQuery = {
  date_from?: ISODate;
  date_to?: ISODate;
  project?: UUID;
  date?: ISODate;
};

/** Бозтоби филтрҳо — UI фаҳмиши серверро мебинад. */
export interface WorkforceAnalyticsFilters {
  project: string | null;
}

/** `_envelope` — сарлавҳаи ҳар ҷавоби analytics. */
export interface WorkforceAnalyticsEnvelope {
  date_from: ISODate | null;
  date_to: ISODate | null;
  generated_at: ISODateTime;
  filters: WorkforceAnalyticsFilters;
}

/** Тирезаи ҳисобҳои соатӣ (пешфарз 30 рӯзи охир). */
export interface WorkforceAnalyticsWindow {
  date_from: ISODate;
  date_to: ISODate;
}

// --- 1. Ҷамъбаст --------------------------------------------------------------

/** Буриши шумор аз рӯи навъи шуғл (танҳо кормандони ФАЪОЛ). */
export interface WorkforceEmploymentTypeRow {
  employment_type: EmploymentType;
  count: number;
}

/**
 * `GET workforce/analytics/summary/` — ЯГОНА ҷавоби КЭШШАВАНДА.
 *
 * `cached` ошкоро мегӯяд, ки рақамҳо аз кэш омадаанд (кӯҳнагии ҳадди аксар =
 * TTL-и муштараки Phase 5).
 */
export interface WorkforceSummaryAnalytics extends WorkforceAnalyticsEnvelope {
  cached: boolean;
  active_workers: number;
  workers_by_status: Partial<Record<WorkerStatus, number>>;
  workers_by_employment_type: WorkforceEmploymentTypeRow[];
  active_teams: number;
  active_contractors: number;
  /** Сабтҳои кушода (check-in ҳаст, check-out нест) — ҳамон таърифи presence. */
  on_site_now: number;
}

// --- 2. Ҳозирии рӯз -----------------------------------------------------------

/** `GET workforce/analytics/attendance/?date=` — тасвири ЯК рӯз. */
export interface WorkforceAttendanceAnalytics extends WorkforceAnalyticsEnvelope {
  date: ISODate;
  /** Аз бастҳои нақшавӣ (кормандони фарқкунанда, cancelled истисно). */
  scheduled: number;
  /** present + late + partial + missing_checkout. */
  present: number;
  late: number;
  absent: number;
  /** on_leave + sick. */
  on_leave: number;
  excused: number;
  missing_checkout: number;
  by_status: Partial<Record<AttendanceStatus, number>>;
}

// --- 3. Соатҳо ----------------------------------------------------------------

/** Сатри лоиҳа дар буриши соатҳои attendance. */
export interface WorkforceHoursProjectRow {
  project_id: UUID;
  project_code: string;
  project_name: string;
  worked_minutes: number;
  overtime_minutes: number;
}

/** Сатри касб дар буриши соатҳои attendance (`trade_id=null` = бе касб). */
export interface WorkforceHoursTradeRow {
  trade_id: UUID | null;
  trade_code: string;
  worked_minutes: number;
  overtime_minutes: number;
}

/** Сатри лоиҳа дар буриши соатҳои timesheet (расмӣ: approved/locked). */
export interface WorkforceTimesheetHoursProjectRow {
  project_id: UUID;
  project_code: string;
  project_name: string;
  regular_minutes: number;
  overtime_minutes: number;
}

/** Блоки attendance-и ҷавоби hours. */
export interface WorkforceHoursAttendanceBlock {
  worked_minutes: number;
  overtime_minutes: number;
  by_project: WorkforceHoursProjectRow[];
  by_trade: WorkforceHoursTradeRow[];
}

/** Блоки timesheets-и ҷавоби hours. */
export interface WorkforceHoursTimesheetBlock {
  regular_minutes: number;
  overtime_minutes: number;
  by_project: WorkforceTimesheetHoursProjectRow[];
}

/**
 * `GET workforce/analytics/hours/` — дақиқаҳои оддӣ/изофа.
 *
 * Attendance ва timesheets ду манбаи ҶУДОянд — ҲЕҶ ГОҲ ҷамъ накунед
 * (ҳисоби дукарата мешавад).
 */
export interface WorkforceHoursAnalytics extends WorkforceAnalyticsEnvelope {
  window: WorkforceAnalyticsWindow;
  attendance: WorkforceHoursAttendanceBlock;
  timesheets: WorkforceHoursTimesheetBlock;
}

// --- 4. Лоиҳаҳо ---------------------------------------------------------------

/** Сатри лоиҳа: roster (таъиноти фаъол), ҳозирии имрӯз, соатҳои тиреза. */
export interface WorkforceProjectRow {
  project_id: UUID;
  project_code: string;
  project_name: string;
  roster: number;
  present_today: number;
  worked_minutes: number;
  overtime_minutes: number;
}

/** `GET workforce/analytics/projects/`. */
export interface WorkforceProjectsAnalytics extends WorkforceAnalyticsEnvelope {
  window: WorkforceAnalyticsWindow;
  projects: WorkforceProjectRow[];
}

// --- 5. Касбҳо ----------------------------------------------------------------

/** Сатри касб; `trade_id=null` = кормандони бе касби асосӣ. */
export interface WorkforceTradeRow {
  trade_id: UUID | null;
  code: string;
  name: string;
  active_workers: number;
  active_assignments: number;
}

/** `GET workforce/analytics/trades/`. */
export interface WorkforceTradesAnalytics extends WorkforceAnalyticsEnvelope {
  trades: WorkforceTradeRow[];
}

// --- 6. Пудратчиён ------------------------------------------------------------

/** Сатри пудратчӣ: ҳайати фаъол ва ҳозирии имрӯз. */
export interface WorkforceContractorRow {
  contractor_id: UUID;
  code: string;
  name: string;
  status: ContractorStatus;
  /** Пайвандҳои ФАЪОЛ (ended_at NULL). */
  workers: number;
  present_today: number;
}

/** `GET workforce/analytics/contractors/`. */
export interface WorkforceContractorsAnalytics extends WorkforceAnalyticsEnvelope {
  contractors: WorkforceContractorRow[];
}

// --- 7. Мутобиқат -------------------------------------------------------------

/** Ҷамъбасти сертификатҳо аз рӯи статуси деривативӣ. */
export interface WorkforceCertificationCompliance {
  total: number;
  by_status: Partial<Record<CertificationStatus, number>>;
}

/** Ҷамъбасти ҳуҷҷатҳои корманд (танҳо агар 8.8 дастрас бошад). */
export interface WorkforceDocumentCompliance {
  total: number;
  expired: number;
  expiring: number;
  valid: number;
}

/** `GET workforce/analytics/compliance/`. */
export interface WorkforceComplianceAnalytics extends WorkforceAnalyticsEnvelope {
  certifications: WorkforceCertificationCompliance;
  documents_available: boolean;
  documents: WorkforceDocumentCompliance | null;
}

// --- 8. Маҳсулнокӣ (танҳо сатҳи лоиҳа) ----------------------------------------

/**
 * Сатри маҳсулнокии лоиҳа.
 *
 * `labor_minutes_per_unit` САТРИ Decimal аст (дақиқа/воҳид) ва танҳо вақте
 * ҳисоб мешавад, ки ҲАМАИ ченкуниҳои тиреза ЯК воҳид дошта бошанд; воҳидҳои
 * омехта -> `null` + `labor_minutes_per_unit_reason="mixed_units"`.
 */
export interface WorkforceProductivityRow {
  project_id: UUID;
  project_code: string;
  project_name: string;
  worked_minutes: number;
  overtime_minutes: number;
  unit: string | null;
  /** Сатри Decimal — на number. */
  completed_quantity: string | null;
  /** Сатри Decimal — на number. */
  labor_minutes_per_unit: string | null;
  labor_minutes_per_unit_reason?: string;
}

/** `GET workforce/analytics/productivity/` — ҲЕҶ рейтинги фардӣ. */
export interface WorkforceProductivityAnalytics extends WorkforceAnalyticsEnvelope {
  window: WorkforceAnalyticsWindow;
  projects: WorkforceProductivityRow[];
}

// --- 9. Рухсатӣ ---------------------------------------------------------------

/** Буриши рухсатиҳои фаъол/пешистода аз рӯи навъ. */
export interface WorkforceLeaveKindRow {
  kind: LeaveKind | "";
  count: number;
}

/** `GET workforce/analytics/leave/` — `pending` рӯйхати кории тасдиқкунанда. */
export interface WorkforceLeaveAnalytics extends WorkforceAnalyticsEnvelope {
  active: number;
  upcoming: number;
  pending: number;
  by_kind: WorkforceLeaveKindRow[];
}

// --- Ҳисоботҳои содиротӣ ------------------------------------------------------

/** `services_reports.FORMATS`. */
export type WorkforceReportFormat = "csv" | "xlsx";

export const WORKFORCE_REPORT_FORMATS = [
  "csv",
  "xlsx",
] as const satisfies readonly WorkforceReportFormat[];

/** `services_reports.REPORTS` — slug-ҳои каталог (ҳамон тартиб). */
export type WorkforceReportSlug =
  | "workers"
  | "project_roster"
  | "contractor_roster"
  | "attendance"
  | "timesheets"
  | "overtime"
  | "leave"
  | "certification_expiry"
  | "document_expiry"
  | "project_labor_hours";

export const WORKFORCE_REPORT_SLUGS = [
  "workers",
  "project_roster",
  "contractor_roster",
  "attendance",
  "timesheets",
  "overtime",
  "leave",
  "certification_expiry",
  "document_expiry",
  "project_labor_hours",
] as const satisfies readonly WorkforceReportSlug[];

/** `WorkforceReportCatalogItemSerializer`. */
export interface WorkforceReportCatalogItem {
  slug: WorkforceReportSlug;
  title: string;
  columns: string[];
}

/** Ҷавоби `GET workforce/reports/`. */
export interface WorkforceReportCatalog {
  reports: WorkforceReportCatalogItem[];
  formats: WorkforceReportFormat[];
}

/**
 * `WorkforceReportQuerySerializer` — филтрҳои analytics + формат.
 *
 * Боркашӣ иҷозати ҶУДО мехоҳад (`workforce.export`); PII дар файл танҳо бо
 * `workforce.view_sensitive` — вагарна маск.
 */
export type WorkforceReportQuery = {
  format?: WorkforceReportFormat;
  date_from?: ISODate;
  date_to?: ISODate;
  project?: UUID;
};

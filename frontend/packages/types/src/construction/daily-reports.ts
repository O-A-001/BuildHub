// Типҳои ҳисоботи рӯзонаи объект (Phase 5.4).
//
// САРЧАШМА: `backend/apps/construction/serializers_daily.py` + `models_daily.py`.
//
// *** ҚОИДАИ КОЛЛЕКСИЯҲО (муҳим барои форма) ***
// Ҳар коллексия (`work_entries`, `worker_entries`, …) дар навсозӣ рафтори
// replace-all дорад, вале калиди НАБУДА маънои «даст нарасон»-ро дорад ва
// калиди бо рӯйхати ХОЛӢ маънои «ҳамаро тоза кун». Барои ҳамин ҳамаи онҳо дар
// баданҳои навишт `?` мебошанд — фиристодани `[]` ба ҷои надодан сатрҳоро
// НЕСТ мекунад.

import type {
  ConstructionListParams,
  ConstructionPresignedUpload,
  ConstructionVersionBody,
  DecimalString,
  ISODate,
  ISODateTime,
  UUID,
} from "./common";

// --- Enum-ҳо (аз `models_daily.py`) ------------------------------------------
/** `DailyReportStatus`. */
export const DAILY_REPORT_STATUSES = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "reopened",
] as const;
export type DailyReportStatus = (typeof DAILY_REPORT_STATUSES)[number];

/** `DailyReportShift`. */
export const DAILY_REPORT_SHIFTS = ["day", "night", "full"] as const;
export type DailyReportShift = (typeof DAILY_REPORT_SHIFTS)[number];

/** `WeatherCondition`. */
export const DAILY_REPORT_WEATHER_CONDITIONS = [
  "clear",
  "cloudy",
  "overcast",
  "rain",
  "heavy_rain",
  "snow",
  "wind",
  "fog",
  "storm",
  "unknown",
] as const;
export type WeatherCondition = (typeof DAILY_REPORT_WEATHER_CONDITIONS)[number];

/** `WeatherSource` — `provider` маънои «аз хидмати обу ҳаво». */
export const DAILY_REPORT_WEATHER_SOURCES = ["manual", "provider"] as const;
export type WeatherSource = (typeof DAILY_REPORT_WEATHER_SOURCES)[number];

/** `DailyReportMaterialNote.Kind`. */
export const DAILY_REPORT_MATERIAL_KINDS = [
  "delivered",
  "consumed",
  "shortage",
  "remark",
] as const;
export type DailyReportMaterialKind = (typeof DAILY_REPORT_MATERIAL_KINDS)[number];

/** `DailyReportIssue.Severity`. */
export const DAILY_REPORT_ISSUE_SEVERITIES = ["low", "medium", "high", "critical"] as const;
export type DailyReportIssueSeverity = (typeof DAILY_REPORT_ISSUE_SEVERITIES)[number];

/** `DailyReportAttachment.Kind`. */
export const DAILY_REPORT_ATTACHMENT_KINDS = ["photo", "document", "other"] as const;
export type DailyReportAttachmentKind = (typeof DAILY_REPORT_ATTACHMENT_KINDS)[number];

// --- Сатрҳо: намоиш ----------------------------------------------------------
/** `serializers_daily.DailyReportWorkEntrySerializer`. */
export interface DailyReportWorkEntry {
  id: UUID;
  wbs_node: UUID | null;
  location: UUID | null;
  description: string;
  quantity: DecimalString | null;
  unit_of_measure: string;
  sort_order: number;
}

/** `serializers_daily.DailyReportWorkerEntrySerializer`. */
export interface DailyReportWorkerEntry {
  id: UUID;
  trade: string;
  contractor_label: string;
  count: number;
  /** Соати ЯК нафар (ниг. модел), на ҷамъи бригада. */
  hours: DecimalString;
  /** `count * hours` — аз модел ҳисоб мешавад. */
  man_hours: DecimalString;
  sort_order: number;
}

/** `serializers_daily.DailyReportEquipmentEntrySerializer`. */
export interface DailyReportEquipmentEntry {
  id: UUID;
  label: string;
  hours_used: DecimalString;
  downtime_hours: DecimalString;
  notes: string;
  sort_order: number;
}

/** `serializers_daily.DailyReportMaterialNoteSerializer` — ҳаракати анбор НАМЕСОЗАД. */
export interface DailyReportMaterialNote {
  id: UUID;
  kind: DailyReportMaterialKind;
  material_label: string;
  quantity: DecimalString | null;
  unit_of_measure: string;
  note: string;
  sort_order: number;
}

/** `serializers_daily.DailyReportIssueSerializer`. */
export interface DailyReportIssue {
  id: UUID;
  severity: DailyReportIssueSeverity;
  description: string;
  resolved: boolean;
  /** Вақти СЕРВЕР — аз клиент қабул намешавад. */
  resolved_at: ISODateTime | null;
  sort_order: number;
}

/** `serializers_daily.DailyReportAttachmentSerializer` — БЕ `object_key`/`bucket`. */
export interface DailyReportAttachment {
  id: UUID;
  report: UUID;
  /** Замима метавонад ба як монеаи мушаххас пайваст бошад. */
  issue: UUID | null;
  kind: DailyReportAttachmentKind;
  caption: string;
  file: UUID;
  original_filename: string;
  content_type: string;
  size: number;
  file_status: string;
  created_at: ISODateTime;
  row_version: number;
}

// --- Сатрҳо: навишт ----------------------------------------------------------
/**
 * `serializers_daily.WorkEntryWriteSerializer`.
 *
 * Ҳадди ақал ЯКЕ аз `wbs_node`/`location` ҳатмист (санҷиши `validate`), ва
 * барои `quantity` воҳиди ченак ҳатмист.
 */
export interface DailyReportWorkEntryWriteBody {
  wbs_node?: UUID | null;
  location?: UUID | null;
  description: string;
  quantity?: DecimalString | null;
  unit_of_measure?: string;
  sort_order?: number;
}

/** `serializers_daily.WorkerEntryWriteSerializer`. */
export interface DailyReportWorkerEntryWriteBody {
  trade: string;
  contractor_label?: string;
  count: number;
  /** `0 … 24` — соати ЯК нафар. */
  hours?: DecimalString;
  sort_order?: number;
}

/** `serializers_daily.EquipmentEntryWriteSerializer` — ҷамъи ҳарду ≤ 24. */
export interface DailyReportEquipmentEntryWriteBody {
  label: string;
  hours_used?: DecimalString;
  downtime_hours?: DecimalString;
  notes?: string;
  sort_order?: number;
}

/** `serializers_daily.MaterialNoteWriteSerializer`. */
export interface DailyReportMaterialNoteWriteBody {
  kind?: DailyReportMaterialKind;
  material_label: string;
  quantity?: DecimalString | null;
  unit_of_measure?: string;
  note?: string;
  sort_order?: number;
}

/**
 * `serializers_daily.IssueWriteSerializer`.
 *
 * `id` ягона майдони «ID-и сатр» дар тамоми коллексияҳост ва ин ҚАСДАН
 * истисно мебошад: ба монеа замима (сурат) истинод мекунад. Агар клиент `id`-и
 * хондашударо баргардонад, ҳамон сатр ҷойбаҷой навсозӣ мешавад ва пайванди
 * сурат нигоҳ дошта мешавад; бе он сатр аз нав сохта мешуд ва сурат бесоҳиб
 * мемонд.
 */
export interface DailyReportIssueWriteBody {
  id?: UUID;
  severity?: DailyReportIssueSeverity;
  description: string;
  resolved?: boolean;
  sort_order?: number;
}

/** Коллексияҳои сатрҳо — `serializers_daily._CollectionsMixin` (ҳадди 200 сатр). */
export interface DailyReportCollections {
  work_entries?: DailyReportWorkEntryWriteBody[];
  worker_entries?: DailyReportWorkerEntryWriteBody[];
  equipment_entries?: DailyReportEquipmentEntryWriteBody[];
  material_notes?: DailyReportMaterialNoteWriteBody[];
  issues?: DailyReportIssueWriteBody[];
}

// --- Сарлавҳа ----------------------------------------------------------------
/**
 * Як гузариши имконпазир — `services_daily.allowed_transitions_detail`.
 *
 * ДИҚҚАТ: ин ҷо `is_reopen` НЕСТ (бар хилофи `TaskAllowedTransition`). View
 * dict-и хоми service-ро бе serializer бармегардонад, бинобар ин майдонҳо
 * МАҲЗ ҳамонанд, ки дар `services_daily` сохта мешаванд.
 */
export interface DailyReportAllowedTransition {
  to_status: DailyReportStatus;
  requires_reason: boolean;
  required_permission: string;
}

/** `serializers_daily.DailySiteReportSerializer` — ҳисоботи пурра. */
export interface DailySiteReport {
  id: UUID;
  project: UUID;
  report_date: ISODate;
  shift: DailyReportShift;
  status: DailyReportStatus;
  author: UUID | null;
  supervisor: UUID | null;
  weather: WeatherCondition;
  weather_source: WeatherSource;
  temperature_c: DecimalString | null;
  site_conditions: string;
  worker_count: number;
  submitted_at: ISODateTime | null;
  approved_at: ISODateTime | null;
  reject_reason: string;
  /** Аз модел меояд — ҳисоботи супоридашуда таҳрир намешавад. */
  is_editable: boolean;
  allowed_transitions: DailyReportAllowedTransition[];
  work_entries: DailyReportWorkEntry[];
  worker_entries: DailyReportWorkerEntry[];
  equipment_entries: DailyReportEquipmentEntry[];
  material_notes: DailyReportMaterialNote[];
  issues: DailyReportIssue[];
  attachments: DailyReportAttachment[];
  created_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `serializers_daily.DailySiteReportListSerializer` — рӯйхат БЕ сатрҳо. */
export interface DailySiteReportListItem {
  id: UUID;
  project: UUID;
  report_date: ISODate;
  shift: DailyReportShift;
  status: DailyReportStatus;
  author: UUID | null;
  supervisor: UUID | null;
  weather: WeatherCondition;
  temperature_c: DecimalString | null;
  worker_count: number;
  submitted_at: ISODateTime | null;
  approved_at: ISODateTime | null;
  created_at: ISODateTime;
  row_version: number;
}

/** `serializers_daily.DailySiteReportCreateSerializer` — ҳамеша `draft`. */
export interface DailySiteReportCreateBody extends DailyReportCollections {
  project: UUID;
  report_date: ISODate;
  shift?: DailyReportShift;
  weather?: WeatherCondition;
  weather_source?: WeatherSource;
  temperature_c?: DecimalString | null;
  site_conditions?: string;
  worker_count?: number;
}

/**
 * `serializers_daily.DailySiteReportUpdateSerializer`.
 *
 * `project` ва `report_date` ин ҷо НЕСТАНД: кӯчонидани ҳисобот ба лоиҳа ё
 * санаи дигар маънои сохтани ҳуҷҷати ДИГАР аст — барои он `duplicate/` ҳаст.
 */
export interface DailySiteReportUpdateBody
  extends ConstructionVersionBody,
    DailyReportCollections {
  shift?: DailyReportShift;
  weather?: WeatherCondition;
  weather_source?: WeatherSource;
  temperature_c?: DecimalString | null;
  site_conditions?: string;
  worker_count?: number;
}

/**
 * `serializers_daily.DailyReportTransitionSerializer` —
 * `submit`/`approve`/`reject`/`reopen`.
 *
 * Ҳатмияти сабаб аз ГУЗАРИШ вобаста аст (рад ва кушодан онро талаб мекунанд)
 * ва дар `services_daily` санҷида мешавад, на дар шакли payload.
 */
export interface DailyReportTransitionBody extends ConstructionVersionBody {
  reason?: string;
}

/** `serializers_daily.DailyReportDuplicateSerializer`. */
export interface DailyReportDuplicateBody extends ConstructionVersionBody {
  report_date: ISODate;
  shift?: DailyReportShift;
}

/** `serializers_daily.DailyReportAttachmentUploadSerializer`. */
export interface DailyReportAttachmentUploadBody extends ConstructionVersionBody {
  filename: string;
  content_type: string;
  size: number;
  kind?: DailyReportAttachmentKind;
  caption?: string;
  issue?: UUID | null;
}

/**
 * `serializers_daily.DailyReportAttachmentCompleteSerializer`.
 *
 * ДИҚҚАТ: `expected_version` ин ҷо версияи ЗАМИМА аст, на ҳисобот.
 */
export interface DailyReportAttachmentCompleteBody extends ConstructionVersionBody {
  attachment: UUID;
  checksum?: string;
}

/** `serializers_daily.DailyReportAttachmentRemoveSerializer` — версияи ЗАМИМА. */
export interface DailyReportAttachmentRemoveBody extends ConstructionVersionBody {
  attachment: UUID;
}

/** `serializers_daily.DailyReportAttachmentCreatedSerializer`. */
export interface DailyReportAttachmentCreated {
  attachment: DailyReportAttachment;
  upload: ConstructionPresignedUpload;
}

/**
 * `serializers_daily.DailyReportHistorySerializer`.
 *
 * `entity_type`/`entity_id` ин ҷо НЕСТАНД — ҳисобот таърихи худро дар
 * контексти худ мехонад ва такрори онҳо ҳаҷми ҷавобро бе фоида мекашид.
 */
export interface DailyReportHistoryEntry {
  id: UUID;
  from_status: string;
  to_status: string;
  reason: string;
  changed_by: UUID | null;
  occurred_at: ISODateTime;
  metadata: Record<string, unknown>;
}

/** Филтрҳои `GET /construction/daily-reports/`. */
export type DailySiteReportFilters = ConstructionListParams & {
  project?: UUID;
  status?: DailyReportStatus;
  shift?: DailyReportShift;
  report_date?: ISODate;
  author?: UUID;
};

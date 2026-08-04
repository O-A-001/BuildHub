// Типҳои пешрафт, ченкунӣ ва далел (Phase 5.5).
//
// САРЧАШМА: `backend/apps/construction/serializers_progress.py` +
// `models_progress.py`.
//
// *** ЧАРО ҲАМАИ РАҚАМҲО САТРАНД ***
// Ченкунӣ ЛЕДЖЕР аст: `increment` ва `cumulative` ҷамъи сатрҳои қаблӣ
// мебошанд. `float` ин ҷамъро такрорнашаванда мекард (`0.1 + 0.2 !== 0.3`),
// бинобар ин backend ҳамаро ҳамчун `Decimal` мефиристад ва frontend онҳоро
// ТАНҲО намоиш медиҳад.

import type {
  ConstructionListParams,
  ConstructionVersionBody,
  DecimalString,
  ISODate,
  ISODateTime,
  UUID,
} from "./common";

// --- Enum-ҳо (аз `models_progress.py`) ---------------------------------------
/** `ProgressStatus` — ҳам барои эълон, ҳам барои ченкунӣ. */
export const PROGRESS_STATUSES = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "reversed",
] as const;
export type ProgressStatus = (typeof PROGRESS_STATUSES)[number];

/** `ProgressMethod`. */
export const PROGRESS_METHODS = ["percent", "quantity", "milestone"] as const;
export type ProgressMethod = (typeof PROGRESS_METHODS)[number];

/** `MeasurementUnit`. */
export const MEASUREMENT_UNITS = [
  "m",
  "m2",
  "m3",
  "kg",
  "ton",
  "piece",
  "set",
  "lm",
  "hour",
  "shift",
] as const;
export type MeasurementUnit = (typeof MEASUREMENT_UNITS)[number];

/** `ProgressEvidence.Kind`. */
export const PROGRESS_EVIDENCE_KINDS = [
  "photo",
  "document",
  "measurement_sheet",
  "other",
] as const;
export type ProgressEvidenceKind = (typeof PROGRESS_EVIDENCE_KINDS)[number];

/** `ProgressApproval.Decision`. */
export const PROGRESS_APPROVAL_DECISIONS = ["approved", "rejected"] as const;
export type ProgressApprovalDecision = (typeof PROGRESS_APPROVAL_DECISIONS)[number];

/**
 * Як гузариши имконпазир — `services_progress.allowed_transitions_detail`.
 *
 * `is_reopen` ин ҷо НЕСТ: dict-и хоми service бе serializer бармегардад.
 */
export interface ProgressAllowedTransition {
  to_status: ProgressStatus;
  requires_reason: boolean;
  required_permission: string;
}

// --- Эълони пешрафт ----------------------------------------------------------
/** `serializers_progress.ProgressUpdateSerializer`. */
export interface ProgressUpdate {
  id: UUID;
  project: UUID;
  wbs_node: UUID;
  wbs_node_code: string;
  /**
   * `UUIDField` дар модел, на FK — вазифа метавонад ҳазф шавад, вале сатри
   * леджер бояд бимонад.
   */
  task_id: UUID | null;
  location: UUID | null;
  method: ProgressMethod;
  percent: DecimalString;
  previous_percent: DecimalString;
  delta_percent: DecimalString;
  note: string;
  status: ProgressStatus;
  reported_by: UUID | null;
  reported_by_name: string;
  reported_at: ISODateTime;
  approved_at: ISODateTime | null;
  /** Пур аст, агар ин сатр БОЗГАРДОНИИ сатри дигар бошад. */
  reversal_of: UUID | null;
  evidence_count: number;
  allowed_transitions: ProgressAllowedTransition[];
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `serializers_progress.ProgressUpdateCreateSerializer`. */
export interface ProgressUpdateCreateBody {
  wbs_node: UUID;
  location?: UUID | null;
  task_id?: UUID | null;
  method?: ProgressMethod;
  /** `0 … 100`. */
  percent?: DecimalString;
  note?: string;
  reported_at?: ISODateTime | null;
}

/** `serializers_progress.ProgressUpdateEditSerializer` — танҳо то тасдиқ. */
export interface ProgressUpdateEditBody extends ConstructionVersionBody {
  percent?: DecimalString;
  note?: string;
}

// --- Ченкунӣ -----------------------------------------------------------------
/** `serializers_progress.ProgressMeasurementSerializer` — сатри леджер. */
export interface ProgressMeasurement {
  id: UUID;
  project: UUID;
  wbs_node: UUID;
  wbs_node_code: string;
  task_id: UUID | null;
  location: UUID | null;
  progress_update: UUID | null;
  unit: MeasurementUnit;
  planned_quantity: DecimalString;
  completed_quantity: DecimalString;
  previous_quantity: DecimalString;
  increment: DecimalString;
  cumulative: DecimalString;
  note: string;
  status: ProgressStatus;
  measured_by: UUID | null;
  measured_by_name: string;
  measured_at: ISODateTime;
  approved_at: ISODateTime | null;
  reversal_of: UUID | null;
  is_reversal: boolean;
  idempotency_key: string;
  allowed_transitions: ProgressAllowedTransition[];
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * `serializers_progress.ProgressMeasurementCreateSerializer`.
 *
 * `completed_quantity` танҳо МУСБАТ қабул мешавад — ислоҳ роҳи худро дорад
 * (`reverse/`), на рақами манфӣ дар вуруди муқаррарӣ.
 */
export interface ProgressMeasurementCreateBody {
  wbs_node: UUID;
  location?: UUID | null;
  task_id?: UUID | null;
  unit: MeasurementUnit;
  planned_quantity: DecimalString;
  completed_quantity: DecimalString;
  note?: string;
  measured_at?: ISODateTime | null;
  idempotency_key?: string;
  /** Иҷозати ошкорои аз нақша гузаштан — `construction.approve` мехоҳад. */
  allow_over_plan?: boolean;
}

// --- Гузаришҳо ---------------------------------------------------------------
//
// `to_status` дар ҳеҷ як аз ин баданҳо НЕСТ ва ин қасдан аст: ҳар гузариш
// endpoint-и худро дорад (`submit`/`approve`/`reject`/`reverse`) ва иҷозати
// худро.

/** `serializers_progress.ProgressApproveSerializer` — ҳадаф ҳамеша `approved`. */
export interface ProgressApproveBody extends ConstructionVersionBody {
  reason?: string;
}

/**
 * `serializers_progress.ProgressRejectSerializer` — ҳадаф ҳамеша `rejected`.
 *
 * ҲАТМӢ будани сабаб дар шакл санҷида НАМЕШАВАД: он аз ҷуфти (from → to)
 * вобаста аст ва дар `services_progress._REASON_REQUIRED` мемонад.
 */
export interface ProgressRejectBody extends ConstructionVersionBody {
  reason?: string;
}

/** `serializers_progress.ProgressReverseSerializer` — сабаб ҲАТМӢ. */
export interface ProgressReverseBody extends ConstructionVersionBody {
  reason: string;
}

/**
 * Ҷавоби `reverse/` — ДУ сатр, на як.
 *
 * *** ДИҚҚАТ: SCHEMA-и BACKEND ДУРӮҒ МЕГӮЯД ***
 * `views_progress.reverse` бо `@extend_schema(responses=ProgressUpdateSerializer)`
 * ҳуҷҷатнок шудааст, вале дар амал
 * `Response({"original": …, "reversal": …})` бармегардонад. Ин ҷо шакли
 * ВОҚЕИИ ҷавоб эълон мешавад — вагарна саҳифа `response.status`-ро мехонд ва
 * ҳамеша `undefined` мегирифт: маҳз ҳамон навъи камбудии Phase 4.5, ки ҳарду
 * тарафро сабз мегузошт. Тести қарордод худи манбаи `views_progress.py`-ро
 * месанҷад, на schema-ро.
 */
export interface ProgressUpdateReversal {
  /** Сатри аслӣ — акнун бо ҳолати `reversed`. */
  original: ProgressUpdate;
  /** Сатри НАВи ҷуброн (`reversal_of` -> `original.id`). */
  reversal: ProgressUpdate;
}

/** Ҳамон қоида барои леджери ченкунӣ — сатри МАНФИИ ҷуброн сохта мешавад. */
export interface ProgressMeasurementReversal {
  original: ProgressMeasurement;
  reversal: ProgressMeasurement;
}

/**
 * `submit/` — `ProgressApproveSerializer`-ро истифода мебарад.
 *
 * Яъне ғайр аз `expected_version` эзоҳи ихтиёрӣ низ қабул мешавад; серializer-и
 * ҷудогонаи «танҳо version» дар backend вуҷуд НАДОРАД.
 */
export type ProgressSubmitBody = ProgressApproveBody;

// --- Далел -------------------------------------------------------------------
/** `serializers_progress.ProgressEvidenceSerializer` — БЕ роҳи хоми storage. */
export interface ProgressEvidence {
  id: UUID;
  project: UUID;
  progress_update: UUID | null;
  measurement: UUID | null;
  file: UUID;
  file_name: string;
  file_status: string;
  file_size: number;
  content_type: string;
  is_private: boolean;
  kind: ProgressEvidenceKind;
  caption: string;
  captured_at: ISODateTime | null;
  location: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * `serializers_progress.ProgressEvidenceUploadSerializer`.
 *
 * МАҲЗ ЯК пайванд: ё `progress_update`, ё `measurement` (санҷиш дар service).
 */
export interface ProgressEvidenceUploadBody {
  progress_update?: UUID | null;
  measurement?: UUID | null;
  location?: UUID | null;
  kind?: ProgressEvidenceKind;
  filename: string;
  content_type: string;
  size: number;
  caption?: string;
  captured_at?: ISODateTime | null;
}

/** `serializers_progress.ProgressEvidenceCompleteSerializer`. */
export interface ProgressEvidenceCompleteBody extends ConstructionVersionBody {
  checksum?: string;
}

/**
 * `serializers_progress.ProgressEvidenceUploadResponseSerializer`.
 *
 * `upload` ин ҷо `DictField` аст, на `PresignedUploadSerializer` — мазмун
 * ҳамон қарордоди `apps.files.storage.presign_upload` мемонад.
 */
export interface ProgressEvidenceUploadResponse {
  evidence: ProgressEvidence;
  upload: Record<string, unknown>;
}

// --- Ҳисоботи ҷамъбаст -------------------------------------------------------
/** `serializers_progress.ProgressNodeReportSerializer`. */
export interface ProgressNodeReport {
  id: UUID;
  parent_id: UUID | null;
  code: string;
  name: string;
  node_type: string;
  depth: number;
  weight: DecimalString;
  /** Фоизи ҶАМЪБАСТ (бо фарзандон). */
  percent: DecimalString;
  /** Фоизи ХУДИ гиреҳ, бе фарзандон. */
  own_percent: DecimalString;
  planned_quantity: DecimalString;
  completed_quantity: DecimalString;
  unit: string;
  is_leaf: boolean;
  has_own_progress: boolean;
  last_progress_at: ISODateTime | null;
}

/** `serializers_progress.ProgressBuildingReportSerializer`. */
export interface ProgressBuildingReport {
  building_id: UUID;
  percent: DecimalString;
  node_count: number;
}

/** `serializers_progress.ProjectProgressReportSerializer`. */
export interface ProjectProgressReport {
  project_id: UUID;
  as_of: ISODate;
  method: string;
  percent: DecimalString;
  planned_progress: DecimalString | null;
  actual_progress: DecimalString;
  variance: DecimalString | null;
  schedule_delay_days: number;
  forecast_completion: ISODate | null;
  at_risk: boolean;
  /** `true`, агар охирин эълон аз `stale_progress_days` кӯҳнатар бошад. */
  is_stale: boolean;
  last_progress_at: ISODateTime | null;
  planned_start: ISODate | null;
  planned_end: ISODate | null;
  nodes: ProgressNodeReport[];
  buildings: ProgressBuildingReport[];
}

/** `serializers_progress.ProgressSnapshotSerializer`. */
export interface ProgressSnapshot {
  id: UUID;
  project: UUID;
  /** `null` = сурати сатҳи ЛОИҲА (ҳамон чизе, ки endpoint бармегардонад). */
  wbs_node: UUID | null;
  snapshot_date: ISODate;
  method: string;
  planned_progress: DecimalString;
  actual_progress: DecimalString;
  variance: DecimalString;
  schedule_delay_days: number;
  forecast_completion: ISODate | null;
  at_risk: boolean;
  is_stale: boolean;
  last_progress_at: ISODateTime | null;
  created_at: ISODateTime;
  row_version: number;
}

/** `serializers_progress.ProgressApprovalSerializer` — санади append-only. */
export interface ProgressApproval {
  id: UUID;
  project: UUID;
  progress_update: UUID | null;
  measurement: UUID | null;
  decision: ProgressApprovalDecision;
  note: string;
  approved_percent: DecimalString | null;
  approved_quantity: DecimalString | null;
  decided_by: UUID | null;
  decided_by_name: string;
  decided_at: ISODateTime;
}

// --- Филтрҳо -----------------------------------------------------------------
/** `GET /construction/progress-updates/`. */
export type ProgressUpdateFilters = ConstructionListParams & {
  status?: ProgressStatus;
  project?: UUID;
  wbs_node?: UUID;
  method?: ProgressMethod;
};

/** `GET /construction/measurements/`. */
export type ProgressMeasurementFilters = ConstructionListParams & {
  status?: ProgressStatus;
  project?: UUID;
  wbs_node?: UUID;
  unit?: MeasurementUnit;
};

/** `GET /construction/progress-evidence/`. */
export type ProgressEvidenceFilters = ConstructionListParams & {
  project?: UUID;
  kind?: ProgressEvidenceKind;
  progress_update?: UUID;
  measurement?: UUID;
};

/** `GET /construction/projects/{id}/progress/?as_of=…`. */
export type ProjectProgressParams = {
  /** Санаи ҳисоб; набошад — имрӯз (`_parse_as_of`). */
  as_of?: ISODate;
};

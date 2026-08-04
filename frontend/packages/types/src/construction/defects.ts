// Типҳои нуқс (Phase 5.7).
//
// САРЧАШМА: `backend/apps/construction/serializers_defect.py` +
// `models_defect.py`.
//
// *** СЕ ҚОИДАИ ҲАТМӢ ***
// 1. `status` дар ҳеҷ бадани НАВИШТ нест — ҳар гузариш endpoint-и худро дорад.
// 2. `assigned_to`, `resolved_*`, `verified_*` ва `short_code` танҳо ХОНДАНӢ:
//    масъул аз `assign/`, ҳал аз `resolve/`, қабул аз `verify/` меояд; рамз
//    дар service сохта мешавад ва тағйири он истиноди коғазии сайтро мешикаст.
// 3. Амалҳо ҳеҷ гоҳ дар frontend ҳисоб намешаванд —
//    `GET .../allowed-actions/` манбаи ЯГОНА аст.

import type {
  ConstructionHistoryCore,
  ConstructionListParams,
  ConstructionVersionBody,
  ISODate,
  ISODateTime,
  UUID,
} from "./common";

// --- Enum-ҳо (аз `models_defect.py`) -----------------------------------------
/** `DefectStatus`. */
export const DEFECT_STATUSES = [
  "open",
  "assigned",
  "in_progress",
  "ready_for_review",
  "resolved",
  "verified",
  "reopened",
  "rejected",
  "cancelled",
] as const;
export type DefectStatus = (typeof DEFECT_STATUSES)[number];

/** `DefectSeverity`. */
export const DEFECT_SEVERITIES = ["low", "medium", "high", "critical"] as const;
export type DefectSeverity = (typeof DEFECT_SEVERITIES)[number];

/** `DefectPriority` — метавонад сатри ХОЛӢ бошад (`allow_blank`). */
export const DEFECT_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type DefectPriority = (typeof DEFECT_PRIORITIES)[number];

/** `DefectCategory` — метавонад сатри ХОЛӢ бошад. */
export const DEFECT_CATEGORIES = [
  "structural",
  "finishing",
  "electrical",
  "plumbing",
  "hvac",
  "waterproofing",
  "facade",
  "joinery",
  "safety",
  "cleanliness",
  "other",
] as const;
export type DefectCategory = (typeof DEFECT_CATEGORIES)[number];

/** `ResponsiblePartyKind` — метавонад сатри ХОЛӢ бошад. */
export const DEFECT_RESPONSIBLE_PARTY_KINDS = [
  "own_crew",
  "subcontractor",
  "supplier",
  "designer",
  "client",
  "unknown",
] as const;
export type ResponsiblePartyKind = (typeof DEFECT_RESPONSIBLE_PARTY_KINDS)[number];

/** `DefectEvidence.Kind` — «то» ва «баъд». */
export const DEFECT_EVIDENCE_KINDS = ["before", "after"] as const;
export type DefectEvidenceKind = (typeof DEFECT_EVIDENCE_KINDS)[number];

// --- Нуқс --------------------------------------------------------------------
/** `serializers_defect.DefectSerializer` (`_DEFECT_READ_FIELDS`). */
export interface ConstructionDefect {
  id: UUID;
  /** Рамзи чопшаванда барои QR/стикери сайт — сервер месозад. */
  short_code: string;
  project: UUID;
  location: UUID;
  location_label: string;
  source_inspection: UUID | null;
  source_task: UUID | null;
  title: string;
  description: string;
  category: DefectCategory | "";
  severity: DefectSeverity;
  priority: DefectPriority | "";
  status: DefectStatus;
  assigned_to: UUID | null;
  assigned_to_name: string;
  responsible_party: string;
  responsible_party_kind: ResponsiblePartyKind | "";
  due_date: ISODate | null;
  /** ҲИСОБ мешавад (`get_is_overdue`), на майдони база — нимишаб дурӯғ намешавад. */
  is_overdue: boolean;
  detected_at: ISODateTime;
  resolved_at: ISODateTime | null;
  resolved_by: UUID | null;
  verified_at: ISODateTime | null;
  verified_by: UUID | null;
  resolution_note: string;
  reopened_count: number;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `serializers_defect.DefectListSerializer` — сатри ҷадвал. */
export interface ConstructionDefectListItem {
  id: UUID;
  short_code: string;
  project: UUID;
  project_name: string;
  location: UUID;
  location_label: string;
  title: string;
  category: DefectCategory | "";
  severity: DefectSeverity;
  priority: DefectPriority | "";
  status: DefectStatus;
  assigned_to: UUID | null;
  assigned_to_name: string;
  due_date: ISODate | null;
  detected_at: ISODateTime;
  reopened_count: number;
  archived_at: ISODateTime | null;
  row_version: number;
}

/** `serializers_defect.DefectCreateSerializer` — нуқс ҳамеша аз `open` сар мешавад. */
export interface DefectCreateBody {
  project: UUID;
  location: UUID;
  title: string;
  description?: string;
  category?: DefectCategory | "";
  severity?: DefectSeverity;
  priority?: DefectPriority | "";
  responsible_party?: string;
  responsible_party_kind?: ResponsiblePartyKind | "";
  due_date?: ISODate | null;
  detected_at?: ISODateTime | null;
}

/**
 * `serializers_defect.DefectUpdateSerializer` — БЕ `status` ва БЕ `assigned_to`.
 *
 * Ҳеҷ майдон `default` НАДОРАД: `PATCH`-и бо танҳо `title` набояд `due_date`-ро
 * ба `null` баргардонад — майдони нафиристодашуда умуман ба service намерасад.
 */
export interface DefectUpdateBody extends ConstructionVersionBody {
  location?: UUID;
  title?: string;
  description?: string;
  category?: DefectCategory;
  severity?: DefectSeverity;
  priority?: DefectPriority;
  responsible_party?: string;
  responsible_party_kind?: ResponsiblePartyKind;
  due_date?: ISODate | null;
  detected_at?: ISODateTime;
}

/** `serializers_defect.DefectAssignSerializer` — `assigned_to` ҲАТМист. */
export interface DefectAssignBody extends ConstructionVersionBody {
  assigned_to: UUID;
  due_date?: ISODate | null;
  note?: string;
}

/**
 * `serializers_defect.DefectResolveSerializer`.
 *
 * `note` дар шакл ихтиёрист, вале талаботи воқеӣ («далели баъд Ё шарҳ») дар
 * service аст — маҳз он ҷо, ки мавҷудияти далел дида мешавад.
 */
export interface DefectResolveBody extends ConstructionVersionBody {
  note?: string;
}

/** `serializers_defect.DefectVerifySerializer` — `passed=false` → `reopened`. */
export interface DefectVerifyBody extends ConstructionVersionBody {
  passed?: boolean;
  note?: string;
}

/** `serializers_defect.DefectReopenSerializer` — `reason` ҲАТМист. */
export interface DefectReopenBody extends ConstructionVersionBody {
  reason: string;
}

/**
 * `serializers_defect.DefectStatusChangeSerializer` — гузариши ОДДӢ.
 *
 * `assigned`/`resolved`/`verified`/`reopened` ин ҷо қабул НАМЕШАВАНД — онҳо
 * endpoint-и худро доранд (санҷиш дар service).
 */
export interface DefectStatusChangeBody extends ConstructionVersionBody {
  to_status: DefectStatus;
  reason?: string;
}

/** `serializers_defect.DefectArchiveSerializer`. */
export interface DefectArchiveBody extends ConstructionVersionBody {
  reason?: string;
}

// --- Сатрҳои алоқаманд -------------------------------------------------------
/** `serializers_defect.DefectCommentSerializer`. */
export interface DefectComment {
  id: UUID;
  defect: UUID;
  author: UUID | null;
  author_name: string;
  body: string;
  /** Шарҳи дохилӣ ба гиранда/пудратчӣ намоён нест. */
  is_internal: boolean;
  created_at: ISODateTime;
}

/** `serializers_defect.DefectCommentCreateSerializer` — БЕ `expected_version`. */
export interface DefectCommentCreateBody {
  body: string;
  is_internal?: boolean;
}

/** `serializers_defect.DefectAssignmentSerializer` — «кӣ кай масъул буд». */
export interface DefectAssignment {
  id: UUID;
  defect: UUID;
  assigned_to: UUID;
  assigned_to_name: string;
  assigned_by: UUID | null;
  note: string;
  due_date: ISODate | null;
  assigned_at: ISODateTime;
  released_at: ISODateTime | null;
  is_current: boolean;
}

/** `serializers_defect.DefectVerificationSerializer` — ҳар кӯшиши қабул. */
export interface DefectVerification {
  id: UUID;
  defect: UUID;
  verified_by: UUID | null;
  verified_by_name: string;
  resolved_by: UUID | null;
  passed: boolean;
  note: string;
  verified_at: ISODateTime;
  attempt: number;
}

/**
 * `serializers_defect.DefectEvidenceSerializer`.
 *
 * URL-и файл ин ҷо НЕСТ — он танҳо аз `evidence/{id}/download/` мегузарад, то
 * истиноди кӯтоҳумр ба log ва таърихи браузер наравад.
 */
export interface DefectEvidence {
  id: UUID;
  defect: UUID;
  kind: DefectEvidenceKind;
  file: UUID;
  file_name: string;
  file_status: string;
  content_type: string;
  caption: string;
  taken_at: ISODateTime | null;
  uploaded_by: UUID | null;
  created_at: ISODateTime;
}

/** `serializers_defect.DefectEvidenceUploadSerializer`. */
export interface DefectEvidenceUploadBody {
  kind: DefectEvidenceKind;
  filename: string;
  content_type: string;
  size: number;
  caption?: string;
  taken_at?: ISODateTime | null;
}

/** `serializers_defect.DefectEvidenceCompleteSerializer`. */
export interface DefectEvidenceCompleteBody {
  checksum?: string;
}

/**
 * `serializers_defect.DefectEvidenceUploadResponseSerializer`.
 *
 * `upload` `DictField` аст — мазмун ҳамон қарордоди `presign_upload`.
 */
export interface DefectEvidenceUploadResponse {
  evidence: DefectEvidence;
  upload: Record<string, unknown>;
}

/**
 * `serializers_defect.DefectDownloadResponseSerializer`.
 *
 * ДИҚҚАТ: ин ҷо `expires_in` НЕСТ (бар хилофи дигар domain-ҳо) — serializer
 * танҳо `url` дорад.
 */
export interface DefectDownloadResponse {
  url: string;
}

/** `serializers_defect.DefectHistorySerializer` — бо `project`. */
export interface DefectHistoryEntry extends ConstructionHistoryCore {
  id: UUID;
  entity_type: string;
  entity_id: UUID;
  project: UUID | null;
  changed_by_name: string;
}

/** `serializers_defect.DefectAllowedActionSerializer`. */
export interface DefectAllowedAction {
  /** Номи amal (`assign`, `resolve`, `verify`, …) — `TARGET_ACTIONS`. */
  action: string;
  to_status: DefectStatus;
  requires_reason: boolean;
  required_permission: string;
}

/**
 * Филтрҳои `GET /construction/defects/` — `views_defect.DefectFilter`.
 *
 * `overdue` ва `is_open` филтрҳои МАХСУСанд: онҳо дар `DefectFilter` бо метод
 * ҳисоб мешаванд, на аз рӯи майдони база.
 */
export type ConstructionDefectFilters = ConstructionListParams & {
  project?: UUID;
  location?: UUID;
  status?: DefectStatus;
  severity?: DefectSeverity;
  priority?: DefectPriority;
  category?: DefectCategory;
  assigned_to?: UUID;
  responsible_party_kind?: ResponsiblePartyKind;
  /** `BaseInFilter` — рӯйхати бо ВЕРГУЛ ҷудошуда, масалан `"high,critical"`. */
  severity_in?: string;
  status_in?: string;
  source_inspection?: UUID;
  source_task?: UUID;
  due_before?: ISODate;
  due_after?: ISODate;
  detected_after?: ISODateTime;
  detected_before?: ISODateTime;
  overdue?: boolean;
  is_open?: boolean;
  include_archived?: boolean;
};

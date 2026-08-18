// Типҳои санҷиш, шаблони санҷиш ва сертификати сифат (Phase 5.6).
//
// САРЧАШМА: `backend/apps/construction/serializers_inspection.py` +
// `models_inspection.py`.
//
// Метаданнаи ҳассоси файл (`object_key`, `bucket`, `checksum`) дар ҲЕҶ ҷавоб
// нест: боркашӣ танҳо тавассути amali `download-url`.

import type {
  ConstructionHistoryCore,
  ConstructionListParams,
  ConstructionPresignedUpload,
  ConstructionVersionBody,
  ISODate,
  ISODateTime,
  UUID,
} from "./common";

// --- Enum-ҳо (аз `models_inspection.py`) -------------------------------------
/** `InspectionType`. */
export const INSPECTION_TYPES = [
  "structural",
  "electrical",
  "plumbing",
  "finishing",
  "fire_safety",
  "waterproofing",
  "concrete",
  "handover",
  "custom",
] as const;
export type InspectionType = (typeof INSPECTION_TYPES)[number];

/** `InspectionStatus`. */
export const INSPECTION_STATUSES = [
  "draft",
  "scheduled",
  "in_progress",
  "passed",
  "failed",
  "conditional",
  "cancelled",
] as const;
export type InspectionStatus = (typeof INSPECTION_STATUSES)[number];

/**
 * Натиҷаҳое, ки клиент дар `submit-results/` ошкоро дархост карда метавонад.
 *
 * `cancelled` ин ҷо НЕСТ: бекоркунӣ amali ҷудогонаи худро бо сабаби ҳатмӣ
 * дорад (`serializers_inspection._REQUESTABLE_OUTCOMES`).
 */
export const INSPECTION_REQUESTABLE_OUTCOMES = ["passed", "failed", "conditional"] as const;
export type InspectionOutcome = (typeof INSPECTION_REQUESTABLE_OUTCOMES)[number];

/** `ItemResult`. */
export const INSPECTION_ITEM_RESULTS = [
  "pass",
  "fail",
  "not_applicable",
  "not_checked",
] as const;
export type InspectionItemResultValue = (typeof INSPECTION_ITEM_RESULTS)[number];

/** `ItemSeverity` — метавонад сатри ХОЛӢ бошад. */
export const INSPECTION_ITEM_SEVERITIES = ["minor", "major", "critical"] as const;
export type InspectionItemSeverity = (typeof INSPECTION_ITEM_SEVERITIES)[number];

/** `ApprovalDecision`. */
export const INSPECTION_APPROVAL_DECISIONS = ["approved", "rejected"] as const;
export type InspectionApprovalDecision = (typeof INSPECTION_APPROVAL_DECISIONS)[number];

/** `CertificateType`. */
export const CERTIFICATE_TYPES = [
  "material",
  "work_acceptance",
  "commissioning",
  "fire_safety",
  "electrical",
  "lab_test",
  "other",
] as const;
export type CertificateType = (typeof CERTIFICATE_TYPES)[number];

/** `CertificateStatus`. */
export const CERTIFICATE_STATUSES = ["draft", "issued", "revoked"] as const;
export type CertificateStatus = (typeof CERTIFICATE_STATUSES)[number];

// --- Шаблонҳо ----------------------------------------------------------------
/** `serializers_inspection.InspectionTemplateItemSerializer`. */
export interface InspectionTemplateItem {
  id: UUID;
  code: string;
  title: string;
  description: string;
  acceptance_criteria: string;
  /** Афтидани банди критикӣ санҷишро «гузашт» шудан намемонад. */
  is_critical: boolean;
  requires_evidence: boolean;
  sort_order: number;
}

/** `serializers_inspection.InspectionTemplateItemWriteSerializer`. */
export interface InspectionTemplateItemWriteBody {
  code: string;
  title: string;
  description?: string;
  acceptance_criteria?: string;
  is_critical?: boolean;
  requires_evidence?: boolean;
  sort_order?: number;
}

/** `serializers_inspection.InspectionTemplateSerializer`. */
export interface InspectionTemplate {
  id: UUID;
  code: string;
  name: string;
  inspection_type: InspectionType;
  description: string;
  version: number;
  is_active: boolean;
  archived_at: ISODateTime | null;
  items: InspectionTemplateItem[];
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `serializers_inspection.InspectionTemplateCreateSerializer` — бандҳо ҲАТМианд. */
export interface InspectionTemplateCreateBody {
  code: string;
  name: string;
  inspection_type: InspectionType;
  description?: string;
  is_active?: boolean;
  items: InspectionTemplateItemWriteBody[];
}

/**
 * `serializers_inspection.InspectionTemplateUpdateSerializer`.
 *
 * Агар `items` дода шавад, рӯйхат ПУРРА иваз мешавад; надодани он «даст
 * нарасон» маъно дорад.
 */
export interface InspectionTemplateUpdateBody extends ConstructionVersionBody {
  name?: string;
  inspection_type?: InspectionType;
  description?: string;
  is_active?: boolean;
  items?: InspectionTemplateItemWriteBody[];
}

/** Филтрҳои `GET /construction/inspection-templates/`. */
export type InspectionTemplateFilters = ConstructionListParams & {
  inspection_type?: InspectionType;
  is_active?: boolean;
  include_archived?: boolean;
};

// --- Санҷиш ------------------------------------------------------------------
/** `serializers_inspection.InspectionItemResultSerializer`. */
export interface InspectionItemResult {
  id: UUID;
  item_key: string;
  title: string;
  is_critical: boolean;
  requires_evidence: boolean;
  sort_order: number;
  result: InspectionItemResultValue;
  comment: string;
  severity: InspectionItemSeverity | "";
  corrective_action_required: boolean;
  checked_at: ISODateTime | null;
  checked_by: UUID | null;
  row_version: number;
}

/** `serializers_inspection.InspectionEvidenceSerializer`. */
export interface InspectionEvidence {
  id: UUID;
  inspection: UUID;
  item_result: UUID | null;
  /** Аз `item_result.item_key` — сатри холӣ, агар далел ба банд вобаста набошад. */
  item_key: string;
  caption: string;
  captured_at: ISODateTime | null;
  file: UUID;
  original_filename: string;
  content_type: string;
  size: number;
  file_status: string;
  created_at: ISODateTime;
  row_version: number;
}

/** `serializers_inspection.InspectionApprovalSerializer`. */
export interface InspectionApproval {
  id: UUID;
  decision: InspectionApprovalDecision;
  approver: UUID | null;
  decided_at: ISODateTime;
  comment: string;
  /** Ҳолати санҷиш дар ЛАҲЗАи қарор — таърих набояд аз ҳолати ҷорӣ вобаста бошад. */
  status_at_decision: string;
  created_at: ISODateTime;
}

/** `serializers_inspection.InspectionListSerializer` — сатри рӯйхат. */
export interface InspectionListItem {
  id: UUID;
  project: UUID;
  location: UUID | null;
  template: UUID | null;
  template_version: number;
  title: string;
  inspection_type: InspectionType;
  status: InspectionStatus;
  inspector: UUID | null;
  scheduled_at: ISODateTime | null;
  started_at: ISODateTime | null;
  completed_at: ISODateTime | null;
  conditions_due_at: ISODateTime | null;
  /** `JSONField` — ҷамъбасти ҷавобҳо (шумораи pass/fail/…). */
  result_summary: Record<string, unknown>;
  reopened_count: number;
  approved_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `serializers_inspection.InspectionSerializer` — пурра. */
export interface Inspection extends InspectionListItem {
  notes: string;
  /** Нусхаи бандҳои шаблон дар лаҳзаи сохтани санҷиш (`JSONField`). */
  template_snapshot: Record<string, unknown>;
  approved_by: UUID | null;
  item_results: InspectionItemResult[];
  evidence: InspectionEvidence[];
  approvals: InspectionApproval[];
  /**
   * Рӯйхати СОДДАи ҳолатҳо — `services_inspection.allowed_transitions`.
   *
   * @deprecated Phase 15: `allowed_actions`-ро истифода баред. Ин майдон
   * барои мизоҷони мавҷуд нигоҳ дошта шуд ва танҳо номи ҳолатро медиҳад —
   * UI аз он намедонад, кадом амал САБАБ талаб мекунад ё кадом ИҶОЗАТ
   * мехоҳад, ва маҷбур мешавад матритсаро худаш такрор кунад.
   */
  allowed_transitions: InspectionStatus[];
  /**
   * Гузаришҳои имконпазир БО контекст — `services_inspection.allowed_actions_detail`.
   *
   * Ҳамон қарордоди вазифа, нуқс, ҳисоботи рӯзона ва пешрафт. Маҳз ин
   * майдон имкон медиҳад, ки UI матритсаро ҲАРГИЗ hardcode накунад.
   */
  allowed_actions: InspectionAllowedAction[];
}

/**
 * Як гузариши имконпазири санҷиш — `services_inspection.allowed_actions_detail`.
 */
export interface InspectionAllowedAction {
  to_status: InspectionStatus;
  /** Оё сервер сабабро ҲАТМӢ мешуморад (UI бояд майдонро талаб кунад). */
  requires_reason: boolean;
  /** Коди иҷозат; сатри холӣ = «иҷозати махсус лозим нест». */
  required_permission: string;
}

/** `serializers_inspection.InspectionCreateSerializer`. */
export interface InspectionCreateBody {
  project: UUID;
  template?: UUID | null;
  location?: UUID | null;
  inspector?: UUID | null;
  title: string;
  /** Ихтиёрӣ: агар шаблон дода шавад, навъ аз он гирифта мешавад. */
  inspection_type?: InspectionType;
  scheduled_at?: ISODateTime | null;
  notes?: string;
}

/** `serializers_inspection.InspectionUpdateSerializer`. */
export interface InspectionUpdateBody extends ConstructionVersionBody {
  title?: string;
  notes?: string;
  location?: UUID | null;
  inspector?: UUID | null;
  scheduled_at?: ISODateTime | null;
}

/** `serializers_inspection.InspectionScheduleSerializer`. */
export interface InspectionScheduleBody extends ConstructionVersionBody {
  scheduled_at: ISODateTime;
  inspector?: UUID | null;
}

/**
 * `serializers_inspection.InspectionResultItemSerializer`.
 *
 * `not_checked` дар шакл иҷозат дода мешавад, вале service онро рад мекунад
 * (`inspection_result_incomplete`) — коди хато бояд УСТУВОР бошад.
 */
export interface InspectionResultItemBody {
  item_key: string;
  result: InspectionItemResultValue;
  comment?: string;
  severity?: InspectionItemSeverity | "";
  corrective_action_required?: boolean;
}

/** `serializers_inspection.InspectionSubmitResultsSerializer`. */
export interface InspectionSubmitResultsBody extends ConstructionVersionBody {
  items: InspectionResultItemBody[];
  /** Агар дода нашавад, service натиҷаро аз ҷавобҳо БАРМЕОРАД. */
  outcome?: InspectionOutcome;
  notes?: string;
  conditions_due_at?: ISODateTime | null;
}

/** `serializers_inspection.InspectionApproveSerializer` — барои радд эзоҳ ҳатмист. */
export interface InspectionApproveBody extends ConstructionVersionBody {
  decision: InspectionApprovalDecision;
  comment?: string;
}

/** `serializers_inspection.InspectionApproveResponseSerializer`. */
export interface InspectionApproveResponse {
  inspection: Inspection;
  approval: InspectionApproval;
}

/** `serializers_inspection.ReasonSerializer` — бозкушоӣ ва бекоркунӣ. */
export interface InspectionReasonBody extends ConstructionVersionBody {
  reason: string;
}

/** `serializers_inspection.EvidenceUploadRequestSerializer` — версияи САНҶИШ. */
export interface InspectionEvidenceUploadBody extends ConstructionVersionBody {
  filename: string;
  content_type: string;
  size: number;
  /** Холӣ = акси умумии объект, на ҷавоби як банд. */
  item_key?: string;
  caption?: string;
}

/** `serializers_inspection.UploadCompleteSerializer`. */
export interface InspectionUploadCompleteBody extends ConstructionVersionBody {
  checksum?: string;
}

/** `serializers_inspection.EvidenceCreatedSerializer`. */
export interface InspectionEvidenceCreated {
  evidence: InspectionEvidence;
  upload: ConstructionPresignedUpload;
}

/**
 * Сатри `GET /construction/inspections/{id}/history/`.
 *
 * *** ЧАРО ИН ТИПИ АЛОҲИДА АСТ ***
 * `views_inspection.history` serializer НАДОРАД — он dict-ҳоро дастӣ месозад
 * ва ҳатто `id` намедиҳад. Истифодаи `TaskHistoryEntry` дар ин ҷо майдонҳои
 * набударо «мавҷуд» нишон медод.
 */
export type InspectionHistoryEntry = ConstructionHistoryCore;

/** Филтрҳои `GET /construction/inspections/`. */
export type InspectionFilters = ConstructionListParams & {
  project?: UUID;
  status?: InspectionStatus;
  inspection_type?: InspectionType;
  inspector?: UUID;
  location?: UUID;
  /**
   * Тирезаи санаи нақшавӣ (Phase 15).
   *
   * Бе онҳо «санҷишҳои имрӯза»-и экрани саҳроӣ имконнопазир буд: филтр танҳо
   * дар мизоҷ мешуд, яъне тамоми саҳифа кашида мешуд ва `count`-и сервер
   * рақами дигарро мегуфт.
   */
  scheduled_at__gte?: ISODateTime;
  scheduled_at__lte?: ISODateTime;
};

// --- Сертификатҳо ------------------------------------------------------------
/** `serializers_inspection.QualityCertificateSerializer`. */
export interface QualityCertificate {
  id: UUID;
  project: UUID;
  inspection: UUID | null;
  number: string;
  certificate_type: CertificateType;
  issuer: string;
  issue_date: ISODate;
  expires_at: ISODate | null;
  status: CertificateStatus;
  notes: string;
  revoked_at: ISODateTime | null;
  revoked_reason: string;
  file: UUID | null;
  original_filename: string;
  file_status: string;
  /** ҲИСОБ мешавад (`QualityCertificate.is_expired()`), на майдони база. */
  is_expired: boolean;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `serializers_inspection.QualityCertificateCreateSerializer`. */
export interface QualityCertificateCreateBody {
  project: UUID;
  inspection?: UUID | null;
  number: string;
  certificate_type?: CertificateType;
  issuer: string;
  issue_date: ISODate;
  expires_at?: ISODate | null;
  notes?: string;
}

/** `serializers_inspection.CertificateUploadRequestSerializer`. */
export interface CertificateUploadBody extends ConstructionVersionBody {
  filename: string;
  content_type: string;
  size: number;
}

/** `serializers_inspection.CertificateCreatedSerializer`. */
export interface CertificateCreated {
  certificate: QualityCertificate;
  upload: ConstructionPresignedUpload;
}

/** `serializers_inspection.CertificateRevokeSerializer` — сабаб ҲАТМист. */
export interface CertificateRevokeBody extends ConstructionVersionBody {
  reason: string;
}

/** Филтрҳои `GET /construction/certificates/`. */
export type QualityCertificateFilters = ConstructionListParams & {
  project?: UUID;
  status?: CertificateStatus;
  certificate_type?: CertificateType;
  inspection?: UUID;
};

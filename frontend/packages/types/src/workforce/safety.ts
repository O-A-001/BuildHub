// Ҳуҷҷатҳо, бехатарӣ ва дастрасӣ ба объект (Phase 8.8 — Safety & Access).
//
// Сарчашма: `apps/workforce/serializers_safety.py` + `models_safety.py` +
// `views_safety.py` (access/evaluate, download-url) + `services_safety.py`
// (evaluate_site_access).
//
// *** ДУ ҚАБАТИ СТАТУСИ ҲУҶҶАТ ***
// `status` сутуни ТАЪИНШАВАНДА аст (pending/valid/rejected/revoked — танҳо
// аз action-ҳои verify/reject/revoke); `derived_status` статуси НИҲОИИ
// ҳисобшаванда аст (expired/expiring_soon илова мешавад). UI ҳамеша
// `derived_status`-ро нишон медиҳад.

import type {
  ISODate,
  ISODateTime,
  MaskableString,
  UUID,
  WorkforceAuditFields,
  WorkforceListParams,
} from "./common";

// --- Enum-ҳо ------------------------------------------------------------------

/** `WorkerDocumentStatus` — статуси НИҲОӢ (ду аввалаш деривативӣ). */
export type WorkerDocumentStatus =
  | "expired"
  | "expiring_soon"
  | "pending"
  | "valid"
  | "rejected"
  | "revoked";

export const WORKER_DOCUMENT_STATUSES = [
  "expired",
  "expiring_soon",
  "pending",
  "valid",
  "rejected",
  "revoked",
] as const satisfies readonly WorkerDocumentStatus[];

/** Статусҳои ТАЪИНШАВАНДА (subset; сутуни `status`-и база). */
export type WorkerDocumentAssignableStatus = "pending" | "valid" | "rejected" | "revoked";

export const WORKER_DOCUMENT_ASSIGNABLE_STATUSES = [
  "pending",
  "valid",
  "rejected",
  "revoked",
] as const satisfies readonly WorkerDocumentAssignableStatus[];

/** `SafetyInduction.InductionType`. */
export type SafetyInductionType =
  | "site_induction"
  | "toolbox_talk"
  | "height_work"
  | "confined_space"
  | "other";

export const SAFETY_INDUCTION_TYPES = [
  "site_induction",
  "toolbox_talk",
  "height_work",
  "confined_space",
  "other",
] as const satisfies readonly SafetyInductionType[];

/** Статуси деривативии инструктаж (`SafetyInduction.status_at`). */
export type SafetyInductionStatus = "valid" | "expired";

export const SAFETY_INDUCTION_STATUSES = [
  "valid",
  "expired",
] as const satisfies readonly SafetyInductionStatus[];

/** `PPEItem` — воситаҳои муҳофизати фардӣ. */
export type PPEItem =
  | "helmet"
  | "vest"
  | "safety_shoes"
  | "gloves"
  | "harness"
  | "eye_protection"
  | "hearing_protection";

export const PPE_ITEMS = [
  "helmet",
  "vest",
  "safety_shoes",
  "gloves",
  "harness",
  "eye_protection",
  "hearing_protection",
] as const satisfies readonly PPEItem[];

// --- Навъи ҳуҷҷат -------------------------------------------------------------

/** `WorkerDocumentTypeSerializer` — луғати tenant. */
export interface WorkerDocumentType extends WorkforceAuditFields {
  id: UUID;
  code: string;
  name: string;
  /** Агар true — ҳуҷҷат ҳатман `expiry_date` дорад. */
  requires_expiry: boolean;
  /** Агар true — дар ҲАМАИ объектҳо талаб мешавад (иловаи қоидаи лоиҳавӣ). */
  required_for_site_access: boolean;
}

export interface WorkerDocumentTypeWriteBody {
  code?: string;
  name?: string;
  requires_expiry?: boolean;
  required_for_site_access?: boolean;
}

export type WorkerDocumentTypeFilters = WorkforceListParams & {
  requires_expiry?: boolean;
  required_for_site_access?: boolean;
};

// --- Ҳуҷҷати корманд ----------------------------------------------------------

/**
 * `WorkerDocumentSerializer` — намоиш.
 *
 * `document_number` бе `view_sensitive` маскшуда; файл private аст ва танҳо
 * бо `view_sensitive` Ё `verify_documents` кушода мешавад (download-url).
 */
export interface WorkerDocument extends WorkforceAuditFields {
  id: UUID;
  worker: UUID;
  /** `worker.display_name` — сутуни «корманд» номро нишон медиҳад, на UUID. */
  worker_display: string;
  document_type: UUID;
  /** `document_type.name` — сутуни «навъи ҳуҷҷат» номро нишон медиҳад, на UUID. */
  document_type_name: string;
  /** PII-и сабук — маскшуда бе `view_sensitive`. */
  document_number: MaskableString;
  issued_date: ISODate;
  expiry_date: ISODate | null;
  file: UUID | null;
  /** Сутуни таъиншаванда — танҳо аз verify/reject/revoke. */
  status: WorkerDocumentAssignableStatus;
  /** Статуси НИҲОӢ — ҳамеша ҳаминро нишон диҳед. */
  derived_status: WorkerDocumentStatus;
  /** Сабаби reject/revoke (verify сабаб талаб намекунад). */
  status_reason: string;
  verified_by: UUID | null;
  verified_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `WorkerDocumentWriteSerializer` — статус аз ин ҷо намегузарад. */
export interface WorkerDocumentWriteBody {
  worker?: UUID;
  document_type?: UUID;
  document_number?: string;
  issued_date?: ISODate;
  expiry_date?: ISODate | null;
  file?: UUID | null;
}

/** Бадани `POST worker-documents/`. */
export interface WorkerDocumentCreateBody extends WorkerDocumentWriteBody {
  worker: UUID;
  document_type: UUID;
  issued_date: ISODate;
}

/**
 * Ҷавоби `GET worker-documents/{id}/download-url/` — URL-и имзошудаи
 * кӯтоҳумр; `expires_in` метавонад `null` бошад.
 */
export interface WorkerDocumentDownloadUrl {
  url: string;
  expires_in: number | null;
}

export type WorkerDocumentFilters = WorkforceListParams & {
  worker?: UUID;
  document_type?: UUID;
  /** Филтр аз рӯи статуси НИҲОӢ (annotate дар сервер). */
  status?: WorkerDocumentStatus;
  /** То N рӯз мегузаранд (rejected/revoked истисно). */
  expiring_within?: number;
};

// --- Омодагии бехатарӣ ----------------------------------------------------------

/** `SafetyInductionSerializer` — хондан ва навиштан як шакл (status read-only). */
export interface SafetyInduction extends WorkforceAuditFields {
  id: UUID;
  worker: UUID;
  /** `worker.display_name` — сутуни «корманд» номро нишон медиҳад, на UUID. */
  worker_display: string;
  /** `worker.worker_number` — рақами кадрӣ дар паҳлӯи ном. */
  worker_number: string;
  project: UUID;
  /** `project.name` — ҷадвал номи лоиҳаро нишон медиҳад, на UUID. */
  project_name: string;
  induction_type: SafetyInductionType;
  completed_at: ISODateTime;
  expires_at: ISODateTime | null;
  trainer: string;
  evidence: UUID | null;
  /** Деривативӣ: `expires_at < now` -> expired. */
  status: SafetyInductionStatus;
}

export interface SafetyInductionWriteBody {
  worker?: UUID;
  project?: UUID;
  induction_type?: SafetyInductionType;
  completed_at?: ISODateTime;
  expires_at?: ISODateTime | null;
  trainer?: string;
  evidence?: UUID | null;
}

/** Бадани `POST safety-inductions/`. */
export interface SafetyInductionCreateBody extends SafetyInductionWriteBody {
  worker: UUID;
  project: UUID;
  completed_at: ISODateTime;
}

export type SafetyInductionFilters = WorkforceListParams & {
  worker?: UUID;
  project?: UUID;
  induction_type?: SafetyInductionType;
};

// --- Талаботи СИЗ ---------------------------------------------------------------

/** `PPERequirementSerializer` — танҳо РӮЙХАТи талабот, на гардиши додан. */
export interface PPERequirement extends WorkforceAuditFields {
  id: UUID;
  project: UUID;
  /** `project.name` — ҷадвал номи лоиҳаро нишон медиҳад, на UUID. */
  project_name: string;
  item: PPEItem;
  is_mandatory: boolean;
}

export interface PPERequirementWriteBody {
  project?: UUID;
  item?: PPEItem;
  is_mandatory?: boolean;
}

/** Бадани `POST ppe-requirements/` — дубликати (project, item) 409 мегирад. */
export interface PPERequirementCreateBody extends PPERequirementWriteBody {
  project: UUID;
  item: PPEItem;
}

export type PPERequirementFilters = WorkforceListParams & {
  project?: UUID;
  item?: PPEItem;
  is_mandatory?: boolean;
};

// --- Қоидаи дастрасӣ ба объект ---------------------------------------------------

/** `SiteAccessRuleSerializer` — як қоидаи ЗИНДА ба ҳар лоиҳа. */
export interface SiteAccessRule extends WorkforceAuditFields {
  id: UUID;
  project: UUID;
  /** `project.name` — ҷадвал номи лоиҳаро нишон медиҳад, на UUID. */
  project_name: string;
  require_active_assignment: boolean;
  require_safety_induction: boolean;
  required_certification_types: UUID[];
  required_document_types: UUID[];
}

export interface SiteAccessRuleWriteBody {
  project?: UUID;
  require_active_assignment?: boolean;
  require_safety_induction?: boolean;
  required_certification_types?: UUID[];
  required_document_types?: UUID[];
}

/** Бадани `POST site-access-rules/` — дубликати лоиҳа 409 мегирад. */
export interface SiteAccessRuleCreateBody extends SiteAccessRuleWriteBody {
  project: UUID;
}

export type SiteAccessRuleFilters = WorkforceListParams & {
  project?: UUID;
};

// --- Арзёбии дастрасӣ (роҳи СОБИТ) ----------------------------------------------

/** Кодҳои МАНЪи `evaluate_site_access` (`blocked[].code`). */
export type SiteAccessBlockCode =
  | "worker_not_active"
  | "contractor_blocked"
  | "assignment_missing"
  | "induction_missing"
  | "induction_expired"
  | "certification_missing_or_inactive"
  | "document_missing_or_expired";

export const SITE_ACCESS_BLOCK_CODES = [
  "worker_not_active",
  "contractor_blocked",
  "assignment_missing",
  "induction_missing",
  "induction_expired",
  "certification_missing_or_inactive",
  "document_missing_or_expired",
] as const satisfies readonly SiteAccessBlockCode[];

/** Кодҳои ОГОҲИИ `evaluate_site_access` (`warnings[].code`). */
export type SiteAccessWarningCode = "certification_expiring_soon" | "document_expiring_soon";

export const SITE_ACCESS_WARNING_CODES = [
  "certification_expiring_soon",
  "document_expiring_soon",
] as const satisfies readonly SiteAccessWarningCode[];

/**
 * Як сабаби манъ. Майдонҳои иловагӣ аз навъ вобастаанд (`status`,
 * `contractor_id`, `certification_type`, `document_type`) — index
 * signature-и `unknown`, на `any`; UI аз рӯи `code` танг мекунад.
 */
export interface SiteAccessBlock {
  code: SiteAccessBlockCode;
  kind: string;
  [field: string]: unknown;
}

/** Як огоҳӣ (роҳро НАМЕБАНДАД). */
export interface SiteAccessWarning {
  code: SiteAccessWarningCode;
  kind: string;
  [field: string]: unknown;
}

/** Параметрҳои `GET access/evaluate/` — ҳарду ҲАТМӢ. */
export type SiteAccessEvaluateParams = {
  worker: UUID;
  project: UUID;
};

/**
 * Ҷавоби `GET access/evaluate/?worker=&project=`.
 *
 * `blocked` ҲАМАИ сабабҳоро дорад, на танҳо аввалинро — UI пурра нишон
 * медиҳад, чекпост бо `allowed` ҳукм мекунад.
 */
export interface SiteAccessEvaluation {
  worker_id: UUID;
  project_id: UUID;
  allowed: boolean;
  blocked: SiteAccessBlock[];
  warnings: SiteAccessWarning[];
}

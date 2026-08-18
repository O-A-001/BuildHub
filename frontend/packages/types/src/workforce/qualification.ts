// Касбу малака ва сертификатҳо (Phase 8.2 — Trades, Skills & Certifications).
//
// Сарчашма: `apps/workforce/serializers_qualification.py` +
// `models_qualification.py`.
//
// *** СТАТУСИ СЕРТИФИКАТ ДЕРИВАТИВӢ АСТ ***
// `WorkerCertification.status` дар база нигоҳ дошта НАМЕШАВАД — сервер ҳар
// бор ҳисоб мекунад (revoked > expired > pending_verification >
// expiring_soon > valid). UI онро ҳеҷ гоҳ худаш ҳисоб намекунад.

import type {
  ISODate,
  ISODateTime,
  MaskableString,
  UUID,
  WorkforceAuditFields,
  WorkforceListParams,
} from "./common";

// --- Enum-ҳо ------------------------------------------------------------------

/** `SkillLevel` — тартиби муқоиса дар backend (`SKILL_LEVEL_ORDER`). */
export type SkillLevel = "beginner" | "intermediate" | "advanced" | "expert";

export const SKILL_LEVELS = [
  "beginner",
  "intermediate",
  "advanced",
  "expert",
] as const satisfies readonly SkillLevel[];

/** `CertificationStatus` — деривативӣ, дар база нигоҳ дошта намешавад. */
export type CertificationStatus =
  | "valid"
  | "expiring_soon"
  | "expired"
  | "revoked"
  | "pending_verification";

export const CERTIFICATION_STATUSES = [
  "valid",
  "expiring_soon",
  "expired",
  "revoked",
  "pending_verification",
] as const satisfies readonly CertificationStatus[];

/** `WorkforceQualificationRequirement.Scope`. */
export type QualificationScope =
  | "trade"
  | "task_type"
  | "construction_task"
  | "equipment_type"
  | "project"
  | "site";

export const QUALIFICATION_SCOPES = [
  "trade",
  "task_type",
  "construction_task",
  "equipment_type",
  "project",
  "site",
] as const satisfies readonly QualificationScope[];

/** Марзи «ба қарибӣ мегузарад» — рӯзҳо то `expiry_date` (backend const). */
export const EXPIRING_SOON_DAYS = 30;

// --- Луғатҳо ------------------------------------------------------------------

/** `TradeSerializer` — касби сохтмонӣ (луғати tenant). */
export interface Trade extends WorkforceAuditFields {
  id: UUID;
  code: string;
  name: string;
  description: string;
}

export interface TradeWriteBody {
  code?: string;
  name?: string;
  description?: string;
}

/** `SkillSerializer`. */
export interface Skill extends WorkforceAuditFields {
  id: UUID;
  trade: UUID | null;
  code: string;
  name: string;
}

export interface SkillWriteBody {
  trade?: UUID | null;
  code?: string;
  name?: string;
}

/** `CertificationTypeSerializer`. */
export interface CertificationType extends WorkforceAuditFields {
  id: UUID;
  code: string;
  name: string;
  /** Агар true — сертификат ҳатман `expiry_date` дорад. */
  requires_expiry: boolean;
  /** Мӯҳлати амали одатӣ бо моҳ — танҳо барои pre-fill дар UI. */
  validity_months: number | null;
}

export interface CertificationTypeWriteBody {
  code?: string;
  name?: string;
  requires_expiry?: boolean;
  validity_months?: number | null;
}

// --- Малакаи корманд ----------------------------------------------------------

/**
 * `WorkerSkillSerializer` — ҳам хондан, ҳам навиштан.
 *
 * `verified_by`/`verified_at` танҳо-хонданӣ: онҳоро view ҳангоми флип шудани
 * `verified` мегузорад/тоза мекунад — «кӣ тасдиқ кард» аз клиент қалбакӣ
 * намешавад.
 */
export interface WorkerSkill extends WorkforceAuditFields {
  id: UUID;
  worker: UUID;
  skill: UUID;
  /** `skill.name` — ҷадвал номи малакаро нишон медиҳад, на UUID. */
  skill_name: string;
  level: SkillLevel;
  verified: boolean;
  verified_by: UUID | null;
  verified_at: ISODateTime | null;
  notes: string;
}

export interface WorkerSkillWriteBody {
  worker?: UUID;
  skill?: UUID;
  level?: SkillLevel;
  verified?: boolean;
  notes?: string;
}

/** Бадани `POST worker-skills/` — ҷуфти (worker, skill) ҳатмист. */
export interface WorkerSkillCreateBody extends WorkerSkillWriteBody {
  worker: UUID;
  skill: UUID;
}

// --- Сертификати корманд ------------------------------------------------------

/**
 * `WorkerCertificationSerializer` — намоиш.
 *
 * `certificate_number` бе `view_sensitive` маскшуда (`****XXXX`); `status`
 * деривативӣ.
 */
export interface WorkerCertification extends WorkforceAuditFields {
  id: UUID;
  worker: UUID;
  /** `worker.display_name` — сутуни «корманд» номро нишон медиҳад, на UUID. */
  worker_display: string;
  certification_type: UUID;
  /** PII-и сабук — маскшуда бе `view_sensitive`. */
  certificate_number: MaskableString;
  issued_by: string;
  issued_date: ISODate;
  expiry_date: ISODate | null;
  revoked: boolean;
  revoked_reason: string;
  document: UUID | null;
  verified_by: UUID | null;
  verified_at: ISODateTime | null;
  /** Деривативӣ — ҳеҷ гоҳ дар frontend ҳисоб нашавад. */
  status: CertificationStatus;
  created_by: UUID | null;
  updated_by: UUID | null;
}

/** `WorkerCertificationWriteSerializer`; verify танҳо аз action-и `verify`. */
export interface WorkerCertificationWriteBody {
  worker?: UUID;
  certification_type?: UUID;
  certificate_number?: string;
  issued_by?: string;
  issued_date?: ISODate;
  expiry_date?: ISODate | null;
  revoked?: boolean;
  revoked_reason?: string;
  document?: UUID | null;
}

/** Бадани `POST worker-certifications/`. */
export interface WorkerCertificationCreateBody extends WorkerCertificationWriteBody {
  worker: UUID;
  certification_type: UUID;
  issued_date: ISODate;
}

// --- Талаботи тахассусӣ -------------------------------------------------------

/** `QualificationRequirementSerializer` — хондан ва навиштан як шакл. */
export interface QualificationRequirement extends WorkforceAuditFields {
  id: UUID;
  scope: QualificationScope;
  trade: UUID | null;
  construction_task: UUID | null;
  project: UUID | null;
  equipment_category: UUID | null;
  required_trade: UUID | null;
  required_certification_type: UUID | null;
  required_skill: UUID | null;
  /** Холӣ = ҳар сатҳ кофист; танҳо ҳамроҳи `required_skill` маъно дорад. */
  min_level: SkillLevel | "";
}

export interface QualificationRequirementWriteBody {
  scope?: QualificationScope;
  trade?: UUID | null;
  construction_task?: UUID | null;
  project?: UUID | null;
  equipment_category?: UUID | null;
  required_trade?: UUID | null;
  required_certification_type?: UUID | null;
  required_skill?: UUID | null;
  min_level?: SkillLevel | "";
}

// --- Филтрҳо ------------------------------------------------------------------

export type TradeFilters = WorkforceListParams;

export type SkillFilters = WorkforceListParams & {
  trade?: UUID;
};

export type CertificationTypeFilters = WorkforceListParams & {
  requires_expiry?: boolean;
};

export type WorkerSkillFilters = WorkforceListParams & {
  worker?: UUID;
  skill?: UUID;
  level?: SkillLevel;
  verified?: boolean;
};

export type WorkerCertificationFilters = WorkforceListParams & {
  worker?: UUID;
  certification_type?: UUID;
  revoked?: boolean;
  /** Филтр аз рӯи статуси деривативӣ (annotate дар сервер). */
  status?: CertificationStatus;
  /** Танҳо онҳое, ки то N рӯз мегузаранд (revoked истисно). */
  expiring_within?: number;
};

export type QualificationRequirementFilters = WorkforceListParams & {
  scope?: QualificationScope;
  trade?: UUID;
  construction_task?: UUID;
  project?: UUID;
  equipment_category?: UUID;
  required_trade?: UUID;
  required_certification_type?: UUID;
  required_skill?: UUID;
};

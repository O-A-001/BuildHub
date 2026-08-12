// Феҳристи ХАВФ (Phase 10.5) — луғати категория, хавф, чора, баҳогузорӣ,
// бознигарӣ, таърихи ҳолат ва матритсаи 5×5.
//
// Сарчашма: `models_risk.py`, `serializers_risk.py`, `views_risk.py`,
// `services_risk.py`. Тести `api-client/src/executive/__tests__/contract.test.ts`
// ҳар рӯйхати ин файлро бо худи Python муқоиса мекунад.
//
// *** ЧАРО `exposure` ВА `level` ДАР ҲЕҶ БАДАНИ НАВИШТ НЕСТАНД ***
// `exposure = probability × impact` ва `level` аз остонаҳои константа ҳосил
// мешаванд. Backend онҳоро `read_only` эълон кардааст ВА база бо
// `CheckConstraint` носозгориро рад мекунад. Агар мизоҷ онҳоро мефиристод,
// беҳтарин ҳолат — сарфи назар шудани хомӯшона, бадтарин — 400-и номафҳум.
// Аз ин рӯ онҳо танҳо дар типи ХОНИШ (`ExecutiveRisk`) ҳастанд.
//
// *** ЧАРО `status` ҲАМ ДАР БАДАНИ НАВИШТ НЕСТ ***
// Ҳолат ТАНҲО аз `POST risks/{id}/transition/` ҳаракат мекунад (§110).
// `PATCH`-и оддӣ онро намебинад — вагарна матритсаи гузариш бемаъно мешуд.

import type { ISODate, ISODateTime, UUID } from "../index";

// =============================================================================
// 1. Луғатҳо
// =============================================================================

/** `RiskStatus` — ҳамон тартиби Python. */
export const RISK_STATUSES = [
  "identified",
  "assessing",
  "mitigating",
  "monitoring",
  "accepted",
  "closed",
  "cancelled",
] as const;
export type RiskStatus = (typeof RISK_STATUSES)[number];

/**
 * Хавфи «зинда» (`OPEN_RISK_STATUSES`).
 *
 * Маҳз онҳо ба матритса ва ба KPI мераванд; `closed`/`cancelled` не.
 */
export const OPEN_RISK_STATUSES = [
  "identified",
  "assessing",
  "mitigating",
  "monitoring",
  "accepted",
] as const;

/**
 * Матритсаи гузариш (`services_risk.RISK_TRANSITIONS`).
 *
 * Дар клиент ТАКРОР мешавад, то тугмаи гузариши имконнопазир умуман render
 * нашавад — вале қарори ниҳоӣ ҳамеша аз они сервер аст (422).
 */
export const RISK_TRANSITIONS: Readonly<Record<RiskStatus, readonly RiskStatus[]>> = {
  identified: ["assessing", "cancelled"],
  assessing: ["mitigating", "cancelled"],
  mitigating: ["monitoring", "cancelled"],
  monitoring: ["accepted", "closed", "cancelled"],
  accepted: ["closed", "cancelled"],
  closed: [],
  cancelled: [],
};

/** Гузаришҳое, ки САБАБ талаб мекунанд (`REASON_REQUIRED_STATUSES`). */
export const RISK_REASON_REQUIRED_STATUSES = ["accepted", "closed", "cancelled"] as const;

/** `RiskLevel` — ҳосили `exposure`, на вуруди корбар. */
export const RISK_LEVELS = ["low", "medium", "high", "critical"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

/** `RiskSource` — хавф аз куҷо пайдо шуд. */
export const RISK_SOURCES = [
  "manual",
  "schedule",
  "finance",
  "quality",
  "procurement",
  "workforce",
  "customer",
  "system_rule",
] as const;
export type RiskSource = (typeof RISK_SOURCES)[number];

/** `RiskVisibility` (§108) — `restricted` танҳо бо `executive.view_sensitive`. */
export const RISK_VISIBILITY = ["normal", "restricted"] as const;
export type RiskVisibility = (typeof RISK_VISIBILITY)[number];

/** `MitigationStatus` — ҳолати чораи коҳиш. */
export const MITIGATION_STATUSES = ["planned", "in_progress", "completed", "cancelled"] as const;
export type MitigationStatus = (typeof MITIGATION_STATUSES)[number];

/**
 * Кодҳои СИСТЕМАВИИ луғати категория (`SYSTEM_RISK_CATEGORY_CODES`).
 *
 * Луғат ТАНЗИМШАВАНДА аст: ширкат метавонад категорияи худро илова кунад.
 * Ин рӯйхат кафолати ТАРҶУМА аст, на маҳдудияти вуруд — коди худсохт номи
 * худро аз худи сатри `RiskCategory.name` мегирад.
 */
export const SYSTEM_RISK_CATEGORY_CODES = [
  "schedule",
  "cost",
  "sales",
  "finance",
  "procurement",
  "quality",
  "safety",
  "workforce",
  "customer",
  "legal",
  "technical",
  "external",
  "other",
] as const;
export type SystemRiskCategoryCode = (typeof SYSTEM_RISK_CATEGORY_CODES)[number];

/** Андозаи матритса (`services_risk.MATRIX_SIZE`) — 5×5 = 25 хона. */
export const RISK_MATRIX_SIZE = 5;

/** Ҳудуди `probability`/`impact` — база ҳамонро бо `CheckConstraint` мебандад. */
export const RISK_SCORE_MIN = 1;
export const RISK_SCORE_MAX = 5;

// =============================================================================
// 2. Луғати категория
// =============================================================================

/** Сатри `RiskCategory` (`RiskCategorySerializer`). */
export interface ExecutiveRiskCategory {
  id: UUID;
  code: string;
  name: string;
  sort_order: number;
  is_system: boolean;
  is_active: boolean;
  row_version: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/** Бадани сохтан/таҳрири категория (`RiskCategoryWriteSerializer`). */
export interface ExecutiveRiskCategoryWriteBody {
  /** `^[a-z0-9_]{1,32}$` — ба ҳисобот ва қоидаҳои системавӣ меравад. */
  code: string;
  name: string;
  sort_order?: number;
  is_active?: boolean;
}

/** Филтрҳои `GET /executive/risk-categories/`. */
export type ExecutiveRiskCategoryFilters = {
  is_active?: boolean;
  is_system?: boolean;
  search?: string;
  ordering?: string;
};

// =============================================================================
// 3. Хавф
// =============================================================================

/**
 * Як сатри феҳристи хавф (`RiskSerializer`).
 *
 * `project` ва `portfolio` ҲАРДУ `null` шуда метавонанд: хавфи сатҳи ШИРКАТ
 * ба ягон лоиҳа баста нест.
 */
export interface ExecutiveRisk {
  id: UUID;
  project: UUID | null;
  portfolio: UUID | null;
  title: string;
  description: string;
  category: UUID;
  /** Коди луғат — UI бе пурсиши дуюм тарҷума мекунад. */
  category_code: string;
  probability: number;
  impact: number;
  /** СЕРВЕРӢ: `probability × impact`. Дар бадани навишт НЕСТ. */
  exposure: number;
  /** СЕРВЕРӢ: аз `exposure` бо остонаи константа. */
  level: RiskLevel;
  status: RiskStatus;
  owner: UUID | null;
  identified_at: ISODate;
  review_date: ISODate | null;
  due_date: ISODate | null;
  source: RiskSource;
  /** Калиди қоидаи муҳаррики худкор; барои хавфи дастӣ ҳамеша холӣ. */
  rule_code: string;
  visibility: RiskVisibility;
  closed_at: ISODateTime | null;
  close_reason: string;
  /** Шумораи чораҳои КУШОДА (`planned`/`in_progress`). */
  open_mitigations: number;
  row_version: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/**
 * Бадани сохтан/таҳрири хавф (`RiskWriteSerializer`).
 *
 * `category_code` дода мешавад, на `category` (ID): код қарордоди устувор аст
 * ва ҳамонест, ки қоидаҳои системавӣ истифода мебаранд.
 */
export interface ExecutiveRiskWriteBody {
  title: string;
  description?: string;
  /** `^[a-z0-9_]{1,32}$`. */
  category_code: string;
  /** 1..5 */
  probability: number;
  /** 1..5 */
  impact: number;
  project?: UUID | null;
  portfolio?: UUID | null;
  owner?: UUID | null;
  identified_at?: ISODate;
  review_date?: ISODate | null;
  due_date?: ISODate | null;
  visibility?: RiskVisibility;
}

/** `POST /executive/risks/{id}/assess/` (`RiskAssessWriteSerializer`). */
export interface ExecutiveRiskAssessBody {
  /** 1..5 */
  probability: number;
  /** 1..5 */
  impact: number;
  comment?: string;
}

/**
 * `POST /executive/risks/{id}/transition/` (`RiskTransitionWriteSerializer`).
 *
 * `reason` барои `accepted|closed|cancelled` дар СЕРВИС ҳатмӣ мешавад —
 * бинобар ин UI онро маҳз барои ҳамон се ҳолат талаб мекунад.
 */
export interface ExecutiveRiskTransitionBody {
  to_status: RiskStatus;
  reason?: string;
}

/** Филтрҳои `GET /executive/risks/`. */
export type ExecutiveRiskFilters = {
  status?: RiskStatus | "";
  level?: RiskLevel | "";
  category?: UUID | "";
  project?: UUID | "";
  source?: RiskSource | "";
  visibility?: RiskVisibility | "";
  search?: string;
  ordering?: string;
};

// =============================================================================
// 4. Чора, баҳогузорӣ, бознигарӣ, таърих
// =============================================================================

/** Чораи коҳиш (`RiskMitigationSerializer`) — ЯГОНА зерсатри ТАҲРИРШАВАНДА. */
export interface ExecutiveRiskMitigation {
  id: UUID;
  risk: UUID;
  action: string;
  owner: UUID | null;
  due_date: ISODate | null;
  status: MitigationStatus;
  progress_percent: number;
  /** ФАКТи сервер — вуруд намегирад. */
  completed_at: ISODateTime | null;
  note: string;
  row_version: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/** Бадани чора (`RiskMitigationWriteSerializer`). */
export interface ExecutiveRiskMitigationWriteBody {
  action: string;
  owner?: UUID | null;
  due_date?: ISODate | null;
  status?: MitigationStatus;
  /** 0..100 */
  progress_percent?: number;
  note?: string;
}

/** Як баҳогузорӣ (`RiskAssessmentSerializer`) — сатри ТАҒЙИРНОПАЗИР. */
export interface ExecutiveRiskAssessment {
  id: UUID;
  risk: UUID;
  probability: number;
  impact: number;
  exposure: number;
  comment: string;
  assessed_by: UUID | null;
  assessed_at: ISODateTime;
  created_at: ISODateTime;
}

/** Бознигарии даврӣ (`RiskReviewSerializer`) — ҲАРДУ ҳолат нигоҳ дошта мешавад. */
export interface ExecutiveRiskReview {
  id: UUID;
  risk: UUID;
  old_probability: number;
  new_probability: number;
  old_impact: number;
  new_impact: number;
  comment: string;
  reviewed_by: UUID | null;
  reviewed_at: ISODateTime;
  created_at: ISODateTime;
}

/** Таърихи гузариши ҳолат (`RiskStatusHistorySerializer`) — append-only. */
export interface ExecutiveRiskStatusHistory {
  id: UUID;
  risk: UUID;
  from_status: RiskStatus | "";
  to_status: RiskStatus;
  reason: string;
  actor: UUID | null;
  created_at: ISODateTime;
}

// =============================================================================
// 5. Матритсаи 5×5 (§58)
// =============================================================================

/**
 * Як хонаи матритса (`RiskMatrixCellSerializer`).
 *
 * `risk_ids` барои клик аст: UI аз хона ба рӯйхати ҲАМОН хавфҳо мегузарад.
 */
export interface ExecutiveRiskMatrixCell {
  probability: number;
  impact: number;
  exposure: number;
  level: RiskLevel;
  count: number;
  risk_ids: UUID[];
}

/**
 * `GET /executive/risk-matrix/` (`RiskMatrixSerializer`).
 *
 * `cells` ҲАМЕША 25 хона дорад, ҳатто холӣ — сохтори ҷавоб набояд аз рӯи
 * маълумот тағйир ёбад.
 */
export interface ExecutiveRiskMatrix {
  size: number;
  total: number;
  /** `{low, medium, high, critical}` — ҳамеша ҳар чор калид. */
  levels: Record<RiskLevel, number>;
  cells: ExecutiveRiskMatrixCell[];
}

/** Параметрҳои `GET /executive/risk-matrix/`. */
export type ExecutiveRiskMatrixParams = {
  project?: UUID | "";
  /** КОДи категория, на ID. */
  category?: string;
};

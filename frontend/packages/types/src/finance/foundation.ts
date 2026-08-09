// Пойдевори модули молия (Phase 7.1): танзимот, таснифот, кодҳо, марказҳо ва
// давраҳои молиявӣ.
//
// Сарчашма: `apps/finance/models_foundation.py` +
// `apps/finance/serializers_foundation.py`.

import type {
  FinanceAuditFields,
  FinanceListParams,
  ISODateTime,
  PercentString,
  UUID,
} from "./common";

// --- Enum-ҳо (`TextChoices`-и backend, ҳамон ТАРТИБ) -------------------------

/** `CostCategory.Kind` — таснифи ИҚТИСОДИИ хароҷот. */
export type CostCategoryKind =
  | "material"
  | "labor"
  | "equipment"
  | "subcontract"
  | "professional_service"
  | "permit"
  | "overhead"
  | "other";

export const COST_CATEGORY_KINDS = [
  "material",
  "labor",
  "equipment",
  "subcontract",
  "professional_service",
  "permit",
  "overhead",
  "other",
] as const satisfies readonly CostCategoryKind[];

/**
 * `CostCenter.Kind` — «КУҶО»-и хароҷот (код «БАРОИ ЧӢ»-ро мегӯяд).
 *
 * Маҳз ЯК ҳадафи мувофиқ пур мешавад (`ck_cost_center_kind_target`): сатре,
 * ки ҳам бино ҳам анбор дорад, ҷамъбастро ДУКАРАТА мекард.
 */
export type CostCenterKind =
  | "project"
  | "building"
  | "block"
  | "floor"
  | "wbs"
  | "task"
  | "warehouse"
  | "department";

export const COST_CENTER_KINDS = [
  "project",
  "building",
  "block",
  "floor",
  "wbs",
  "task",
  "warehouse",
  "department",
] as const satisfies readonly CostCenterKind[];

/**
 * `FinancialPeriod.Status`.
 *
 * `closed` бастани КОРӢ аст ва бо `reopen` бармегардад; `locked` бастани
 * НИҲОӢ аст ва бозгашт НАДОРАД — UI набояд тугмаи «reopen»-ро барои давраи
 * `locked` нишон диҳад.
 */
export type FinancialPeriodStatus = "open" | "closed" | "locked";

export const FINANCIAL_PERIOD_STATUSES = [
  "open",
  "closed",
  "locked",
] as const satisfies readonly FinancialPeriodStatus[];

/** Умқи ҳадди аксари дарахти кодҳои хароҷот (`MAX_COST_CODE_DEPTH`, реша = 0). */
export const MAX_COST_CODE_DEPTH = 5;

// --- FinanceSettings ---------------------------------------------------------

/** `FinanceSettingsSerializer` — singleton дар доираи tenant. */
export interface FinanceSettings {
  id: UUID;
  company: UUID;
  /** ISO 4217, маҳз се ҳарфи КАЛОН. */
  default_currency: string;
  /** Фарқи иҷозатшуда дар мутобиқати сеҷониба; `0` = ҳар тафовут рад. */
  invoice_tolerance_percent: PercentString;
  self_approval_allowed: boolean;
  require_po_for_invoice: boolean;
  /** `true` = ӯҳдадории аз буҷет зиёд РАД мешавад, на танҳо огоҳӣ. */
  budget_overrun_block: boolean;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `PATCH settings/{id}/` — ҳамаи майдонҳои навишташавандаи singleton. */
export interface FinanceSettingsUpdateBody {
  default_currency?: string;
  invoice_tolerance_percent?: PercentString;
  self_approval_allowed?: boolean;
  require_po_for_invoice?: boolean;
  budget_overrun_block?: boolean;
}

// --- CostCategory ------------------------------------------------------------

/** `CostCategorySerializer`. */
export interface CostCategory {
  id: UUID;
  code: string;
  name: string;
  kind: CostCategoryKind;
  is_active: boolean;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Воридоти `POST cost-categories/` — ҳамон майдонҳо барои `PATCH`. */
export interface CostCategoryWriteBody {
  code?: string;
  name?: string;
  kind?: CostCategoryKind;
  is_active?: boolean;
}

export type CostCategoryFilters = FinanceListParams & {
  kind?: CostCategoryKind;
  is_active?: boolean;
};

// --- CostCode ----------------------------------------------------------------

/**
 * `CostCodeSerializer` — дарахти self-referencing.
 *
 * `depth` ва `path` кэши СЕРВЕРанд (`services_costcodes` онҳоро менависад):
 * `path` занҷири UUID-и волидайн бо `/` аст ва «ҳамаи наслони ин боб»-ро ба
 * ЯК `LIKE 'prefix%'` табдил медиҳад.
 */
export interface CostCode {
  id: UUID;
  parent: UUID | null;
  code: string;
  name: string;
  description: string;
  /** Таснифи иқтисодӣ ИХТИЁРӢ: бобҳои болоӣ гурӯҳбандии сохторианд. */
  category: UUID | null;
  is_active: boolean;
  display_order: number;
  depth: number;
  path: string;
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * `CostCodeWriteSerializer` — `parent` ТАНҲО ҳангоми сохтан.
 *
 * Кӯчонидан амали ҷудогонаи худро (`move/`) дорад, зеро он зердарахтро низ
 * навсозӣ мекунад (`path`/`depth`) ва инварианти умқро месанҷад.
 */
export interface CostCodeCreateBody {
  parent?: UUID | null;
  code: string;
  name: string;
  description?: string;
  category?: UUID | null;
  is_active?: boolean;
  display_order?: number | null;
}

/** `CostCodeUpdateSerializer` — маҷмӯи холӣ рад мешавад (400). */
export interface CostCodeUpdateBody {
  code?: string;
  name?: string;
  description?: string;
  category?: UUID | null;
  is_active?: boolean;
  display_order?: number;
}

/** `CostCodeMoveSerializer` — `parent: null` = ба реша. */
export interface CostCodeMoveBody {
  parent?: UUID | null;
  reason?: string;
}

/** `CostCodeArchiveSerializer` — ҳам барои `archive/`, ҳам `restore/`. */
export interface CostCodeArchiveBody {
  reason?: string;
}

/** `CostCodeTreeNodeSerializer` — гиреҳи рекурсивии `GET cost-codes/tree/`. */
export interface CostCodeTreeNode {
  id: UUID;
  code: string;
  name: string;
  parent: UUID | null;
  category: UUID | null;
  depth: number;
  display_order: number;
  is_active: boolean;
  archived_at: ISODateTime | null;
  row_version: number;
  children: CostCodeTreeNode[];
}

export type CostCodeFilters = FinanceListParams & {
  parent?: UUID;
  category?: UUID;
  is_active?: boolean;
  depth?: number;
};

// --- CostCenter --------------------------------------------------------------

/**
 * `CostCenterSerializer`.
 *
 * ПУРРА хонданист: ҳадаф пас аз сохтан ТАҒЙИРНОПАЗИР аст ва танҳо
 * `label`/`is_active` навсозӣ мешаванд — вагарна ҷамъбасти таърихӣ ба
 * ҳадафи дигар мекӯчид.
 */
export interface CostCenter {
  id: UUID;
  kind: CostCenterKind;
  project: UUID | null;
  building: UUID | null;
  block: UUID | null;
  floor: UUID | null;
  wbs_node: UUID | null;
  task: UUID | null;
  warehouse: UUID | null;
  department: string;
  /** Нишонаи хондашаванда — дар қабати service сохта мешавад. */
  label: string;
  is_active: boolean;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `CostCenterWriteSerializer` — маҳз ЯК ҳадаф мувофиқи `kind` пур мешавад. */
export interface CostCenterCreateBody {
  kind: CostCenterKind;
  project?: UUID | null;
  building?: UUID | null;
  block?: UUID | null;
  floor?: UUID | null;
  wbs_node?: UUID | null;
  task?: UUID | null;
  warehouse?: UUID | null;
  department?: string;
  label?: string;
  is_active?: boolean;
}

/** `CostCenterUpdateSerializer` — ҳадаф даст намехӯрад. */
export interface CostCenterUpdateBody {
  label?: string;
  is_active?: boolean;
}

export type CostCenterFilters = FinanceListParams & {
  kind?: CostCenterKind;
  project?: UUID;
  is_active?: boolean;
};

// --- FinancialPeriod ---------------------------------------------------------

/**
 * `FinancialPeriodSerializer`.
 *
 * Набудани сатри давра маънои «давра идора намешавад» дорад — яъне КУШОДА.
 */
export interface FinancialPeriod {
  id: UUID;
  year: number;
  month: number;
  status: FinancialPeriodStatus;
  closed_at: ISODateTime | null;
  locked_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `FinancialPeriodWriteSerializer` — давраи нав ҳамеша `open` аст. */
export interface FinancialPeriodCreateBody {
  year: number;
  month: number;
}

/** `FinancialPeriodActionSerializer` — `close/`, `reopen/`, `lock/`. */
export interface FinancialPeriodActionBody {
  reason?: string;
}

export type FinancialPeriodFilters = FinanceListParams & {
  year?: number;
  month?: number;
  status?: FinancialPeriodStatus;
};

// --- Ҷамъбасти аудитии умумӣ -------------------------------------------------

/** Ҳамон `_AUDIT_FIELDS`-и serializer-ҳо — барои истинод аз доменҳои дигар. */
export type FinanceFoundationAudit = FinanceAuditFields;

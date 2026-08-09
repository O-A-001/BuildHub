// Шартномаи ЛОИҲА ва ledger-и ӯҳдадорӣ (Phase 7.4).
//
// *** ФАРҚИ `ProjectContract` АЗ `procurement.SupplierContract` ***
// `SupplierContract` шартномаи ЧОРЧӯБАВӢ бо таъминкунанда аст ва ба ҳеҷ
// лоиҳа тааллуқ надорад; `ProjectContract` ӯҳдадории МОЛИЯВИИ як ЛОИҲА аст —
// маблағаш ба буҷети ҳамон лоиҳа зада мешавад ва тасдиқаш `Commitment`
// месозад. `source_supplier_contract` ин ду ҷаҳонро пайваст мекунад, вале
// ҳеҷ гоҳ якеро ба дигаре табдил намедиҳад.
//
// Сарчашма: `apps/finance/models_contract.py` +
// `apps/finance/serializers_contract.py` + `services_contract.contract_summary`.

import type {
  FinanceGeneratedAt,
  FinanceListParams,
  ISODate,
  ISODateTime,
  MoneyString,
  PercentString,
  QuantityString,
  UnitRateString,
  UUID,
} from "./common";

// --- Enum-ҳо -----------------------------------------------------------------

export type ContractType =
  | "supplier"
  | "subcontractor"
  | "consultant"
  | "service"
  | "equipment_rental"
  | "other";

export const CONTRACT_TYPES = [
  "supplier",
  "subcontractor",
  "consultant",
  "service",
  "equipment_rental",
  "other",
] as const satisfies readonly ContractType[];

/** `ProjectContract.Status`. */
export type ProjectContractStatus =
  | "draft"
  | "submitted"
  | "approved"
  | "active"
  | "suspended"
  | "completed"
  | "terminated"
  | "cancelled";

export const PROJECT_CONTRACT_STATUSES = [
  "draft",
  "submitted",
  "approved",
  "active",
  "suspended",
  "completed",
  "terminated",
  "cancelled",
] as const satisfies readonly ProjectContractStatus[];

/**
 * `LIVE_CONTRACT_STATUSES` — ҳолатҳое, ки шартнома дар онҳо ӯҳдадории ЗИНДА
 * дорад (маблағаш ба буҷет зада мешавад).
 */
export const LIVE_CONTRACT_STATUSES = [
  "approved",
  "active",
  "suspended",
] as const satisfies readonly ProjectContractStatus[];

/** `ContractMilestone.Status` — гузариш ба қафо НЕСТ. */
export type ContractMilestoneStatus = "pending" | "achieved" | "invoiced" | "paid";

export const CONTRACT_MILESTONE_STATUSES = [
  "pending",
  "achieved",
  "invoiced",
  "paid",
] as const satisfies readonly ContractMilestoneStatus[];

/** `Commitment.SourceType` — чор манбаи ӯҳдадорӣ дар ЯК ledger. */
export type CommitmentSourceType = "purchase_order" | "contract" | "change_order" | "manual";

export const COMMITMENT_SOURCE_TYPES = [
  "purchase_order",
  "contract",
  "change_order",
  "manual",
] as const satisfies readonly CommitmentSourceType[];

/** `Commitment.Status`. */
export type CommitmentStatus = "active" | "partially_released" | "released" | "cancelled";

export const COMMITMENT_STATUSES = [
  "active",
  "partially_released",
  "released",
  "cancelled",
] as const satisfies readonly CommitmentStatus[];

// --- ProjectContractLine -----------------------------------------------------

/** `ProjectContractLineSerializer` — `amount` СЕРВЕР-ҳисоб. */
export interface ProjectContractLine {
  id: UUID;
  contract: UUID;
  cost_code: UUID;
  description: string;
  quantity: QuantityString | null;
  unit: string;
  unit_rate: UnitRateString | null;
  amount: MoneyString;
  wbs_node: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `ProjectContractLineWriteSerializer` — сатр дар дохили `POST contracts/`. */
export interface ProjectContractLineNestedBody {
  cost_code: UUID;
  description?: string;
  quantity?: QuantityString | null;
  unit?: string;
  unit_rate: UnitRateString;
  wbs_node?: UUID | null;
}

/** `ProjectContractLineCreateSerializer` — ҳамон воридот + `contract`. */
export interface ProjectContractLineCreateBody {
  contract: UUID;
  cost_code: UUID;
  description?: string;
  quantity?: QuantityString | null;
  unit?: string;
  unit_rate: UnitRateString;
  wbs_node?: UUID | null;
}

/** `ProjectContractLineUpdateSerializer` — танҳо дар шартномаи `draft`. */
export interface ProjectContractLineUpdateBody {
  cost_code?: UUID;
  description?: string;
  quantity?: QuantityString | null;
  unit?: string;
  unit_rate?: UnitRateString;
  wbs_node?: UUID | null;
}

export type ProjectContractLineFilters = FinanceListParams & {
  contract?: UUID;
  cost_code?: UUID;
  wbs_node?: UUID;
};

// --- ContractRetention -------------------------------------------------------

/**
 * `ContractRetentionSerializer` — ТАНҲО пайгирӣ, ҳеҷ муҳосибот.
 *
 * `retention_amount` СЕРВЕР-ҳисоб аст (`current_value × retention_percent`);
 * танҳо `released_amount`/`notes` навишташавандаанд. Сатр ба шартнома
 * ЯКТОӢ аст.
 */
export interface ContractRetention {
  id: UUID;
  contract: UUID;
  retention_amount: MoneyString;
  released_amount: MoneyString;
  notes: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

// --- ProjectContract ---------------------------------------------------------

/**
 * `ProjectContractSerializer` — ПУРРА хонданӣ.
 *
 * `number` рақами ДОХИЛИИ BuildHub (`CON-2026-000001`), `contract_number`
 * рақами ҲУҶҶАТИ КОҒАЗӢ. `current_value` кэши СЕРВЕР аст:
 * `original_value + Σ(value_delta-и revision-ҳои татбиқшуда)`.
 */
export interface ProjectContract {
  id: UUID;
  project: UUID;
  contract_type: ContractType;
  counterparty_supplier: UUID | null;
  counterparty_name: string;
  /** Ном аз кадом манбае, ки пур шудааст (`counterparty_label`-и property). */
  counterparty_label: string;
  contract_number: string;
  number: string;
  title: string;
  currency: string;
  start_date: ISODate;
  end_date: ISODate | null;
  original_value: MoneyString;
  current_value: MoneyString;
  retention_percent: PercentString;
  payment_terms: string;
  status: ProjectContractStatus;
  file: UUID | null;
  source_supplier_contract: UUID | null;
  lines: ProjectContractLine[];
  /** `null` то аввалин ҳисоби нигоҳдошт. */
  retention: ContractRetention | null;
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `ProjectContractCreateSerializer` — ҳолати нав ҳамеша `draft`. */
export interface ProjectContractCreateBody {
  project: UUID;
  contract_type?: ContractType;
  counterparty_supplier?: UUID | null;
  counterparty_name?: string;
  contract_number: string;
  title: string;
  currency?: string;
  start_date: ISODate;
  end_date?: ISODate | null;
  original_value: MoneyString;
  retention_percent?: PercentString;
  payment_terms?: string;
  file?: UUID | null;
  source_supplier_contract?: UUID | null;
  lines?: ProjectContractLineNestedBody[];
}

/**
 * `ProjectContractUpdateSerializer` — ТАНҲО дар `draft`.
 *
 * `original_value` ин ҷо ҳаст, зеро дар draft шартнома ҳанӯз имзо нашудааст;
 * пас аз тасдиқ тағйир танҳо тавассути `revise/` меравад.
 */
export interface ProjectContractUpdateBody {
  contract_type?: ContractType;
  counterparty_supplier?: UUID | null;
  counterparty_name?: string;
  contract_number?: string;
  title?: string;
  start_date?: ISODate;
  end_date?: ISODate | null;
  original_value?: MoneyString;
  retention_percent?: PercentString;
  payment_terms?: string;
  file?: UUID | null;
}

export type ProjectContractFilters = FinanceListParams & {
  status?: ProjectContractStatus;
  project?: UUID;
  contract_type?: ContractType;
  counterparty_supplier?: UUID;
  currency?: string;
};

// --- ContractRevision --------------------------------------------------------

/**
 * `ContractRevisionSerializer` — ЯГОНА роҳи тағйири маблағи шартнома.
 *
 * `value_delta` метавонад МАНФӢ бошад (камкунии ҳаҷм). `applied` ҷудо аст:
 * revision-и сабтшуда, вале татбиқнашуда ба `current_value` зада намешавад.
 */
export interface ContractRevision {
  id: UUID;
  contract: UUID;
  sequence: number;
  reason: string;
  value_delta: MoneyString;
  snapshot: Record<string, unknown>;
  approved_by: UUID | null;
  applied: boolean;
  created_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `ContractReviseSerializer` — `POST contracts/{id}/revise/`. */
export interface ContractReviseBody {
  reason: string;
  value_delta: MoneyString;
}

/** `ContractRevisionCreateSerializer` — ҳамон амал тавассути реестри худ. */
export interface ContractRevisionCreateBody {
  contract: UUID;
  reason: string;
  value_delta: MoneyString;
}

/** Ҷавоби `revise/`: ҳам сабти revision, ҳам шартномаи навшуда. */
export interface ContractReviseResult {
  revision: ContractRevision;
  contract: ProjectContract;
}

export type ContractRevisionFilters = FinanceListParams & {
  contract?: UUID;
  applied?: boolean;
};

// --- ContractMilestone -------------------------------------------------------

/** `ContractMilestoneSerializer`. */
export interface ContractMilestone {
  id: UUID;
  contract: UUID;
  name: string;
  due_date: ISODate;
  amount: MoneyString;
  status: ContractMilestoneStatus;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `ContractMilestoneWriteSerializer` — ҳолати нав ҳамеша `pending`. */
export interface ContractMilestoneCreateBody {
  contract: UUID;
  name: string;
  due_date: ISODate;
  amount: MoneyString;
}

/** `ContractMilestoneUpdateSerializer` — `status` аз матритсаи гузариш. */
export interface ContractMilestoneUpdateBody {
  name?: string;
  due_date?: ISODate;
  amount?: MoneyString;
  status?: ContractMilestoneStatus;
  reason?: string;
}

export type ContractMilestoneFilters = FinanceListParams & {
  contract?: UUID;
  status?: ContractMilestoneStatus;
};

// --- Commitment --------------------------------------------------------------

/**
 * `CommitmentSerializer` — ledger-и «ваъда додаем, вале ҳанӯз напардохтем».
 *
 * ПУРРА хонданӣ: сатр танҳо аз манбаи худ (PO/шартнома/CO) таваллуд мешавад.
 * `(source_type, source_id)` дар сатҳи БАЗА ЯГОНА аст — ҳимоя аз ҳисоби
 * дукарата. `open_amount = current_amount − released_amount` (барои
 * `cancelled` ҳамеша `"0.00"`).
 */
export interface Commitment {
  id: UUID;
  project: UUID;
  cost_code: UUID | null;
  source_type: CommitmentSourceType;
  source_id: UUID;
  original_amount: MoneyString;
  current_amount: MoneyString;
  released_amount: MoneyString;
  open_amount: MoneyString;
  committed_at: ISODateTime;
  status: CommitmentStatus;
  currency: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `CommitmentReleaseSerializer` — озодкунии қисмӣ ё пурра. */
export interface CommitmentReleaseBody {
  amount: MoneyString;
  reason?: string;
}

export type CommitmentFilters = FinanceListParams & {
  project?: UUID;
  cost_code?: UUID;
  source_type?: CommitmentSourceType;
  status?: CommitmentStatus;
  currency?: string;
};

// --- Ҷамъбаст ----------------------------------------------------------------

/**
 * Ҷавоби `GET contracts/{id}/summary/`
 * (`services_contract.contract_summary`).
 *
 * `commitment_id`/`commitment_open` `null`-анд, то шартнома тасдиқ нашавад —
 * ӯҳдадорӣ маҳз дар лаҳзаи тасдиқ таваллуд мешавад.
 */
export interface ContractSummary extends FinanceGeneratedAt {
  lines_total: MoneyString;
  milestones_total: MoneyString;
  commitment_id: UUID | null;
  commitment_open: MoneyString | null;
}

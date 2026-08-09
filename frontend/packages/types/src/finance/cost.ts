// Хароҷоти ВОҚЕӢ, тақсим ва интиқоли он (Phase 7.6).
//
// *** МАСЪАЛАИ МАРКАЗӢ: ҲИСОБИ ДУКАРАТА ***
// Дар як лоиҳа ЧОР ченаки пул ҳаст ва онҳо ҲЕҶ ГОҲ бо ҳам ҷамъ намешаванд:
// `committed` (ваъда), `accrual` (мол омад, ҳисобнома ҳанӯз не), `actual`
// (ҳисобномаи тасдиқшуда) ва `cash` (пул аз касса баромад). Ҳамон хариди
// 10 000 сомонӣ ҳар чорро мебинад — ҷамъи онҳо 40 000 медиҳад, ки дурӯғ аст.
// Барои ҳамин `ProjectCostSummary` калиди «ҷамъи умумӣ» НАДОРАД ва UI бояд
// ҳамеша ОШКОРО як ченакро интихоб кунад.
//
// Сарчашма: `apps/finance/models_cost.py` + `apps/finance/serializers_cost.py`
// + `services_cost.project_cost_summary`.

import type {
  FinanceGeneratedAt,
  FinanceListParams,
  ISODate,
  ISODateTime,
  MoneyString,
  PercentString,
  QuantityString,
  UUID,
} from "./common";

// --- Enum-ҳо -----------------------------------------------------------------

/** `ProjectCostTransaction.SourceType`. */
export type CostSourceType =
  | "goods_receipt"
  | "vendor_invoice"
  | "payment"
  | "material_consumption"
  | "equipment_usage"
  | "manual";

export const COST_SOURCE_TYPES = [
  "goods_receipt",
  "vendor_invoice",
  "payment",
  "material_consumption",
  "equipment_usage",
  "manual",
] as const satisfies readonly CostSourceType[];

/**
 * `ProjectCostTransaction.Basis` — ЧЕНАК.
 *
 * Пешфарз НАДОРАД: «ин рақам қарзи эҳтимолист, хароҷоти воқеист ё ҳаракати
 * пул?» саволест, ки танҳо одам ҷавоб медиҳад, ва пешфарзи хомӯш маҳз ҷои
 * пайдоиши ҳисоби дукарата мебуд.
 */
export type CostBasis = "accrual" | "actual" | "cash";

export const COST_BASES = ["accrual", "actual", "cash"] as const satisfies readonly CostBasis[];

/**
 * `ProjectCostTransaction.Status`.
 *
 * `pending` ягона ҳолати ТАҲРИРШАВАНДА аст. Сторно сатри НАВи манфӣ месозад
 * ва аслиро `reversed` мекунад — ҳарду дар ledger МЕМОНАНД, то ҷуфт маҳз ба
 * сифр афтад (ниг. `LEDGER_COST_STATUSES`).
 */
export type CostTransactionStatus = "pending" | "posted" | "reversed";

export const COST_TRANSACTION_STATUSES = [
  "pending",
  "posted",
  "reversed",
] as const satisfies readonly CostTransactionStatus[];

/** `LEDGER_STATUSES` — сатр ба ҷамъбасти ledger дохил мешавад. */
export const LEDGER_COST_STATUSES = [
  "posted",
  "reversed",
] as const satisfies readonly CostTransactionStatus[];

/**
 * `CostTransfer.Status`.
 *
 * Бе ҳолати миёнаи `approved` ҳар кас метавонист хароҷотро байни кодҳо
 * кӯчонад ва аз ҳадди буҷети як код халос шавад.
 */
export type CostTransferStatus = "draft" | "approved" | "applied";

export const COST_TRANSFER_STATUSES = [
  "draft",
  "approved",
  "applied",
] as const satisfies readonly CostTransferStatus[];

// --- CostAllocation ----------------------------------------------------------

/**
 * `CostAllocationSerializer` — `percentage` СЕРВЕР-ҳисоб
 * (`amount / transaction.amount × 100`).
 *
 * ИНВАРИАНТ: `Σ allocations ≤ transaction.amount`. Тақсими ҚИСМАН иҷозат
 * аст — маҳз барои ҳамин `unallocated_amount` дар транзаксия ҳаст.
 */
export interface CostAllocation {
  id: UUID;
  transaction: UUID;
  cost_code: UUID;
  wbs_node: UUID | null;
  building: UUID | null;
  task: UUID | null;
  amount: MoneyString;
  percentage: PercentString | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `CostAllocationRowSerializer` — як сатри тақсим дар дохили `allocations/`. */
export interface CostAllocationRowBody {
  cost_code: UUID;
  wbs_node?: UUID | null;
  building?: UUID | null;
  task?: UUID | null;
  amount: MoneyString;
}

/** `CostAllocationCreateSerializer` — ҳамон сатр + `transaction`. */
export interface CostAllocationCreateBody {
  transaction: UUID;
  cost_code: UUID;
  wbs_node?: UUID | null;
  building?: UUID | null;
  task?: UUID | null;
  amount: MoneyString;
}

/** `CostAllocateSerializer` — тақсими яквақтаи чанд сатр дар ЯК транзаксия. */
export interface CostAllocateBody {
  allocations: CostAllocationRowBody[];
}

/** `CostAllocationUpdateSerializer`. */
export interface CostAllocationUpdateBody {
  cost_code?: UUID;
  wbs_node?: UUID | null;
  building?: UUID | null;
  task?: UUID | null;
  amount?: MoneyString;
}

export type CostAllocationFilters = FinanceListParams & {
  transaction?: UUID;
  cost_code?: UUID;
  wbs_node?: UUID;
  building?: UUID;
  task?: UUID;
};

// --- ProjectCostTransaction --------------------------------------------------

/**
 * `ProjectCostTransactionSerializer`.
 *
 * `amount` метавонад МАНФӢ бошад — маҳз сатри сторно ва тарафи «аз»-и
 * интиқол. `quantity` ишораи маблағро такрор мекунад (сторнои «10 тонна»
 * миқдори манфӣ дорад), бинобар ин шарти он «сифр не», на «мусбат».
 *
 * `source_id` барои сабти дастӣ, сатри сторно ва сатрҳои интиқол `null` аст:
 * вагарна онҳо ба қулфи зидди ҳисоби дукарата мезаданд.
 */
export interface ProjectCostTransaction {
  id: UUID;
  project: UUID;
  cost_code: UUID;
  category: UUID | null;
  source_type: CostSourceType;
  source_id: UUID | null;
  basis: CostBasis;
  transaction_date: ISODate;
  currency: string;
  amount: MoneyString;
  quantity: QuantityString | null;
  description: string;
  status: CostTransactionStatus;
  posted_at: ISODateTime | null;
  reversed_by: UUID | null;
  wbs_node: UUID | null;
  building: UUID | null;
  allocations: CostAllocation[];
  allocated_amount: MoneyString;
  unallocated_amount: MoneyString;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `ProjectCostTransactionCreateSerializer` — сабти ДАСТӢ; `basis` ҲАТМӢ. */
export interface ProjectCostTransactionCreateBody {
  project: UUID;
  cost_code: UUID;
  category?: UUID | null;
  basis: CostBasis;
  source_type?: CostSourceType;
  source_id?: UUID | null;
  transaction_date: ISODate;
  currency?: string;
  amount: MoneyString;
  quantity?: QuantityString | null;
  description?: string;
  wbs_node?: UUID | null;
  building?: UUID | null;
}

/**
 * `ProjectCostTransactionUpdateSerializer` — ТАНҲО дар `pending`.
 *
 * `basis`/`source_type`/`source_id` НЕСТанд: иваз кардани онҳо маҳдудияти
 * ягонагиро давр мезад ва ҳамон манбаъ дар ду ченак пайдо мешуд.
 */
export interface ProjectCostTransactionUpdateBody {
  cost_code?: UUID;
  category?: UUID | null;
  transaction_date?: ISODate;
  currency?: string;
  amount?: MoneyString;
  quantity?: QuantityString | null;
  description?: string;
  wbs_node?: UUID | null;
  building?: UUID | null;
}

/** `CostReverseSerializer` — сабаб ҲАТМӢ; сана пешфарз имрӯз. */
export interface CostReverseBody {
  reason: string;
  reversal_date?: ISODate | null;
}

export type ProjectCostTransactionFilters = FinanceListParams & {
  project?: UUID;
  cost_code?: UUID;
  category?: UUID;
  basis?: CostBasis;
  source_type?: CostSourceType;
  status?: CostTransactionStatus;
  currency?: string;
  wbs_node?: UUID;
  building?: UUID;
};

// --- CostTransfer ------------------------------------------------------------

/**
 * `CostTransferSerializer`.
 *
 * `apply/` сатри аслиро ДАСТ НАМЕЗАНАД: ду сатри НАВ месозад (`−amount` аз
 * коди кӯҳна, `+amount` ба коди нав). Ҷамъи умумии лоиҳа тағйир намеёбад.
 */
export interface CostTransfer {
  id: UUID;
  project: UUID;
  from_cost_code: UUID;
  to_cost_code: UUID;
  from_wbs: UUID | null;
  to_wbs: UUID | null;
  amount: MoneyString;
  currency: string;
  transfer_date: ISODate;
  reason: string;
  status: CostTransferStatus;
  approved_by: UUID | null;
  approved_at: ISODateTime | null;
  applied_at: ISODateTime | null;
  from_transaction: UUID | null;
  to_transaction: UUID | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `CostTransferCreateSerializer` — `reason` ҲАТМӢ (дар БАЗА низ). */
export interface CostTransferCreateBody {
  project: UUID;
  from_cost_code: UUID;
  to_cost_code: UUID;
  from_wbs?: UUID | null;
  to_wbs?: UUID | null;
  amount: MoneyString;
  currency?: string;
  transfer_date?: ISODate | null;
  reason: string;
}

export type CostTransferFilters = FinanceListParams & {
  project?: UUID;
  status?: CostTransferStatus;
  from_cost_code?: UUID;
  to_cost_code?: UUID;
  currency?: string;
};

// --- Ҷамъбасти хароҷоти лоиҳа ------------------------------------------------

/** Параметрҳои `GET cost-transactions/summary/` — `project` ҲАТМӢ. */
export type ProjectCostSummaryQuery = {
  project: UUID;
};

/**
 * Ҷавоби `GET cost-transactions/summary/`
 * (`services_cost.project_cost_summary`).
 *
 * ЧОР ченаки ҶУДО + `unallocated`. Ҳеҷ калиди «ҷамъи умумӣ» НЕСТ ва UI
 * набояд онро худаш созад — ниг. шарҳи сарлавҳаи файл.
 */
export interface ProjectCostSummary extends FinanceGeneratedAt {
  project_id: UUID;
  /** Ӯҳдадории КУШОДА: `current − released`-и `Commitment`. */
  committed: MoneyString;
  accrual: MoneyString;
  actual: MoneyString;
  cash: MoneyString;
  /** Қисми ledger, ки ҳанӯз ба кодҳои хароҷот тақсим нашудааст. */
  unallocated: MoneyString;
}

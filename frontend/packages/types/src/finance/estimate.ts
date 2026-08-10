// Смета ва BOQ (Phase 7.3) — ЯК меъморӣ, фарқ танҳо дар `kind`.
//
// Сарчашма: `apps/finance/models_estimate.py` +
// `apps/finance/serializers_estimate.py` + `services_estimate.compare`.

import type {
  FinanceListParams,
  ISODateTime,
  MoneyString,
  PercentString,
  QuantityString,
  UnitRateString,
  UUID,
} from "./common";

// --- Enum-ҳо -----------------------------------------------------------------

/** `Estimate.Status` — ҳамон lifecycle-и буҷет. */
export type EstimateStatus = "draft" | "submitted" | "approved" | "superseded" | "cancelled";

export const ESTIMATE_STATUSES = [
  "draft",
  "submitted",
  "approved",
  "superseded",
  "cancelled",
] as const satisfies readonly EstimateStatus[];

/**
 * `Estimate.Kind` — смета (арзёбии дохилӣ) ё BOQ (ҳуҷҷати тендерӣ).
 *
 * Дар як лоиҳа маҳз ЯК ҳуҷҷати `approved` барои ҲАР `kind` зинда аст.
 */
export type EstimateKind = "estimate" | "boq";

export const ESTIMATE_KINDS = ["estimate", "boq"] as const satisfies readonly EstimateKind[];

/** Ҳолати сатр дар муқоисаи ду версия (`services_estimate._row_status`). */
export type EstimateCompareRowStatus = "added" | "removed" | "changed" | "same";

export const ESTIMATE_COMPARE_ROW_STATUSES = [
  "added",
  "removed",
  "changed",
  "same",
] as const satisfies readonly EstimateCompareRowStatus[];

// --- EstimateSection ---------------------------------------------------------

/** `EstimateSectionSerializer` — бахш ҷамъи худро НАДОРАД (як манбаи ҳақиқат). */
export interface EstimateSection {
  id: UUID;
  estimate: UUID;
  code: string;
  name: string;
  sort_order: number;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Воридоти `POST estimate-sections/` — ҳамон майдонҳо барои `PATCH`. */
export interface EstimateSectionWriteBody {
  estimate?: UUID;
  code?: string;
  name?: string;
  sort_order?: number;
}

export type EstimateSectionFilters = FinanceListParams & {
  estimate?: UUID;
};

// --- EstimateItem ------------------------------------------------------------

/**
 * `EstimateItemSerializer`.
 *
 * Формула: `amount = quantity × (1 + waste_percentage / 100) × unit_rate`.
 * Бар хилофи `BudgetLine`, ин ҷо `quantity` ва `unit_rate` ҲАТМИАНД: сатри
 * «яклухт» ба смета тааллуқ надорад, он ба буҷет меравад.
 */
export interface EstimateItem {
  id: UUID;
  estimate: UUID;
  section: UUID | null;
  cost_code: UUID;
  description: string;
  quantity: QuantityString;
  uom: string;
  unit_rate: UnitRateString;
  /** Ҳадарравии мавод дар САТҲИ САТР: бетон ~2%, сафолпӯшӣ ~10%. */
  waste_percentage: PercentString;
  amount: MoneyString;
  building: UUID | null;
  wbs_node: UUID | null;
  sort_order: number;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `EstimateItemWriteSerializer` — `amount` танҳо барои САНҶИШ қабул мешавад. */
export interface EstimateItemCreateBody {
  estimate: UUID;
  section?: UUID | null;
  cost_code: UUID;
  description?: string;
  quantity: QuantityString;
  uom?: string;
  unit_rate: UnitRateString;
  waste_percentage?: PercentString;
  amount?: MoneyString | null;
  building?: UUID | null;
  wbs_node?: UUID | null;
  sort_order?: number;
}

/** `EstimateItemNestedSerializer` — сатр дар дохили `POST estimates/`. */
export interface EstimateItemNestedBody {
  cost_code: UUID;
  description?: string;
  quantity: QuantityString;
  uom?: string;
  unit_rate: UnitRateString;
  waste_percentage?: PercentString;
  amount?: MoneyString | null;
  building?: UUID | null;
  wbs_node?: UUID | null;
  sort_order?: number;
}

/** `EstimateItemUpdateSerializer` — `estimate` иваз намешавад. */
export interface EstimateItemUpdateBody {
  section?: UUID | null;
  cost_code?: UUID;
  description?: string;
  quantity?: QuantityString;
  uom?: string;
  unit_rate?: UnitRateString;
  waste_percentage?: PercentString;
  amount?: MoneyString | null;
  building?: UUID | null;
  wbs_node?: UUID | null;
  sort_order?: number;
}

export type EstimateItemFilters = FinanceListParams & {
  estimate?: UUID;
  section?: UUID;
  cost_code?: UUID;
  building?: UUID;
  wbs_node?: UUID;
};

// --- Estimate ----------------------------------------------------------------

/** `EstimateSerializer` — ПУРРА хонданӣ; `total` ҳисоби СЕРВЕР. */
export interface Estimate {
  id: UUID;
  project: UUID;
  number: string;
  name: string;
  kind: EstimateKind;
  currency: string;
  status: EstimateStatus;
  version: number;
  total: MoneyString;
  prepared_by: UUID | null;
  reviewed_by: UUID | null;
  approved_by: UUID | null;
  approved_at: ISODateTime | null;
  superseded_by: UUID | null;
  notes: string;
  sections: EstimateSection[];
  items: EstimateItem[];
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `EstimateCreateSerializer` — `number`/`status`/`version` аз сервер. */
export interface EstimateCreateBody {
  project: UUID;
  name: string;
  kind?: EstimateKind;
  currency?: string;
  notes?: string;
  items?: EstimateItemNestedBody[];
}

/** `EstimateUpdateSerializer`. */
export interface EstimateUpdateBody {
  name?: string;
  currency?: string;
  notes?: string;
  reviewed_by?: UUID | null;
}

/** `EstimateCompareSerializer` — `?other=<uuid>` -и ҳамон лоиҳа. */
export type EstimateCompareQuery = {
  other: UUID;
};

/** `EstimateBudgetDraftSerializer` — ном ихтиёрӣ; натиҷа ҳамеша `draft`. */
export interface EstimateBudgetDraftBody {
  name?: string;
}

export type EstimateFilters = FinanceListParams & {
  status?: EstimateStatus;
  project?: UUID;
  kind?: EstimateKind;
  currency?: string;
  version?: number;
};

// --- Муқоисаи ду версия ------------------------------------------------------

/** Сарлавҳаи кӯтоҳи як тарафи муқоиса. */
export interface EstimateCompareSide {
  id: UUID;
  number: string;
  version: number;
  kind: EstimateKind;
  total: MoneyString;
}

/** Тафовути як ченак: қимати ҳарду тараф ва фарқи онҳо — ҳамааш САТР. */
export interface EstimateCompareDelta {
  first: string;
  second: string;
  delta: string;
}

/** Як сатри муқоиса — калид `cost_code`. */
export interface EstimateCompareRow {
  cost_code_id: UUID;
  cost_code: string;
  name: string;
  status: EstimateCompareRowStatus;
  quantity: EstimateCompareDelta;
  unit_rate: EstimateCompareDelta;
  amount: EstimateCompareDelta;
}

/** Ҷавоби `GET estimates/{id}/compare/?other=<uuid>`. */
export interface EstimateComparison {
  first: EstimateCompareSide;
  second: EstimateCompareSide;
  total_delta: MoneyString;
  rows: EstimateCompareRow[];
}

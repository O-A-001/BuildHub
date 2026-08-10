// Буҷети лоиҳа (Phase 7.2): версия, сатрҳо ва snapshot-и тағйирнопазир.
//
// Сарчашма: `apps/finance/models_budget.py` + `apps/finance/serializers_budget.py`.

import type {
  FinanceListParams,
  ISODateTime,
  MoneyString,
  QuantityString,
  UnitRateString,
  UUID,
} from "./common";

// --- Enum-ҳо -----------------------------------------------------------------

/**
 * `ProjectBudget.Status`.
 *
 * Буҷети тасдиқшуда ТАҲРИР НАМЕШАВАД: ислоҳ танҳо тавассути
 * `create-revision/` меравад ва версияи кӯҳна `superseded` мешавад. Дар як
 * лоиҳа маҳз ЯК версияи `approved` зинда аст (инварианти сатҳи БАЗА).
 */
export type BudgetStatus = "draft" | "submitted" | "approved" | "superseded" | "cancelled";

export const BUDGET_STATUSES = [
  "draft",
  "submitted",
  "approved",
  "superseded",
  "cancelled",
] as const satisfies readonly BudgetStatus[];

/** `BudgetLineSource` — аз куҷо рақами сатр омад (этимоднокии он). */
export type BudgetLineSource = "manual" | "estimate" | "boq" | "contract" | "import";

export const BUDGET_LINE_SOURCES = [
  "manual",
  "estimate",
  "boq",
  "contract",
  "import",
] as const satisfies readonly BudgetLineSource[];

// --- BudgetLine --------------------------------------------------------------

/**
 * `BudgetLineSerializer` — ПУРРА хонданӣ.
 *
 * ДУ ШАКЛИ САТР: «ҳисобшаванда» (`quantity` + `unit_rate` -> `amount` -и
 * СЕРВЕР) ва «яклухт» (миқдор/нарх `null`, `amount`-ро клиент медиҳад).
 * Маҳз барои ҳамин `quantity`/`unit_rate` nullable-анд, на `"0"`: сифр
 * маънои «нархи нол» мебуд, на «нарх татбиқ намешавад».
 */
export interface BudgetLine {
  id: UUID;
  budget: UUID;
  cost_code: UUID;
  category: UUID | null;
  building: UUID | null;
  wbs_node: UUID | null;
  description: string;
  quantity: QuantityString | null;
  unit: string;
  unit_rate: UnitRateString | null;
  amount: MoneyString;
  contingency: MoneyString;
  notes: string;
  source: BudgetLineSource;
  sort_order: number;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `BudgetLineWriteSerializer` — сохтани сатр тавассути реестри худ. */
export interface BudgetLineCreateBody {
  budget: UUID;
  cost_code: UUID;
  category?: UUID | null;
  building?: UUID | null;
  wbs_node?: UUID | null;
  description?: string;
  quantity?: QuantityString | null;
  unit?: string;
  unit_rate?: UnitRateString | null;
  amount?: MoneyString | null;
  contingency?: MoneyString;
  notes?: string;
  source?: BudgetLineSource;
  sort_order?: number;
}

/** `BudgetLineNestedSerializer` — сатр дар дохили `POST budgets/` (бе `budget`). */
export interface BudgetLineNestedBody {
  cost_code: UUID;
  category?: UUID | null;
  building?: UUID | null;
  wbs_node?: UUID | null;
  description?: string;
  quantity?: QuantityString | null;
  unit?: string;
  unit_rate?: UnitRateString | null;
  amount?: MoneyString | null;
  contingency?: MoneyString;
  notes?: string;
  source?: BudgetLineSource;
  sort_order?: number;
}

/** `BudgetLineUpdateSerializer` — `budget` иваз намешавад (кӯчонидан манъ). */
export interface BudgetLineUpdateBody {
  cost_code?: UUID;
  category?: UUID | null;
  building?: UUID | null;
  wbs_node?: UUID | null;
  description?: string;
  quantity?: QuantityString | null;
  unit?: string;
  unit_rate?: UnitRateString | null;
  amount?: MoneyString | null;
  contingency?: MoneyString;
  notes?: string;
  source?: BudgetLineSource;
  sort_order?: number;
}

export type BudgetLineFilters = FinanceListParams & {
  budget?: UUID;
  cost_code?: UUID;
  category?: UUID;
  building?: UUID;
  wbs_node?: UUID;
  source?: BudgetLineSource;
};

// --- ProjectBudget -----------------------------------------------------------

/**
 * `ProjectBudgetSerializer` — ПУРРА хонданӣ.
 *
 * *** СЕ РАҚАМИ «ҶАМЪ» (Phase 7.8) — ҳеҷ гоҳ омехта нашаванд ***
 * - `total_budget`/`original_total` — плани АСЛӢ (ҷамъи сатрҳо); фармоиши
 *   тағйирот ба он ҲЕҶ ГОҲ даст намезанад;
 * - `approved_changes_total` — ҷамъи CO-ҳои ТАТБИҚШУДА (метавонад МАНФӢ);
 * - `current_total` — аслӣ + тағйирот.
 * `grand_total` бошад «план + захира» аст (`total_budget + contingency`) ва
 * ба CO ҳеҷ рабте надорад.
 */
export interface ProjectBudget {
  id: UUID;
  project: UUID;
  number: string;
  name: string;
  currency: string;
  status: BudgetStatus;
  version: number;
  total_budget: MoneyString;
  contingency: MoneyString;
  grand_total: MoneyString;
  approved_changes_total: MoneyString;
  original_total: MoneyString;
  current_total: MoneyString;
  approved_at: ISODateTime | null;
  approved_by: UUID | null;
  superseded_by: UUID | null;
  source_estimate: UUID | null;
  notes: string;
  lines: BudgetLine[];
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * `ProjectBudgetCreateSerializer`.
 *
 * `number`/`status`/`version` НЕСТанд: рақамро сервер медиҳад ва буҷети нав
 * ҳамеша `draft` v1 аст — вагарна клиент занҷири тасдиқро давр мезад.
 */
export interface ProjectBudgetCreateBody {
  project: UUID;
  name: string;
  currency?: string;
  notes?: string;
  lines?: BudgetLineNestedBody[];
}

/** `ProjectBudgetUpdateSerializer` — танҳо майдонҳои тавсифӣ. */
export interface ProjectBudgetUpdateBody {
  name?: string;
  currency?: string;
  notes?: string;
}

/** `BudgetImportSerializer` — `rows` сутунҳои озод; таҳлил дар сервер. */
export interface BudgetImportBody {
  rows: Array<Record<string, unknown>>;
}

/** Як хатои сатр дар ҳисоботи импорт. */
export interface BudgetImportError {
  row: number;
  field: string;
  message: string;
}

/** Як сатри пешнамоиши импорт — ҳамаи рақамҳо САТР. */
export interface BudgetImportPreviewRow {
  row: number;
  cost_code: string;
  description: string;
  quantity: QuantityString | null;
  unit: string;
  unit_rate: UnitRateString | null;
  amount: MoneyString;
  contingency: MoneyString;
}

/**
 * Ҳисоботи `import-preview/` ва `import-commit/`
 * (`services_budget.import_lines`).
 *
 * Агар ақаллан як сатр хато дошта бошад, `commit` ҲЕҶ сатрро намесозад —
 * импорти нимкора буҷети «қисман нав»-ро мемонд.
 */
export interface BudgetImportReport {
  budget_id: UUID;
  committed: boolean;
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  created: number;
  errors: BudgetImportError[];
  preview: BudgetImportPreviewRow[];
}

export type ProjectBudgetFilters = FinanceListParams & {
  status?: BudgetStatus;
  project?: UUID;
  currency?: string;
  version?: number;
};

// --- BudgetSnapshot ----------------------------------------------------------

/**
 * `BudgetSnapshotSerializer` — нусхаи ЯХЗАДА дар лаҳзаи тасдиқ.
 *
 * `payload` JSON-и ҳамвори сарлавҳа + сатрҳост ва ҲЕҶ ГОҲ пурсида намешавад
 * (он далели таърихист, на ҷадвали кориро). Сатр тағйирнопазир аст: API
 * роҳи навсозӣ надорад ва худи модел навиштро рад мекунад.
 */
export interface BudgetSnapshot {
  id: UUID;
  budget: UUID;
  taken_at: ISODateTime;
  payload: Record<string, unknown>;
  created_at: ISODateTime;
  row_version: number;
}

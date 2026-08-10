// Analytics ва ҳисоботҳои содиротии молия (Phase 7.9).
//
// Сарчашма: `apps/finance/services_analytics.py` (шакли ҷавоб),
// `apps/finance/views_analytics.py` (роҳҳои собит + serializer-и схема),
// `apps/finance/views_reports.py` ва `apps/finance/services_reports.py`.
//
// *** ЧАРО ҲАР ҶАВОБ «ENVELOPE» ДОРАД ***
// `date_from`/`date_to`/`generated_at`/`filters` дар ҲАР ҷавоб такрор
// мешаванд, зеро рақами молиявӣ бе тиреза ва бе лаҳзаи ҳисоб маънои пурра
// надорад: screenshot-и dashboard бидуни онҳо пас аз як ҳафта исботнопазир
// мешавад. `filters` худи филтрҳоро БОЗТОБ медиҳад — то UI бидонад, ки
// сервер маҳз ҳамонҳоро фаҳмид.
//
// *** ҲЕҶ ГОҲ ҶАМЪ НАКУНЕД ***
// `committed`, `accrual`, `actual`, `cash` ЧОР ченаки ҶУДОянд. Ҳамон хариди
// 10 000 сомонӣ дар ҳар чор дида мешавад.

import type {
  ISODate,
  ISODateTime,
  MoneyString,
  PercentString,
  UUID,
} from "./common";
import type { ChangeOrderStatus, ChangeType } from "./change-order";
import type { CommitmentSourceType, CommitmentStatus } from "./contract";
import type { CostCategoryKind } from "./foundation";
import type { InvoiceStatus } from "./invoice";

// --- Envelope ва филтрҳо ------------------------------------------------------

/** `FinanceAnalyticsQuerySerializer` — ҳамаи майдонҳо ихтиёрӣ. */
export type FinanceAnalyticsQuery = {
  date_from?: ISODate;
  date_to?: ISODate;
  project?: UUID;
  cost_code?: UUID;
};

/** `filters_echo` — бозтоби филтрҳо, то UI фаҳмиши серверро бубинад. */
export interface FinanceAnalyticsFilters {
  project: string | null;
  cost_code: string | null;
}

/** `_envelope` — сарлавҳаи ҳар ҷавоби analytics. */
export interface FinanceAnalyticsEnvelope {
  date_from: ISODate | null;
  date_to: ISODate | null;
  generated_at: ISODateTime;
  filters: FinanceAnalyticsFilters;
}

// --- Сатрҳои муштарак ---------------------------------------------------------

/**
 * Як лоиҳа бо ҳамаи ченакҳо (`_project_metrics`).
 *
 * `at_risk` ягона ҷавоби омодаи «оё лоиҳа дар хатар аст» мебошад:
 * `current_budget > 0 && vac < 0`. UI набояд онро аз нав ҳисоб кунад.
 */
export interface FinanceProjectRow {
  project_id: UUID;
  project_name: string;
  project_code: string;
  project_status: string;
  currency: string;
  budget_id: UUID | null;
  /** Буҷети АСЛӢ (`original_total`), на ҷорӣ. */
  total_budget: MoneyString;
  /** Аслӣ + фармоишҳои тағйироти ТАТБИҚШУДА. */
  current_budget: MoneyString;
  contingency: MoneyString;
  approved_changes: MoneyString;
  committed: MoneyString;
  accrual: MoneyString;
  actual: MoneyString;
  /** Ҳаракати ПУЛ аз ledger-и `basis=cash`. */
  paid: MoneyString;
  invoiced: MoneyString;
  /**
   * Пардохти ба ҲИСОБНОМА бастшуда (`VendorInvoice.paid_amount`).
   *
   * 【ЧАРО ҶУДО АЗ `paid`】 `paid` аз ledger-и пул меояд ва пешпардохти бе
   * ҳисобномаро ҳам мебинад; `invoice_paid` танҳо қарзи ҳисобномаҳоро
   * мебандад. Омехтани онҳо қарзи таъминкунандаро дурӯғ нишон медод.
   */
  invoice_paid: MoneyString;
  outstanding: MoneyString;
  /** «То анҷом боз чанд лозим аст» — аз ҳамон формулаи 7.7. */
  etc: MoneyString;
  eac: MoneyString;
  /** МАНФӢ = аз буҷет гузаштан. */
  vac: MoneyString;
  /** Усули дархостшудаи ETC. */
  etc_method: string;
  /** Усули ВОҚЕАН истифодашуда — метавонад фарқ кунад, агар маълумот набошад. */
  effective_etc_method: string;
  variance_percent: PercentString;
  at_risk: boolean;
}

/** `_totals` — ҷамъи портфел аз сатрҳои аллакай ҳисобшуда. */
export interface FinanceTotals {
  total_budget: MoneyString;
  current_budget: MoneyString;
  contingency: MoneyString;
  approved_changes: MoneyString;
  committed: MoneyString;
  accrual: MoneyString;
  actual: MoneyString;
  paid: MoneyString;
  invoiced: MoneyString;
  invoice_paid: MoneyString;
  outstanding: MoneyString;
  etc: MoneyString;
  eac: MoneyString;
  vac: MoneyString;
  variance_percent: PercentString;
  projects: number;
  projects_at_risk: number;
}

/** `cost_code_breakdown` — як коди хароҷот бо ҳамаи ченакҳо. */
export interface FinanceCostCodeRow {
  cost_code_id: UUID;
  code: string;
  name: string;
  category_id: UUID | null;
  budget: MoneyString;
  contingency: MoneyString;
  committed: MoneyString;
  accrual: MoneyString;
  actual: MoneyString;
  paid: MoneyString;
  etc: MoneyString;
  eac: MoneyString;
  vac: MoneyString;
  variance_percent: PercentString;
}

// --- 1. Портфел ---------------------------------------------------------------

/**
 * `GET finance/analytics/portfolio/` — ЯГОНА ҷавоби КЭШШАВАНДА.
 *
 * `cached` ошкоро мегӯяд, ки рақамҳо аз кэш омадаанд (кӯҳнагии ҳадди аксар =
 * `CACHE_TTL`). Бе ин майдон корбар namedonist, ки рақам то як дақиқа кӯҳна
 * буда метавонад.
 */
export interface FinancePortfolioAnalytics extends FinanceAnalyticsEnvelope {
  cached: boolean;
  totals: FinanceTotals;
  projects: FinanceProjectRow[];
}

// --- 2. Як лоиҳа --------------------------------------------------------------

/** `GET finance/analytics/project/?project=<id>` — `project` ҲАТМӢ (вагарна 400). */
export interface FinanceProjectAnalytics extends FinanceAnalyticsEnvelope {
  /** `null`, агар лоиҳа ҳеҷ рақами молиявӣ надошта бошад. */
  project: FinanceProjectRow | null;
  totals: FinanceTotals;
  cost_codes: FinanceCostCodeRow[];
}

// --- 3. Буҷет -----------------------------------------------------------------

/** Сарлавҳаи буҷети ТАСДИҚШУДА дар ҷавоби analytics. */
export interface FinanceBudgetHeaderRow {
  budget_id: UUID;
  project_id: UUID;
  number: string;
  version: number;
  currency: string;
  total_budget: MoneyString;
}

/** Буриши буҷет аз рӯи таснифи иқтисодӣ. */
export interface FinanceBudgetCategoryRow {
  category_id: UUID | null;
  code: string;
  name: string;
  kind: CostCategoryKind | "";
  lines: number;
  budget: MoneyString;
  contingency: MoneyString;
}

/** `GET finance/analytics/budget/` — танҳо версияи `approved`. */
export interface FinanceBudgetAnalytics extends FinanceAnalyticsEnvelope {
  budgets: FinanceBudgetHeaderRow[];
  by_cost_code: FinanceCostCodeRow[];
  by_category: FinanceBudgetCategoryRow[];
}

// --- 4. Ӯҳдадориҳо ------------------------------------------------------------

/** Буриши ӯҳдадорӣ аз рӯи манбаъ. */
export interface FinanceCommitmentSourceRow {
  source_type: CommitmentSourceType;
  count: number;
  current_amount: MoneyString;
  released_amount: MoneyString;
  open_amount: MoneyString;
}

/** Буриши ӯҳдадорӣ аз рӯи ҳолат. */
export interface FinanceCommitmentStatusRow {
  status: CommitmentStatus;
  count: number;
  current_amount: MoneyString;
  released_amount: MoneyString;
  open_amount: MoneyString;
}

/** `GET finance/analytics/commitments/` — `cancelled` ҳисоб НАМЕШАВАД. */
export interface FinanceCommitmentAnalytics extends FinanceAnalyticsEnvelope {
  count: number;
  original_amount: MoneyString;
  current_amount: MoneyString;
  released_amount: MoneyString;
  open_amount: MoneyString;
  by_source: FinanceCommitmentSourceRow[];
  by_status: FinanceCommitmentStatusRow[];
}

// --- 5. Хароҷоти воқеӣ --------------------------------------------------------

/** Буриши хароҷоти `actual` аз рӯи коди хароҷот. */
export interface FinanceActualCostCodeRow {
  cost_code_id: UUID;
  code: string;
  name: string;
  count: number;
  total: MoneyString;
}

/** Буриши хароҷоти `actual` аз рӯи моҳ; `month` метавонад `null` бошад. */
export interface FinanceActualMonthRow {
  month: ISODate | null;
  count: number;
  total: MoneyString;
}

/** `GET finance/analytics/actuals/` — ТАНҲО ченаки `actual`. */
export interface FinanceActualsAnalytics extends FinanceAnalyticsEnvelope {
  count: number;
  total: MoneyString;
  by_cost_code: FinanceActualCostCodeRow[];
  by_month: FinanceActualMonthRow[];
}

// --- 6. Ҳисобномаҳо -----------------------------------------------------------

/** Буриши ҳисобномаҳо аз рӯи ҳолат. */
export interface FinanceInvoiceStatusRow {
  status: InvoiceStatus;
  count: number;
  total: MoneyString;
  paid: MoneyString;
  outstanding: MoneyString;
}

/**
 * `GET finance/analytics/invoices/`.
 *
 * `overdue` = ҳолати ПАРДОХТШАВАНДА + `due_date`-и гузашта + боқимондаи
 * мусбат. `disputed` дар он нест — то ҳалли баҳс пардохт намешавад.
 */
export interface FinanceInvoiceAnalytics extends FinanceAnalyticsEnvelope {
  count: number;
  invoiced: MoneyString;
  paid: MoneyString;
  outstanding: MoneyString;
  unapproved_count: number;
  overdue_count: number;
  overdue_outstanding: MoneyString;
  without_purchase_order: number;
  by_status: FinanceInvoiceStatusRow[];
}

// --- 7. Ҷараёни пули портфел --------------------------------------------------

/** Як моҳи ҷадвали портфел; се рақам ҶУДОанд ва ҷамъ намешаванд. */
export interface FinanceCashFlowMonthRow {
  month: ISODate | null;
  invoiced: MoneyString;
  invoices: number;
  due: MoneyString;
  paid: MoneyString;
  payments: number;
}

/** `GET finance/analytics/cash-flow/` — моҳонаи ПОРТФЕЛ (на як лоиҳа). */
export interface FinanceCashFlowAnalytics extends FinanceAnalyticsEnvelope {
  months: FinanceCashFlowMonthRow[];
  invoiced: MoneyString;
  due: MoneyString;
  paid: MoneyString;
}

// --- 8. Тафовут ---------------------------------------------------------------

/**
 * `GET finance/analytics/variance/` — бадтарин (VAC-и хурдтарин) АВВАЛ.
 *
 * `high_variance_projects` рӯйхати ID-ҳоест, ки |VAC| аз
 * `threshold_percent`-и буҷети ҷорӣ гузаштааст — рӯйхати кории роҳбар.
 */
export interface FinanceVarianceAnalytics extends FinanceAnalyticsEnvelope {
  threshold_percent: PercentString;
  totals: FinanceTotals;
  projects: FinanceProjectRow[];
  high_variance_projects: UUID[];
}

// --- 9. Фармоишҳои тағйирот ---------------------------------------------------

export interface FinanceChangeOrderTypeRow {
  change_type: ChangeType;
  count: number;
  cost_impact: MoneyString;
}

export interface FinanceChangeOrderStatusRow {
  status: ChangeOrderStatus;
  count: number;
  cost_impact: MoneyString;
}

/** `GET finance/analytics/change-orders/` — `applied_*` танҳо `implemented`. */
export interface FinanceChangeOrderAnalytics extends FinanceAnalyticsEnvelope {
  count: number;
  cost_impact: MoneyString;
  applied_count: number;
  applied_cost_impact: MoneyString;
  applied_schedule_impact_days: number;
  by_type: FinanceChangeOrderTypeRow[];
  by_status: FinanceChangeOrderStatusRow[];
}

// --- 10. Огоҳиҳо --------------------------------------------------------------

/** `ALERT_CODES` — нӯҳ навъи огоҳии молия (ҳамон тартиби backend). */
export type FinanceAlertCode =
  | "budget_overrun"
  | "high_variance"
  | "overdue_invoice"
  | "unapproved_invoice"
  | "po_without_receipt"
  | "invoice_without_po"
  | "commitment_beyond_budget"
  | "unallocated_cost"
  | "contract_nearing_limit";

export const FINANCE_ALERT_CODES = [
  "budget_overrun",
  "high_variance",
  "overdue_invoice",
  "unapproved_invoice",
  "po_without_receipt",
  "invoice_without_po",
  "commitment_beyond_budget",
  "unallocated_cost",
  "contract_nearing_limit",
] as const satisfies readonly FinanceAlertCode[];

/** Дараҷаи огоҳӣ — ҳамон се қимате, ки `_alert` мегузорад. */
export type FinanceAlertSeverity = "critical" | "warning" | "info";

export const FINANCE_ALERT_SEVERITIES = [
  "critical",
  "warning",
  "info",
] as const satisfies readonly FinanceAlertSeverity[];

/**
 * Як огоҳӣ.
 *
 * `code` ва `severity` дар ҲАМА навъҳо ҳастанд; майдонҳои боқимонда аз навъ
 * ба навъ фарқ мекунанд (`_alert(code, severity, **fields)`), бинобар ин
 * index signature-и `unknown` — на `any`. UI бояд аз рӯи `code` танг кунад
 * ва ҳеҷ гоҳ майдони номаълумро кӯр-кӯрона нанависад.
 */
export interface FinanceAlert {
  code: FinanceAlertCode;
  severity: FinanceAlertSeverity;
  [field: string]: unknown;
}

/** `GET finance/analytics/alerts/` — ҳамаи нӯҳ навъ дар як ҷавоб. */
export interface FinanceAlertsResponse extends FinanceAnalyticsEnvelope {
  count: number;
  /** ҲАМАИ нӯҳ код ҳамеша ҳастанд — сифр низ маълумот аст. */
  by_code: Record<FinanceAlertCode, number>;
  alerts: FinanceAlert[];
}

// --- Ҳисоботҳои содиротӣ ------------------------------------------------------

/** `services_reports.FORMATS`. */
export type FinanceReportFormat = "csv" | "xlsx";

export const FINANCE_REPORT_FORMATS = [
  "csv",
  "xlsx",
] as const satisfies readonly FinanceReportFormat[];

/** `services_reports.REPORTS` — slug-ҳои каталог (ҳамон тартиб). */
export type FinanceReportSlug =
  | "project_budget"
  | "budget_vs_actual"
  | "commitment_register"
  | "contract_register"
  | "invoice_register"
  | "payment_register"
  | "cost_report"
  | "change_order_log"
  | "cash_flow_forecast"
  | "cost_code_summary";

export const FINANCE_REPORT_SLUGS = [
  "project_budget",
  "budget_vs_actual",
  "commitment_register",
  "contract_register",
  "invoice_register",
  "payment_register",
  "cost_report",
  "change_order_log",
  "cash_flow_forecast",
  "cost_code_summary",
] as const satisfies readonly FinanceReportSlug[];

/** `FinanceReportCatalogItemSerializer`. */
export interface FinanceReportCatalogItem {
  slug: FinanceReportSlug;
  title: string;
  columns: string[];
}

/** Ҷавоби `GET finance/reports/`. */
export interface FinanceReportCatalog {
  reports: FinanceReportCatalogItem[];
  formats: FinanceReportFormat[];
}

/**
 * `FinanceReportQuerySerializer` — ҳамон филтрҳои analytics + формат.
 *
 * Боркашӣ иҷозати ҶУДО талаб мекунад (`finance.export`): дидани саҳифа
 * (`finance.view`) кофӣ НЕСТ, зеро файли содирот аз худи саҳифа осонтар аз
 * ширкат мебарояд.
 */
export type FinanceReportQuery = {
  format?: FinanceReportFormat;
  date_from?: ISODate;
  date_to?: ISODate;
  project?: UUID;
  cost_code?: UUID;
};

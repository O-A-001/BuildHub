// Ёварони тестҳои бахши банақшагирии молия (Phase 7.1–7.3).
//
// Ҳамон қарордоди Phase 5/6: дарзи иваз танҳо ШАБАКА (`FinanceHttp`) аст —
// худи `createFinanceApi` коди МАҲСУЛОТ аст, бинобар ин ҳар даъвати саҳифа
// роҳ, метод ва бадани воқеиро сабт мекунад (аз ҷумла `expected_version`).
// Роҳи бе коркард хатои ОШКОРО мепартояд, на `undefined`-и хомӯш.

import { createFinanceApi } from "../../../../../../../packages/api-client/src/finance";
import type { FinanceHttp } from "../../../../../../../packages/api-client/src/finance";
import type {
  BudgetImportReport,
  BudgetLine,
  BudgetSnapshot,
  CostCategory,
  CostCenter,
  CostCode,
  CostCodeTreeNode,
  Estimate,
  EstimateComparison,
  EstimateItem,
  EstimateSection,
  FinancePortfolioAnalytics,
  FinanceProjectAnalytics,
  FinanceProjectRow,
  FinanceCostCodeRow,
  FinanceSettings,
  FinanceTotals,
  FinancialPeriod,
  Paginated,
  ProjectBudget,
} from "@buildhub/types";

export interface RecordedRequest {
  method: "getList" | "get" | "post" | "patch" | "del";
  path: string;
  params?: Record<string, unknown> | undefined;
  body?: unknown;
}

export interface TestFinanceHttp {
  http: FinanceHttp;
  requests: RecordedRequest[];
  last: (path: string) => RecordedRequest | undefined;
}

export type RouteHandler = (request: RecordedRequest) => unknown;

export function createTestFinanceHttp(handlers: Record<string, RouteHandler>): TestFinanceHttp {
  const requests: RecordedRequest[] = [];

  const dispatch = (request: RecordedRequest): unknown => {
    requests.push(request);
    const handler = handlers[request.path];
    if (handler === undefined) {
      throw new Error(`Роҳи бе коркард дар тест: ${request.method} ${request.path}`);
    }
    return handler(request);
  };

  const http: FinanceHttp = {
    getList: async (path, params) =>
      dispatch({ method: "getList", path, params: params as Record<string, unknown> }) as never,
    get: async (path, params) =>
      dispatch({ method: "get", path, params: params as Record<string, unknown> }) as never,
    post: async (path, body) => dispatch({ method: "post", path, body }) as never,
    patch: async (path, body) => dispatch({ method: "patch", path, body }) as never,
    del: async (path, body) => {
      dispatch({ method: "del", path, body });
    },
    withVersion: (body, expectedVersion) => ({ ...body, expected_version: expectedVersion }),
  };

  return {
    http,
    requests,
    last: (path) => [...requests].reverse().find((request) => request.path === path),
  };
}

/** `client`-и санҷишӣ бо домени молия. */
export function makeFinanceClient(handlers: Record<string, RouteHandler>): {
  client: { finance: ReturnType<typeof createFinanceApi> };
  http: TestFinanceHttp;
} {
  const http = createTestFinanceHttp(handlers);
  return { client: { finance: createFinanceApi(http.http) }, http };
}

export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

// =============================================================================
// Роҳҳо — АЙНАН ҳамонҳое, ки `api-client/src/finance/*` месозад
// =============================================================================

export const ROUTES = {
  settings: "/finance/settings/",
  costCategories: "/finance/cost-categories/",
  costCodes: "/finance/cost-codes/",
  costCodeTree: "/finance/cost-codes/tree/",
  costCenters: "/finance/cost-centers/",
  periods: "/finance/periods/",
  budgets: "/finance/budgets/",
  budgetLines: "/finance/budget-lines/",
  estimates: "/finance/estimates/",
  portfolio: "/finance/analytics/portfolio/",
  projectAnalytics: "/finance/analytics/project/",
} as const;

// =============================================================================
// Фабрикаҳо — майдонҳо АЙНАН аз serializer-ҳо (типҳои `@buildhub/types`)
// =============================================================================

const AUDIT = {
  created_by: null,
  updated_by: null,
  created_at: "2026-08-01T10:00:00Z",
  updated_at: "2026-08-02T10:00:00Z",
  row_version: 3,
} as const;

export function makeSettings(overrides: Partial<FinanceSettings> = {}): FinanceSettings {
  return {
    id: "set-1",
    company: "company-1",
    default_currency: "TJS",
    invoice_tolerance_percent: "2.00",
    self_approval_allowed: false,
    require_po_for_invoice: true,
    budget_overrun_block: false,
    created_at: AUDIT.created_at,
    updated_at: AUDIT.updated_at,
    row_version: 4,
    ...overrides,
  };
}

export function makePeriod(overrides: Partial<FinancialPeriod> = {}): FinancialPeriod {
  return {
    id: "per-1",
    year: 2026,
    month: 8,
    status: "open",
    closed_at: null,
    locked_at: null,
    created_at: AUDIT.created_at,
    updated_at: AUDIT.updated_at,
    row_version: 2,
    ...overrides,
  };
}

export function makeCostCategory(overrides: Partial<CostCategory> = {}): CostCategory {
  return {
    id: "cat-1",
    code: "MAT",
    name: "Маводи сохтмонӣ",
    kind: "material",
    is_active: true,
    archived_at: null,
    created_at: AUDIT.created_at,
    updated_at: AUDIT.updated_at,
    row_version: 1,
    ...overrides,
  };
}

export function makeCostCode(overrides: Partial<CostCode> = {}): CostCode {
  return {
    ...AUDIT,
    id: "cc-1",
    parent: null,
    code: "01",
    name: "Корҳои сохтмонӣ",
    description: "",
    category: null,
    is_active: true,
    display_order: 1,
    depth: 0,
    path: "cc-1",
    archived_at: null,
    ...overrides,
  };
}

export function makeCostCodeNode(overrides: Partial<CostCodeTreeNode> = {}): CostCodeTreeNode {
  return {
    id: "cc-1",
    code: "01",
    name: "Корҳои сохтмонӣ",
    parent: null,
    category: null,
    depth: 0,
    display_order: 1,
    is_active: true,
    archived_at: null,
    row_version: 3,
    children: [],
    ...overrides,
  };
}

export function makeCostCenter(overrides: Partial<CostCenter> = {}): CostCenter {
  return {
    id: "ctr-1",
    kind: "project",
    project: "prj-1",
    building: null,
    block: null,
    floor: null,
    wbs_node: null,
    task: null,
    warehouse: null,
    department: "",
    label: "Лоиҳаи Душанбе",
    is_active: true,
    archived_at: null,
    created_at: AUDIT.created_at,
    updated_at: AUDIT.updated_at,
    row_version: 1,
    ...overrides,
  };
}

export function makeBudgetLine(overrides: Partial<BudgetLine> = {}): BudgetLine {
  return {
    ...AUDIT,
    id: "bl-1",
    budget: "bud-1",
    cost_code: "cc-1",
    category: null,
    building: null,
    wbs_node: null,
    description: "Бетон М300",
    quantity: "100.000",
    unit: "м3",
    unit_rate: "850.0000",
    amount: "85000.00",
    contingency: "0.00",
    notes: "",
    source: "manual",
    sort_order: 1,
    row_version: 5,
    ...overrides,
  };
}

export function makeBudget(overrides: Partial<ProjectBudget> = {}): ProjectBudget {
  return {
    ...AUDIT,
    id: "bud-1",
    project: "prj-1",
    number: "BUD-0001",
    name: "Буҷети асосӣ",
    currency: "TJS",
    status: "draft",
    version: 1,
    total_budget: "85000.00",
    contingency: "5000.00",
    grand_total: "90000.00",
    approved_changes_total: "0.00",
    original_total: "85000.00",
    current_total: "85000.00",
    approved_at: null,
    approved_by: null,
    superseded_by: null,
    source_estimate: null,
    notes: "",
    lines: [],
    archived_at: null,
    row_version: 7,
    ...overrides,
  };
}

export function makeSnapshot(overrides: Partial<BudgetSnapshot> = {}): BudgetSnapshot {
  return {
    id: "snap-1",
    budget: "bud-1",
    taken_at: "2026-08-03T10:00:00Z",
    payload: {},
    created_at: AUDIT.created_at,
    row_version: 1,
    ...overrides,
  };
}

export function makeImportReport(overrides: Partial<BudgetImportReport> = {}): BudgetImportReport {
  return {
    budget_id: "bud-1",
    committed: false,
    total_rows: 2,
    valid_rows: 2,
    invalid_rows: 0,
    created: 0,
    errors: [],
    preview: [
      {
        row: 1,
        cost_code: "01",
        description: "Бетон М300",
        quantity: "100.000",
        unit: "м3",
        unit_rate: "850.0000",
        amount: "85000.00",
        contingency: "0.00",
      },
    ],
    ...overrides,
  };
}

export function makeEstimateSection(
  overrides: Partial<EstimateSection> = {}
): EstimateSection {
  return {
    ...AUDIT,
    id: "sec-1",
    estimate: "est-1",
    code: "A",
    name: "Корҳои замин",
    sort_order: 1,
    ...overrides,
  };
}

export function makeEstimateItem(overrides: Partial<EstimateItem> = {}): EstimateItem {
  return {
    ...AUDIT,
    id: "eit-1",
    estimate: "est-1",
    section: "sec-1",
    cost_code: "cc-1",
    description: "Кофтани хок",
    quantity: "250.000",
    uom: "м3",
    unit_rate: "40.0000",
    waste_percentage: "2.00",
    amount: "10200.00",
    building: null,
    wbs_node: null,
    sort_order: 1,
    ...overrides,
  };
}

export function makeEstimate(overrides: Partial<Estimate> = {}): Estimate {
  return {
    ...AUDIT,
    id: "est-1",
    project: "prj-1",
    number: "EST-0001",
    name: "Сметаи аввалия",
    kind: "estimate",
    currency: "TJS",
    status: "approved",
    version: 1,
    total: "10200.00",
    prepared_by: null,
    reviewed_by: null,
    approved_by: null,
    approved_at: "2026-08-02T10:00:00Z",
    superseded_by: null,
    notes: "",
    sections: [makeEstimateSection()],
    items: [makeEstimateItem()],
    archived_at: null,
    row_version: 9,
    ...overrides,
  };
}

export function makeComparison(overrides: Partial<EstimateComparison> = {}): EstimateComparison {
  return {
    first: { id: "est-1", number: "EST-0001", version: 1, kind: "estimate", total: "10200.00" },
    second: { id: "est-2", number: "EST-0002", version: 2, kind: "estimate", total: "11000.00" },
    total_delta: "800.00",
    rows: [
      {
        cost_code_id: "cc-1",
        cost_code: "01",
        name: "Корҳои сохтмонӣ",
        status: "changed",
        quantity: { first: "250.000", second: "260.000", delta: "10.000" },
        unit_rate: { first: "40.0000", second: "40.0000", delta: "0.0000" },
        amount: { first: "10200.00", second: "11000.00", delta: "800.00" },
      },
    ],
    ...overrides,
  };
}

const TOTALS: FinanceTotals = {
  total_budget: "85000.00",
  current_budget: "85000.00",
  contingency: "5000.00",
  approved_changes: "0.00",
  committed: "40000.00",
  accrual: "0.00",
  actual: "30000.00",
  paid: "25000.00",
  invoiced: "30000.00",
  invoice_paid: "25000.00",
  outstanding: "5000.00",
  etc: "55000.00",
  eac: "85000.00",
  vac: "0.00",
  variance_percent: "0.00",
  projects: 1,
  projects_at_risk: 0,
};

export function makeProjectRow(overrides: Partial<FinanceProjectRow> = {}): FinanceProjectRow {
  return {
    project_id: "prj-1",
    project_name: "Лоиҳаи Душанбе",
    project_code: "PRJ-1",
    project_status: "active",
    currency: "TJS",
    budget_id: "bud-1",
    total_budget: "85000.00",
    current_budget: "85000.00",
    contingency: "5000.00",
    approved_changes: "0.00",
    committed: "40000.00",
    accrual: "0.00",
    actual: "30000.00",
    paid: "25000.00",
    invoiced: "30000.00",
    invoice_paid: "25000.00",
    outstanding: "5000.00",
    etc: "55000.00",
    eac: "85000.00",
    vac: "0.00",
    etc_method: "budget_remaining",
    effective_etc_method: "budget_remaining",
    variance_percent: "0.00",
    at_risk: false,
    ...overrides,
  };
}

export function makeCostCodeAnalyticsRow(
  overrides: Partial<FinanceCostCodeRow> = {}
): FinanceCostCodeRow {
  return {
    cost_code_id: "cc-1",
    code: "01",
    name: "Корҳои сохтмонӣ",
    category_id: null,
    budget: "85000.00",
    contingency: "0.00",
    committed: "40000.00",
    accrual: "0.00",
    actual: "30000.00",
    paid: "25000.00",
    etc: "55000.00",
    eac: "85000.00",
    vac: "0.00",
    variance_percent: "0.00",
    ...overrides,
  };
}

const ENVELOPE = {
  date_from: null,
  date_to: null,
  generated_at: "2026-08-09T12:00:00Z",
  filters: { project: null, cost_code: null },
} as const;

export function makePortfolio(
  overrides: Partial<FinancePortfolioAnalytics> = {}
): FinancePortfolioAnalytics {
  return {
    ...ENVELOPE,
    cached: false,
    totals: TOTALS,
    projects: [makeProjectRow()],
    ...overrides,
  };
}

export function makeProjectAnalytics(
  overrides: Partial<FinanceProjectAnalytics> = {}
): FinanceProjectAnalytics {
  return {
    ...ENVELOPE,
    project: makeProjectRow(),
    totals: TOTALS,
    cost_codes: [makeCostCodeAnalyticsRow()],
    ...overrides,
  };
}

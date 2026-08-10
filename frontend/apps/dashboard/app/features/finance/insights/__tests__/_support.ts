// Ёварони тестҳои workspace-и INSIGHTS-и молия (Phase 7).
//
// Ҳамон қарордоди Phase 5/6: дарзи иваз танҳо ШАБАКА (`FinanceHttp`) аст —
// худи `createFinanceApi` коди МАҲСУЛОТ аст, бинобар ин ҳар даъвати саҳифа
// роҳ ва номи параметрҳои ВОҚЕИРО сабт мекунад. Роҳи бе коркард хатои ОШКОРО
// мепартояд, вагарна тест «сабз» мешуд, ҳол он ки саҳифа ба роҳи нодуруст
// меравад.

import { ApiClientError } from "@buildhub/api-client";
import { createFinanceApi } from "../../../../../../../packages/api-client/src/finance";
import type { FinanceHttp } from "../../../../../../../packages/api-client/src/finance";
import type { Paginated } from "@buildhub/types";
import type {
  CashFlowRow,
  ChangeOrder,
  ChangeOrderImpact,
  ChangeOrderLine,
  ChangeOrderSummary,
  CostAllocation,
  CostTransfer,
  FinanceAlert,
  FinanceAlertsResponse,
  FinancePortfolioAnalytics,
  FinanceProjectRow,
  FinanceReportCatalog,
  FinanceTotals,
  ForecastCalculation,
  ProjectCashFlowResponse,
  ProjectCostSummary,
  ProjectCostTransaction,
  ProjectForecast,
  ProjectForecastDetail,
  ProjectForecastSnapshot,
} from "@buildhub/types/src/finance";

// =============================================================================
// 1. Дарзи HTTP
// =============================================================================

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
  countOf: (path: string) => number;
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
    countOf: (path) => requests.filter((request) => request.path === path).length,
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

/** Хатои API-и воқеӣ — тестҳои 403/404/409 ҳамонро мебинанд, ки саҳифа. */
export function apiError(
  status: number,
  code: string,
  details: unknown = null
): ApiClientError {
  return new ApiClientError(status, {
    code,
    message: `test error: ${code}`,
    details: details as never,
    request_id: "req-test-1",
  });
}

// =============================================================================
// 2. Роҳҳо (АЙНАН ҳамонҳое, ки api-client месозад)
// =============================================================================

export const PATHS = {
  portfolio: "/finance/analytics/portfolio/",
  alerts: "/finance/analytics/alerts/",
  costTransactions: "/finance/cost-transactions/",
  costSummary: "/finance/cost-transactions/summary/",
  costAllocate: (id: string) => `/finance/cost-transactions/${id}/allocations/`,
  costPost: (id: string) => `/finance/cost-transactions/${id}/post/`,
  costReverse: (id: string) => `/finance/cost-transactions/${id}/reverse/`,
  transfers: "/finance/cost-transfers/",
  transferApprove: (id: string) => `/finance/cost-transfers/${id}/approve/`,
  transferApply: (id: string) => `/finance/cost-transfers/${id}/apply/`,
  forecast: (projectId: string) => `/finance/projects/${projectId}/forecast/`,
  snapshots: (projectId: string) => `/finance/projects/${projectId}/forecast/snapshots/`,
  cashFlow: (projectId: string) => `/finance/projects/${projectId}/cash-flow/`,
  changeOrders: "/finance/change-orders/",
  changeOrder: (id: string) => `/finance/change-orders/${id}/`,
  changeOrderSummary: (id: string) => `/finance/change-orders/${id}/summary/`,
  changeOrderApply: (id: string) => `/finance/change-orders/${id}/apply/`,
  changeOrderApprove: (id: string) => `/finance/change-orders/${id}/approve/`,
  reports: "/finance/reports/",
} as const;

// =============================================================================
// 3. Фабрикаҳо — майдонҳо АЙНАН аз serializer-ҳо (типҳои `@buildhub/types`)
// =============================================================================

const AUDIT = {
  created_by: null,
  updated_by: null,
  created_at: "2026-08-01T10:00:00Z",
  updated_at: "2026-08-02T10:00:00Z",
  row_version: 3,
} as const;

const ENVELOPE = {
  date_from: null,
  date_to: null,
  generated_at: "2026-08-09T12:00:00Z",
  filters: { project: null, cost_code: null },
} as const;

export function makeTotals(overrides: Partial<FinanceTotals> = {}): FinanceTotals {
  return {
    total_budget: "1000000.00",
    current_budget: "1100000.00",
    contingency: "50000.00",
    approved_changes: "100000.00",
    committed: "600000.00",
    accrual: "120000.00",
    actual: "450000.00",
    paid: "400000.00",
    invoiced: "470000.00",
    invoice_paid: "395000.00",
    outstanding: "75000.00",
    etc: "700000.00",
    eac: "1150000.00",
    vac: "-50000.00",
    variance_percent: "-4.55",
    projects: 2,
    projects_at_risk: 1,
    ...overrides,
  };
}

export function makeProjectRow(overrides: Partial<FinanceProjectRow> = {}): FinanceProjectRow {
  return {
    project_id: "prj-1",
    project_name: "Бинои Сомон",
    project_code: "SOM-01",
    project_status: "active",
    currency: "TJS",
    budget_id: "bud-1",
    total_budget: "1000000.00",
    current_budget: "1100000.00",
    contingency: "50000.00",
    approved_changes: "100000.00",
    committed: "600000.00",
    accrual: "120000.00",
    actual: "450000.00",
    paid: "400000.00",
    invoiced: "470000.00",
    invoice_paid: "395000.00",
    outstanding: "75000.00",
    etc: "700000.00",
    eac: "1150000.00",
    vac: "-50000.00",
    etc_method: "budget_remaining",
    effective_etc_method: "budget_remaining",
    variance_percent: "-4.55",
    at_risk: true,
    ...overrides,
  };
}

export function makePortfolio(
  overrides: Partial<FinancePortfolioAnalytics> = {}
): FinancePortfolioAnalytics {
  return {
    ...ENVELOPE,
    cached: false,
    totals: makeTotals(),
    projects: [makeProjectRow()],
    ...overrides,
  };
}

export function makeAlert(overrides: Partial<FinanceAlert> = {}): FinanceAlert {
  return {
    code: "budget_overrun",
    severity: "critical",
    project_id: "prj-1",
    project_name: "Бинои Сомон",
    budget_id: "bud-1",
    current_budget: "1100000.00",
    actual: "1250000.00",
    overrun: "150000.00",
    usage_percent: "113.64",
    ...overrides,
  };
}

export function makeAlerts(overrides: Partial<FinanceAlertsResponse> = {}): FinanceAlertsResponse {
  const alerts = overrides.alerts ?? [makeAlert()];
  return {
    ...ENVELOPE,
    count: alerts.length,
    by_code: {
      budget_overrun: 1,
      high_variance: 0,
      overdue_invoice: 0,
      unapproved_invoice: 0,
      po_without_receipt: 0,
      invoice_without_po: 0,
      commitment_beyond_budget: 0,
      unallocated_cost: 0,
      contract_nearing_limit: 0,
      ...overrides.by_code,
    },
    ...overrides,
    alerts,
  };
}

export function makeAllocation(overrides: Partial<CostAllocation> = {}): CostAllocation {
  return {
    id: "alc-1",
    transaction: "ctx-1",
    cost_code: "cc-1",
    wbs_node: null,
    building: null,
    task: null,
    amount: "400.00",
    percentage: "40.00",
    created_at: AUDIT.created_at,
    updated_at: AUDIT.updated_at,
    row_version: 1,
    ...overrides,
  };
}

export function makeCostTransaction(
  overrides: Partial<ProjectCostTransaction> = {}
): ProjectCostTransaction {
  return {
    ...AUDIT,
    id: "ctx-1",
    project: "prj-1",
    cost_code: "cc-1",
    category: null,
    source_type: "manual",
    source_id: null,
    basis: "actual",
    transaction_date: "2026-08-05",
    currency: "TJS",
    amount: "1000.00",
    quantity: null,
    description: "Хариди семент",
    status: "pending",
    posted_at: null,
    reversed_by: null,
    wbs_node: null,
    building: null,
    allocations: [],
    allocated_amount: "0.00",
    unallocated_amount: "1000.00",
    ...overrides,
  };
}

export function makeCostSummary(overrides: Partial<ProjectCostSummary> = {}): ProjectCostSummary {
  return {
    generated_at: "2026-08-09T12:00:00Z",
    project_id: "prj-1",
    committed: "600000.00",
    accrual: "120000.00",
    actual: "450000.00",
    cash: "400000.00",
    unallocated: "25000.00",
    ...overrides,
  };
}

export function makeTransfer(overrides: Partial<CostTransfer> = {}): CostTransfer {
  return {
    ...AUDIT,
    id: "trf-1",
    project: "prj-1",
    from_cost_code: "cc-1",
    to_cost_code: "cc-2",
    from_wbs: null,
    to_wbs: null,
    amount: "500.00",
    currency: "TJS",
    transfer_date: "2026-08-06",
    reason: "Коди нодуруст интихоб шуда буд",
    status: "draft",
    approved_by: null,
    approved_at: null,
    applied_at: null,
    from_transaction: null,
    to_transaction: null,
    ...overrides,
  };
}

export function makeForecastCalculation(
  overrides: Partial<ForecastCalculation> = {}
): ForecastCalculation {
  return {
    project_id: "prj-1",
    currency: "TJS",
    etc_method: "budget_remaining",
    effective_etc_method: "budget_remaining",
    original_budget: "1000000.00",
    current_budget: "1100000.00",
    committed: "600000.00",
    accrual: "120000.00",
    actual: "450000.00",
    paid: "400000.00",
    actual_against_commitments: "430000.00",
    remaining_commitment: "170000.00",
    progress: "0.4500",
    etc: "700000.00",
    eac: "1150000.00",
    vac: "-50000.00",
    calculated_at: "2026-08-09T12:00:00Z",
    ...overrides,
  };
}

export function makeForecastSetting(overrides: Partial<ProjectForecast> = {}): ProjectForecast {
  return {
    ...AUDIT,
    id: "fc-1",
    project: "prj-1",
    currency: "TJS",
    etc_method: "budget_remaining",
    etc_amount: "0.00",
    manual_reason: "",
    last_calculated_at: "2026-08-09T12:00:00Z",
    ...overrides,
  };
}

export function makeForecastDetail(
  overrides: Partial<ProjectForecastDetail> = {}
): ProjectForecastDetail {
  return {
    forecast: makeForecastSetting(),
    calculation: makeForecastCalculation(),
    ...overrides,
  };
}

export function makeSnapshot(
  overrides: Partial<ProjectForecastSnapshot> = {}
): ProjectForecastSnapshot {
  return {
    id: "snap-1",
    project: "prj-1",
    period: "2026-08",
    taken_at: "2026-08-09T12:00:00Z",
    original_budget: "1000000.00",
    current_budget: "1100000.00",
    committed: "600000.00",
    actual: "450000.00",
    paid: "400000.00",
    remaining_commitment: "170000.00",
    etc: "700000.00",
    eac: "1150000.00",
    vac: "-50000.00",
    payload: {},
    created_by: null,
    created_at: "2026-08-09T12:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

export function makeCashFlowRow(overrides: Partial<CashFlowRow> = {}): CashFlowRow {
  return {
    period: "2026-08",
    planned_outgoing: "120000.00",
    actual_paid: "95000.00",
    forecast_outgoing: "110000.00",
    notes: "",
    ...overrides,
  };
}

export function makeCashFlow(
  overrides: Partial<ProjectCashFlowResponse> = {}
): ProjectCashFlowResponse {
  return {
    project_id: "prj-1",
    months: 12,
    rows: [makeCashFlowRow(), makeCashFlowRow({ period: "2026-09", actual_paid: "-5000.00" })],
    ...overrides,
  };
}

export function makeChangeOrderLine(overrides: Partial<ChangeOrderLine> = {}): ChangeOrderLine {
  return {
    ...AUDIT,
    id: "col-1",
    change_order: "co-1",
    cost_code: "cc-1",
    description: "Иловаи девор",
    quantity: "10.000",
    unit: "m2",
    unit_rate: "250.0000",
    amount: "2500.00",
    wbs_node: null,
    ...overrides,
  };
}

export function makeImpact(overrides: Partial<ChangeOrderImpact> = {}): ChangeOrderImpact {
  return {
    id: "imp-1",
    change_order: "co-1",
    target_type: "budget",
    target_id: "bud-1",
    amount_before: "1000000.00",
    amount_after: "1002500.00",
    delta: "2500.00",
    applied_at: "2026-08-09T12:00:00Z",
    created_at: "2026-08-09T12:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

export function makeChangeOrder(overrides: Partial<ChangeOrder> = {}): ChangeOrder {
  return {
    ...AUDIT,
    id: "co-1",
    project: "prj-1",
    contract: null,
    number: "CO-0001",
    title: "Иловаи девори иловагӣ",
    change_type: "scope_change",
    reason: "Дархости фармоишгар",
    status: "approved",
    cost_impact: "2500.00",
    schedule_impact_days: 5,
    currency: "TJS",
    requested_by: null,
    approved_by: null,
    effective_date: "2026-09-01",
    applied_at: null,
    is_applied: false,
    lines: [makeChangeOrderLine()],
    impacts: [],
    archived_at: null,
    ...overrides,
  };
}

export function makeChangeOrderSummary(
  overrides: Partial<ChangeOrderSummary> = {}
): ChangeOrderSummary {
  return {
    generated_at: "2026-08-09T12:00:00Z",
    change_order_id: "co-1",
    lines_total: "2500.00",
    cost_impact: "2500.00",
    schedule_impact_days: 5,
    applied: false,
    budget_id: "bud-1",
    budget_original_total: "1000000.00",
    budget_approved_changes_total: "100000.00",
    budget_current_total: "1100000.00",
    ...overrides,
  };
}

export function makeReportCatalog(
  overrides: Partial<FinanceReportCatalog> = {}
): FinanceReportCatalog {
  return {
    reports: [
      { slug: "project_budget", title: "Project budget", columns: ["project", "budget"] },
      { slug: "cost_report", title: "Cost report", columns: ["date", "cost_code", "amount"] },
    ],
    formats: ["csv", "xlsx"],
    ...overrides,
  };
}

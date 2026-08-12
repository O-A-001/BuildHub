// Ёварони тестҳои мавҷи 10.2–10.4.
//
// *** ФАРҚИ КАЛИДӢ АЗ `shared/__tests__/_support.ts` ***
// Он файл дар мавҷи W1 навишта шуда буд, вақте ки `packages/api-client`
// домени `executive`-ро НАДОШТ — бинобар ин роҳҳояшро ХУДАШ эълон мекард ва
// «тест сабз, саҳифа ба роҳи дигар меравад» имконпазир мемонд.
//
// Ин ҷо дарзи иваз ТАНҲО ШАБАКА аст: `createExecutiveApi` коди МАҲСУЛОТ аст
// ва ҳар даъвати саҳифа роҳи ВОҚЕИРО сабт мекунад. Роҳи бе коркард хатои
// ошкоро мепартояд.

import { ApiClientError, createExecutiveApi, type ExecutiveHttp } from "@buildhub/api-client";
import type {
  ApiError,
  ExecutiveActionItem,
  ExecutiveActionRequired,
  ExecutiveCompareResponse,
  ExecutiveDashboard,
  ExecutiveHealthDimension,
  ExecutiveKPIDefinition,
  ExecutiveKPITarget,
  ExecutiveKPIValue,
  ExecutiveKPIValueList,
  ExecutivePortfolio,
  ExecutivePreference,
  ExecutiveProjectDetail,
  ExecutiveProjectHealth,
  ExecutiveProjectListResponse,
  ExecutiveProjectListRow,
  ExecutiveSavedView,
  Paginated,
} from "@buildhub/types";

// =============================================================================
// 1. Дарзи шабака
// =============================================================================

export interface RecordedRequest {
  method: "getList" | "get" | "post" | "patch" | "put" | "del";
  path: string;
  params?: Record<string, unknown> | undefined;
  body?: unknown;
}

export type RouteHandler = (request: RecordedRequest) => unknown;

export interface TestExecutiveHttp {
  requests: RecordedRequest[];
  last: (path: string) => RecordedRequest | undefined;
  paramsFor: (path: string) => Record<string, unknown>;
}

export function makeExecutiveClient(handlers: Record<string, RouteHandler>): {
  client: { executive: ReturnType<typeof createExecutiveApi> };
  http: TestExecutiveHttp;
} {
  const requests: RecordedRequest[] = [];

  const dispatch = (request: RecordedRequest): unknown => {
    requests.push(request);
    const handler = handlers[request.path];
    if (handler === undefined) {
      throw new Error(`Роҳи бе коркард дар тест: ${request.method} ${request.path}`);
    }
    return handler(request);
  };

  const http: ExecutiveHttp = {
    getList: async (path, params) =>
      dispatch({ method: "getList", path, params: params as Record<string, unknown> }) as never,
    get: async (path, params) =>
      dispatch({ method: "get", path, params: params as Record<string, unknown> }) as never,
    post: async (path, body) => dispatch({ method: "post", path, body }) as never,
    patch: async (path, body) => dispatch({ method: "patch", path, body }) as never,
    put: async (path, body) => dispatch({ method: "put", path, body }) as never,
    del: async (path, body) => {
      dispatch({ method: "del", path, body });
    },
    withVersion: (body, expectedVersion) => ({ ...body, expected_version: expectedVersion }),
  };

  return {
    client: { executive: createExecutiveApi(http) },
    http: {
      requests,
      last: (path) => [...requests].reverse().find((request) => request.path === path),
      paramsFor: (path) =>
        ([...requests].reverse().find((request) => request.path === path)?.params ?? {}) as Record<
          string,
          unknown
        >,
    },
  };
}

export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

/** Хатои сервер бо ҳамон шакле, ки `ApiClient` месозад. */
export function apiError(
  status: number,
  code: string,
  options: { message?: string; requestId?: string; details?: ApiError["details"] } = {}
): ApiClientError {
  return new ApiClientError(status, {
    code,
    message: options.message ?? code,
    details: options.details ?? null,
    request_id: options.requestId ?? "req-test-1",
  });
}

// =============================================================================
// 2. Роҳҳо — АЙНАН он чи `createExecutiveApi` месозад
// =============================================================================

const ROOT = "/executive/";

export const ROUTES = {
  dashboard: `${ROOT}dashboard/`,
  actionRequired: `${ROOT}dashboard/action-required/`,
  projects: `${ROOT}projects/`,
  compare: `${ROOT}projects/compare/`,
  project: (id: string) => `${ROOT}projects/${id}/`,
  projectKpis: (id: string) => `${ROOT}projects/${id}/kpis/`,
  healthOverride: (id: string) => `${ROOT}projects/${id}/health-override/`,
  portfolios: `${ROOT}portfolios/`,
  portfolio: (id: string) => `${ROOT}portfolios/${id}/`,
  portfolioKpis: (id: string) => `${ROOT}portfolios/${id}/kpis/`,
  portfolioProjects: (id: string) => `${ROOT}portfolios/${id}/projects/`,
  portfolioProject: (id: string, projectId: string) =>
    `${ROOT}portfolios/${id}/projects/${projectId}/`,
  kpiRegistry: `${ROOT}kpis/`,
  kpiValues: `${ROOT}kpis/values/`,
  targets: `${ROOT}targets/`,
  target: (id: string) => `${ROOT}targets/${id}/`,
  preferences: `${ROOT}preferences/`,
  savedViews: `${ROOT}saved-views/`,
  savedView: (id: string) => `${ROOT}saved-views/${id}/`,
} as const;

// =============================================================================
// 3. Фабрикаҳо
// =============================================================================

const PERIOD = { code: "30d" as const, date_from: "2026-07-13", date_to: "2026-08-11" };
const GENERATED_AT = "2026-08-11T09:00:00Z";

export function makeDimension(
  overrides: Partial<ExecutiveHealthDimension> = {}
): ExecutiveHealthDimension {
  return {
    code: "schedule",
    status: "critical",
    points: 3,
    reason_key: "executive.health.schedule.delay_critical",
    detail: { delay_days: 45, critical_delay_days: 30 },
    ...overrides,
  };
}

export function makeHealth(
  overrides: Partial<ExecutiveProjectHealth> = {}
): ExecutiveProjectHealth {
  return {
    status: "critical",
    system_status: "critical",
    score: 4,
    blocking_dimensions: ["schedule"],
    dimensions: [
      makeDimension(),
      makeDimension({
        code: "cost",
        status: "good",
        points: 0,
        reason_key: "executive.health.cost.within_budget",
      }),
    ],
    override: null,
    ...overrides,
  };
}

/**
 * Сатри лоиҳа бо ҲАМАИ блокҳои домен.
 *
 * Тестҳои маска онро бо `omitFields` мебуранд — маҳз ҳамон коре, ки
 * `_mask_row`-и backend мекунад: калид УМУМАН нест, на `null`.
 */
export function makeProjectRow(
  overrides: Partial<ExecutiveProjectListRow> = {}
): ExecutiveProjectListRow {
  return {
    project_id: "prj-1",
    project_code: "P-001",
    project_name: "Tower A",
    project_status: "active",
    currency: "TJS",
    budget: "1000000.00",
    current_budget: "1000000.00",
    committed: "400000.00",
    actual: "350000.00",
    paid: "300000.00",
    invoiced: "320000.00",
    outstanding: "20000.00",
    etc: "650000.00",
    eac: "1000000.00",
    vac: "0.00",
    variance_percent: "0.00",
    margin_percent: "65.00",
    at_risk: false,
    progress_planned: "50.00",
    progress_actual: "42.00",
    progress_variance: "-8.00",
    progress_as_of: "2026-08-10",
    schedule_delay_days: 45,
    progress_at_risk: true,
    progress_stale: false,
    schedule_entries_total: 12,
    schedule_entries_overdue: 3,
    milestones_total: 6,
    milestones_achieved: 2,
    milestones_missed: 1,
    milestones_on_time: 2,
    milestones_critical_open: 1,
    milestone_on_time_rate: "1.0000",
    tasks_total: 40,
    tasks_open: 12,
    tasks_overdue: 5,
    defects_total: 9,
    defects_open: 4,
    defects_overdue: 2,
    defects_critical_open: 1,
    inspections_decided: 8,
    inspections_passed: 7,
    inspection_pass_rate: "0.8750",
    procurement_requests_pending: 2,
    procurement_orders_overdue: 1,
    units_total: 100,
    units_available: 40,
    units_reserved: 10,
    units_sold: 50,
    sell_through_rate: "50.00",
    inventory_value_total: "5000000.00",
    inventory_value_sold: "2500000.00",
    workforce_roster: 30,
    workforce_present_today: 25,
    workforce_worked_minutes: 12000,
    workforce_overtime_minutes: 600,
    receivables_scheduled: "800000.00",
    receivables_paid: "500000.00",
    receivables_outstanding: "300000.00",
    receivables_overdue: "120000.00",
    receivables_overdue_items: 4,
    collection_rate: "62.50",
    health: makeHealth(),
    ...overrides,
  };
}

/**
 * Калидҳоро аз объект БЕРУН мекунад — маҳз рафтори `_mask_row`.
 *
 * Ҳеҷ `null` гузошта намешавад: тамоми маънои тестҳои иҷозат маҳз дар
 * НАБУДАНи калид аст.
 */
export function omitFields<T extends object>(row: T, fields: readonly string[]): T {
  const clone = { ...row } as Record<string, unknown>;
  for (const field of fields) delete clone[field];
  return clone as T;
}

/** Майдонҳои `executive.view_financial` (`FINANCIAL_ROW_FIELDS`-и backend). */
export const FINANCIAL_FIELDS: readonly string[] = [
  "budget",
  "current_budget",
  "committed",
  "actual",
  "paid",
  "invoiced",
  "outstanding",
  "etc",
  "eac",
  "vac",
  "variance_percent",
  "margin_percent",
  "at_risk",
  "currency",
];

export function makeDashboard(overrides: Partial<ExecutiveDashboard> = {}): ExecutiveDashboard {
  return {
    generated_at: GENERATED_AT,
    period: PERIOD,
    cached: false,
    cards: [
      { code: "projects", value: "3", unit: "count" },
      { code: "budget", value: "1000000.00", unit: "currency" },
      { code: "actual", value: "350000.00", unit: "currency" },
      { code: "variance_percent", value: "0.00", unit: "percent" },
    ],
    projects: 3,
    health: { healthy: 1, watch: 1, at_risk: 0, critical: 1 },
    totals: {
      projects: 3,
      projects_at_risk: 1,
      current_budget: "1000000.00",
      margin_percent: "65.00",
      units_total: 100,
      receivables_overdue: "120000.00",
    },
    last_refreshed: "2026-08-10",
    ...overrides,
  };
}

export function makeActionItem(
  overrides: Partial<ExecutiveActionItem> = {}
): ExecutiveActionItem {
  return {
    code: "schedule.delay",
    severity: "critical",
    impact: "schedule",
    count: 1,
    reason_key: "executive.action.schedule.delay",
    project_id: "prj-1",
    project_code: "P-001",
    project_name: "Tower A",
    source_link: { type: "project", id: "prj-1" },
    priority: "40.5000",
    priority_inputs: {
      severity_weight: "9",
      impact_weight: "3",
      overdue_age_factor: "1.50",
      overdue_days: 45,
    },
    ...overrides,
  };
}

export function makeActionRequired(
  items: ExecutiveActionItem[] = [makeActionItem()]
): ExecutiveActionRequired {
  return { generated_at: GENERATED_AT, period: PERIOD, count: items.length, items };
}

export function makeProjectList(
  projects: ExecutiveProjectListRow[] = [makeProjectRow()]
): ExecutiveProjectListResponse {
  return { generated_at: GENERATED_AT, period: PERIOD, count: projects.length, projects };
}

export function makeProjectDetail(
  overrides: Partial<ExecutiveProjectDetail> = {}
): ExecutiveProjectDetail {
  return {
    generated_at: GENERATED_AT,
    period: PERIOD,
    project: { id: "prj-1", code: "P-001", name: "Tower A", status: "active" },
    health: makeHealth(),
    sections: {
      finance: { currency: "TJS", current_budget: "1000000.00", vac: "0.00" },
      progress: { progress_actual: "42.00", schedule_delay_days: 45 },
    },
    action_required: [makeActionItem()],
    ...overrides,
  };
}

export function makeCompare(
  overrides: Partial<ExecutiveCompareResponse> = {}
): ExecutiveCompareResponse {
  return {
    generated_at: GENERATED_AT,
    period: PERIOD,
    columns: ["currency", "current_budget", "schedule_delay_days"],
    projects: [
      {
        project_id: "prj-1",
        project_code: "P-001",
        project_name: "Tower A",
        health: "critical",
        values: { currency: "TJS", current_budget: "1000000.00", schedule_delay_days: 45 },
      },
      {
        project_id: "prj-2",
        project_code: "P-002",
        project_name: "Tower B",
        health: "healthy",
        values: { currency: "TJS", current_budget: "2000000.00", schedule_delay_days: 0 },
      },
    ],
    ...overrides,
  };
}

export function makeKpiValue(overrides: Partial<ExecutiveKPIValue> = {}): ExecutiveKPIValue {
  return {
    code: "finance.budget_total",
    name_key: "executive.kpi.finance.budget_total.name",
    domain: "finance",
    unit: "currency",
    direction: "informational",
    value: "1000000.00",
    previous: "900000.00",
    delta: "100000.00",
    delta_percent: "11.11",
    target: null,
    status: "no_target",
    source: "finance.services_analytics.project_rows",
    ...overrides,
  };
}

export function makeKpiValueList(
  kpis: ExecutiveKPIValue[] = [makeKpiValue()]
): ExecutiveKPIValueList {
  return {
    generated_at: GENERATED_AT,
    period: PERIOD,
    cached: false,
    count: kpis.length,
    kpis,
  };
}

export function makeKpiDefinition(
  overrides: Partial<ExecutiveKPIDefinition> = {}
): ExecutiveKPIDefinition {
  return {
    code: "sales.win_rate",
    name_key: "executive.kpi.sales.win_rate.name",
    domain: "sales",
    unit: "percent",
    direction: "higher_is_better",
    source_domain: "crm",
    description_key: "executive.kpi.sales.win_rate.description",
    accepts_target: true,
    target: null,
    ...overrides,
  };
}

export function makePortfolio(overrides: Partial<ExecutivePortfolio> = {}): ExecutivePortfolio {
  return {
    id: "pf-1",
    name: "Шимол",
    code: "NORTH",
    description: "",
    manager: null,
    status: "active",
    sort_order: 0,
    project_ids: ["prj-1"],
    project_count: 1,
    row_version: 3,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-02T10:00:00Z",
    ...overrides,
  };
}

export function makeTarget(overrides: Partial<ExecutiveKPITarget> = {}): ExecutiveKPITarget {
  return {
    id: "tgt-1",
    kpi_code: "sales.win_rate",
    project: null,
    portfolio: null,
    target_value: "40.0000",
    warning_threshold: null,
    critical_threshold: null,
    effective_from: "2026-01-01",
    effective_to: null,
    note: "",
    row_version: 2,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-02T10:00:00Z",
    ...overrides,
  };
}

export function makePreference(
  overrides: Partial<ExecutivePreference> = {}
): ExecutivePreference {
  return {
    id: "pref-1",
    card_order: [],
    hidden_widgets: [],
    default_project: null,
    default_portfolio: null,
    date_range_code: "last_30_days",
    compact: false,
    row_version: 1,
    updated_at: "2026-08-02T10:00:00Z",
    ...overrides,
  };
}

export function makeSavedView(overrides: Partial<ExecutiveSavedView> = {}): ExecutiveSavedView {
  return {
    id: "sv-1",
    name: "Лоиҳаҳои ман",
    slug: "my-projects",
    scope: "private",
    filters: {},
    route: "/executive/projects",
    is_owner: true,
    row_version: 1,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-02T10:00:00Z",
    ...overrides,
  };
}

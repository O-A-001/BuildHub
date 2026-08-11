// Ёварони тестҳои МАРКАЗИ ИДОРАИ РОҲБАРӢ (Phase 10).
//
// *** ФАРҚИ МУҲИМ АЗ PHASE 8/9 ***
// Дар `workforce`/`customers` дарзи иваз ТАНҲО шабака буд ва худи
// `createWorkforceApi`/`createCustomerPortalApi` коди МАҲСУЛОТ буд — бинобар
// ин ҳар даъвати саҳифа роҳи воқеиро сабт мекард. Дар мавҷи ҷорӣ домени
// `executive` дар `packages/api-client` ҲАНӮЗ НЕСТ ва ба он пакет даст
// расонида намешавад.
//
// Барои ҳамин ин ҷо танҳо ҶОИ ХОЛӢ бо ҳамон шакли `*Http`-и Phase 9 сохта
// мешавад: `getList/get/post/patch/del/withVersion`. Вақте ки
// `createExecutiveApi` пайдо шавад, `makeExecutiveClient` бо як сатр ба он
// васл мешавад ва ҳеҷ тест тағйир намеёбад — ҳама аллакай тавассути
// `ROUTES` ва `RecordedRequest` кор мекунанд.
//
// Роҳи бе коркард хатои ОШКОРО мепартояд — камбудии «тест сабз, саҳифа ба
// роҳи дигар меравад» ҳамон тавр баста мемонад.

import { ApiClientError } from "@buildhub/api-client";
import type { ApiError, Paginated } from "@buildhub/types";

// =============================================================================
// 1. Дарзи шабака
// =============================================================================

export interface RecordedRequest {
  method: "getList" | "get" | "post" | "patch" | "del";
  path: string;
  params?: Record<string, unknown> | undefined;
  body?: unknown;
}

/**
 * Шакли ояндаи `ExecutiveHttp` (ҳамон қарордоди `CustomerPortalHttp`).
 *
 * Ин интерфейс дар ин ҷо эълон мешавад, на дар `packages/api-client` —
 * мавҷи ҷорӣ ба он пакет даст намерасонад.
 */
export interface ExecutiveHttp {
  getList: <T>(path: string, params?: unknown) => Promise<Paginated<T>>;
  get: <T>(path: string, params?: unknown) => Promise<T>;
  post: <T>(path: string, body?: unknown) => Promise<T>;
  patch: <T>(path: string, body?: unknown) => Promise<T>;
  del: (path: string, body?: unknown) => Promise<void>;
  withVersion: (body: Record<string, unknown>, expectedVersion: number) => Record<string, unknown>;
}

export interface TestExecutiveHttp {
  http: ExecutiveHttp;
  requests: RecordedRequest[];
  last: (path: string) => RecordedRequest | undefined;
}

export type RouteHandler = (request: RecordedRequest) => unknown;

export function createTestExecutiveHttp(
  handlers: Record<string, RouteHandler>
): TestExecutiveHttp {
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

/** `client`-и санҷишӣ бо домени роҳбарӣ (ҳарду сарҳад дар як seam). */
export function makeExecutiveClient(handlers: Record<string, RouteHandler>): {
  client: { executive: ExecutiveHttp };
  http: TestExecutiveHttp;
} {
  const http = createTestExecutiveHttp(handlers);
  return { client: { executive: http.http }, http };
}

export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

/** Хатои сервер бо ҳамон шаклест, ки `ApiClient` месозад. */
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
// 2. Роҳҳо — ҳамон сатрҳое, ки `createExecutiveApi` хоҳад сохт
// =============================================================================

export const ROUTES = {
  overview: "/executive/overview/",
  company: "/executive/company/",
  portfolio: "/executive/portfolio/",
  portfolioProject: (id: string) => `/executive/portfolio/${id}/`,
  sales: "/executive/sales/",
  financial: "/executive/financial/",
  operations: "/executive/operations/",
  workforce: "/executive/workforce/",
  customers: "/executive/customers/",
  risks: "/executive/risks/",
  risk: (id: string) => `/executive/risks/${id}/`,
  riskTransition: (id: string) => `/executive/risks/${id}/transition/`,
  riskMatrix: "/executive/risks/matrix/",
  alerts: "/executive/alerts/",
  alert: (id: string) => `/executive/alerts/${id}/`,
  alertAcknowledge: (id: string) => `/executive/alerts/${id}/acknowledge/`,
  alertResolve: (id: string) => `/executive/alerts/${id}/resolve/`,
  targets: "/executive/targets/",
  target: (id: string) => `/executive/targets/${id}/`,
  reports: "/executive/reports/",
} as const;

// =============================================================================
// 3. Фабрикаҳо
// =============================================================================
//
// Типҳо ин ҷо МАҲАЛЛӢ эълон мешаванд: `@buildhub/types` ҳанӯз домени
// `executive`-ро надорад ва мавҷи ҷорӣ ба он даст намерасонад. Номи майдонҳо
// қасдан `snake_case`-и DRF аст, то ҳангоми пайдо шудани типҳои воқеӣ
// иваз кардани онҳо як тағйири механикӣ бошад.

const AUDIT = {
  created_at: "2026-08-01T10:00:00Z",
  updated_at: "2026-08-02T10:00:00Z",
  row_version: 3,
} as const;

/** Як нишондиҳанда бо қимати давра, фарқ ва ҳадаф. */
export interface ExecutiveKpiFixture {
  key: string;
  /** `DecimalString` — ҳамеша сатр. */
  value: string;
  previous_value: string | null;
  delta: string | null;
  delta_percent: string | null;
  delta_direction: "up" | "down" | "flat" | null;
  target_value: string | null;
  target_status: string | null;
  currency: string | null;
  unit: string;
}

export function makeKpi(overrides: Partial<ExecutiveKpiFixture> = {}): ExecutiveKpiFixture {
  return {
    key: "company.revenue",
    value: "1250000.00",
    previous_value: "1100000.00",
    delta: "150000.00",
    delta_percent: "13.64",
    delta_direction: "up",
    target_value: "1300000.00",
    target_status: "behind",
    currency: "TJS",
    unit: "money",
    ...overrides,
  };
}

/** Лаҳзанигори KPI-ҳо (§98 — ҳар экран синну соли худро нишон медиҳад). */
export interface ExecutiveSnapshotFixture {
  period: string;
  date_from: string;
  date_to: string;
  computed_at: string;
  currency: string;
  kpis: ExecutiveKpiFixture[];
}

export function makeSnapshot(
  overrides: Partial<ExecutiveSnapshotFixture> = {}
): ExecutiveSnapshotFixture {
  return {
    period: "month",
    date_from: "2026-08-01",
    date_to: "2026-08-31",
    computed_at: "2026-08-11T09:00:00Z",
    currency: "TJS",
    kpis: [makeKpi()],
    ...overrides,
  };
}

/** Сатри портфели лоиҳаҳо. */
export interface ExecutivePortfolioFixture {
  id: string;
  project: string;
  project_name: string;
  health_status: string;
  health_score: number;
  completion_percent: string;
  budget_used_percent: string;
  schedule_variance_days: number;
  contract_value: string;
  forecast_cost: string;
  margin_percent: string;
  currency: string;
  open_risks: number;
  created_at: string;
  updated_at: string;
  row_version: number;
}

export function makePortfolioRow(
  overrides: Partial<ExecutivePortfolioFixture> = {}
): ExecutivePortfolioFixture {
  return {
    ...AUDIT,
    id: "pf-1",
    project: "prj-1",
    project_name: "Tower A",
    health_status: "watch",
    health_score: 72,
    completion_percent: "48.50",
    budget_used_percent: "52.10",
    schedule_variance_days: -6,
    contract_value: "12500000.00",
    forecast_cost: "11800000.00",
    margin_percent: "5.60",
    currency: "TJS",
    open_risks: 4,
    ...overrides,
  };
}

/** Хавф аз феҳрист. */
export interface ExecutiveRiskFixture {
  id: string;
  risk_number: string;
  title: string;
  category: string;
  status: string;
  level: string;
  likelihood: string;
  impact: string;
  project: string | null;
  project_name: string;
  owner: string | null;
  mitigation: string;
  due_date: string | null;
  identified_at: string;
  created_at: string;
  updated_at: string;
  row_version: number;
}

export function makeRisk(overrides: Partial<ExecutiveRiskFixture> = {}): ExecutiveRiskFixture {
  return {
    ...AUDIT,
    id: "rsk-1",
    risk_number: "RSK-000001",
    title: "Таъхири таъминоти бетон",
    category: "supply",
    status: "open",
    level: "high",
    likelihood: "likely",
    impact: "major",
    project: "prj-1",
    project_name: "Tower A",
    owner: null,
    mitigation: "Пудратчии дуюм ҷалб карда мешавад",
    due_date: "2026-09-15",
    identified_at: "2026-08-01",
    ...overrides,
  };
}

/** Як ҳуҷайраи матритсаи хавф. */
export interface ExecutiveRiskMatrixCellFixture {
  likelihood: string;
  impact: string;
  count: number;
  level: string;
}

export function makeMatrixCell(
  overrides: Partial<ExecutiveRiskMatrixCellFixture> = {}
): ExecutiveRiskMatrixCellFixture {
  return {
    likelihood: "likely",
    impact: "major",
    count: 3,
    level: "high",
    ...overrides,
  };
}

/** Огоҳинома. */
export interface ExecutiveAlertFixture {
  id: string;
  alert_number: string;
  title: string;
  category: string;
  severity: string;
  status: string;
  project: string | null;
  project_name: string;
  rule: string;
  threshold_value: string | null;
  observed_value: string | null;
  raised_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
  row_version: number;
}

export function makeAlert(overrides: Partial<ExecutiveAlertFixture> = {}): ExecutiveAlertFixture {
  return {
    ...AUDIT,
    id: "alt-1",
    alert_number: "ALT-000001",
    title: "Қарзи мӯҳлаташ гузашта аз ҳад баромад",
    category: "cash",
    severity: "critical",
    status: "new",
    project: "prj-1",
    project_name: "Tower A",
    rule: "overdue_receivables_over_threshold",
    threshold_value: "500000.00",
    observed_value: "812000.00",
    raised_at: "2026-08-10T06:00:00Z",
    acknowledged_at: null,
    resolved_at: null,
    ...overrides,
  };
}

/** Ҳадафи давраӣ. */
export interface ExecutiveTargetFixture {
  id: string;
  metric: string;
  period: string;
  date_from: string;
  date_to: string;
  target_value: string;
  actual_value: string | null;
  achievement_percent: string | null;
  status: string;
  currency: string | null;
  owner: string | null;
  locked: boolean;
  created_at: string;
  updated_at: string;
  row_version: number;
}

export function makeTarget(
  overrides: Partial<ExecutiveTargetFixture> = {}
): ExecutiveTargetFixture {
  return {
    ...AUDIT,
    id: "tgt-1",
    metric: "company.revenue",
    period: "month",
    date_from: "2026-08-01",
    date_to: "2026-08-31",
    target_value: "1300000.00",
    actual_value: "1250000.00",
    achievement_percent: "96.15",
    status: "behind",
    currency: "TJS",
    owner: null,
    locked: false,
    ...overrides,
  };
}

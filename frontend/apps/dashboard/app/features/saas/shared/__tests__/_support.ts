// Ёварони тестҳои ПЛАТФОРМАИ SaaS (Phase 11).
//
// *** ФАРҚИ МУҲИМ АЗ PHASE 8/9 ***
// Дар `workforce`/`customers` дарзи иваз ТАНҲО шабака буд ва худи
// `createWorkforceApi` коди МАҲСУЛОТ буд — бинобар ин ҳар даъвати саҳифа роҳи
// воқеиро сабт мекард. Дар мавҷи ҷорӣ домени `saas` дар
// `packages/api-client` ҲАНӮЗ НЕСТ ва ба он пакет даст расонида намешавад
// (гурӯҳи backend танҳо моделҳо ва кодҳои хаторо сохт).
//
// Барои ҳамин ин ҷо ҶОИ ХОЛӢ бо ҳамон шакли `*Http`-и Phase 9/10 сохта
// мешавад: `getList/get/post/patch/del/withVersion`. Вақте ки `createSaasApi`
// пайдо шавад, `makeSaasClient` бо як сатр ба он васл мешавад ва ҳеҷ тест
// тағйир намеёбад — ҳама аллакай тавассути `ROUTES` ва `RecordedRequest` кор
// мекунанд.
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

/** Шакли ояндаи `SaasHttp` (ҳамон қарордоди `ExecutiveHttp`). */
export interface SaasHttp {
  getList: <T>(path: string, params?: unknown) => Promise<Paginated<T>>;
  get: <T>(path: string, params?: unknown) => Promise<T>;
  post: <T>(path: string, body?: unknown) => Promise<T>;
  patch: <T>(path: string, body?: unknown) => Promise<T>;
  del: (path: string, body?: unknown) => Promise<void>;
  withVersion: (body: Record<string, unknown>, expectedVersion: number) => Record<string, unknown>;
}

export interface TestSaasHttp {
  http: SaasHttp;
  requests: RecordedRequest[];
  last: (path: string) => RecordedRequest | undefined;
}

export type RouteHandler = (request: RecordedRequest) => unknown;

export function createTestSaasHttp(handlers: Record<string, RouteHandler>): TestSaasHttp {
  const requests: RecordedRequest[] = [];

  const dispatch = (request: RecordedRequest): unknown => {
    requests.push(request);
    const handler = handlers[request.path];
    if (handler === undefined) {
      throw new Error(`Роҳи бе коркард дар тест: ${request.method} ${request.path}`);
    }
    return handler(request);
  };

  const http: SaasHttp = {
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

/** `client`-и санҷишӣ бо домени SaaS (ҳарду сарҳад дар як seam). */
export function makeSaasClient(handlers: Record<string, RouteHandler>): {
  client: { saas: SaasHttp };
  http: TestSaasHttp;
} {
  const http = createTestSaasHttp(handlers);
  return { client: { saas: http.http }, http };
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

/**
 * 409 `plan_limit_reached` бо ҳамон `details`-е, ки backend ваъда додааст:
 * `{resource, current, limit, upgrade_required}`.
 */
export function planLimitError(
  overrides: Partial<{
    resource: string;
    current: number;
    limit: number;
    upgrade_required: boolean;
    requestId: string;
  }> = {}
): ApiClientError {
  return apiError(409, "plan_limit_reached", {
    requestId: overrides.requestId ?? "req-limit-1",
    details: {
      resource: overrides.resource ?? "users",
      current: overrides.current ?? 50,
      limit: overrides.limit ?? 50,
      upgrade_required: overrides.upgrade_required ?? true,
    },
  });
}

// =============================================================================
// 2. Роҳҳо — ҳамон сатрҳое, ки `createSaasApi` хоҳад сохт
// =============================================================================

export const ROUTES = {
  plans: "/subscriptions/plans/",
  plan: (code: string) => `/subscriptions/plans/${code}/`,
  subscription: "/subscriptions/current/",
  changePlan: "/subscriptions/current/change-plan/",
  cancel: "/subscriptions/current/cancel/",
  usage: "/subscriptions/usage/",
  invoices: "/billing/invoices/",
  invoice: (id: string) => `/billing/invoices/${id}/`,
  onboarding: "/onboarding/",
} as const;

// =============================================================================
// 3. Фабрикаҳо
// =============================================================================
//
// Типҳо ин ҷо МАҲАЛЛӢ эълон мешаванд: `@buildhub/types` ҳанӯз домени `saas`-ро
// надорад ва мавҷи ҷорӣ ба он даст намерасонад. Номи майдонҳо қасдан
// `snake_case`-и DRF аст, то ҳангоми пайдо шудани типҳои воқеӣ иваз кардани
// онҳо як тағйири механикӣ бошад.
//
// Ҳар маблағ `DecimalString` аст — ҳеҷ ҷо `number`.

/** Як план аз каталог. */
export interface SaasPlanFixture {
  code: string;
  name: string;
  description: string;
  monthly_price: string;
  annual_price: string;
  currency: string;
  billing_period: string;
  trial_days: number;
  is_public: boolean;
  entitlements: Record<string, boolean>;
  limits: Record<string, number | null>;
}

export function makePlan(overrides: Partial<SaasPlanFixture> = {}): SaasPlanFixture {
  return {
    code: "professional",
    name: "Professional",
    description: "",
    // Садяки ғайрисифр қасдан аст: `parseFloat` онро гум мекунад.
    monthly_price: "1250.10",
    annual_price: "13500.00",
    currency: "TJS",
    billing_period: "monthly",
    trial_days: 14,
    is_public: true,
    // Кодҳо аз реестрҳои backend: `feature_registry` ва `limit_registry`.
    entitlements: { crm: true, construction: true, finance: true },
    limits: { users: 50, projects: 10, storage_bytes: 107374182400 },
    ...overrides,
  };
}

/** Обунаи ҷории ширкат. */
export interface SaasSubscriptionFixture {
  id: string;
  plan_code: string;
  status: string;
  starts_at: string;
  ends_at: string | null;
  trial_ends_at: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  grace_until: string | null;
  previous_plan_code: string;
  is_active: boolean;
  row_version: number;
}

export function makeSubscription(
  overrides: Partial<SaasSubscriptionFixture> = {}
): SaasSubscriptionFixture {
  return {
    id: "sub-1",
    plan_code: "professional",
    status: "active",
    starts_at: "2026-01-01T00:00:00Z",
    ends_at: null,
    trial_ends_at: null,
    current_period_start: "2026-08-01T00:00:00Z",
    current_period_end: "2026-09-01T00:00:00Z",
    cancel_at_period_end: false,
    grace_until: null,
    previous_plan_code: "",
    is_active: true,
    row_version: 3,
    ...overrides,
  };
}

/** Як сатри истифодаи ҳудуд. */
export interface SaasUsageFixture {
  metric: string;
  used: number;
  /** `null` = бемаҳдудият. */
  limit: number | null;
}

export function makeUsage(overrides: Partial<SaasUsageFixture> = {}): SaasUsageFixture {
  return { metric: "users", used: 8, limit: 10, ...overrides };
}

/** Ҳисобномаи обуна. */
export interface SaasInvoiceFixture {
  id: string;
  number: string;
  status: string;
  issued_at: string;
  due_at: string;
  paid_at: string | null;
  amount: string;
  currency: string;
}

export function makeInvoice(overrides: Partial<SaasInvoiceFixture> = {}): SaasInvoiceFixture {
  return {
    id: "inv-1",
    number: "2026-000123",
    status: "paid",
    issued_at: "2026-08-01T00:00:00Z",
    due_at: "2026-08-15T00:00:00Z",
    paid_at: "2026-08-03T00:00:00Z",
    amount: "1250.10",
    currency: "TJS",
    ...overrides,
  };
}

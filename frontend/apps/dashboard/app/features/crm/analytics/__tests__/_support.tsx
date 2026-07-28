// Ёварони тестҳои таҳлил ва мизи корӣ.
//
// *** ЧАРО ХУДИ `createCrmApi` ИСТИФОДА МЕШАВАД, НА ОБЪЕКТИ СОХТА ***
// Агар дар тест объекти `{ analytics: { summary: vi.fn() } }` месохтем, роҳҳои
// воқеӣ (`/crm/analytics/summary/`) ҳеҷ гоҳ санҷида намешуданд: хатои чопӣ дар
// ҳамон сатр то production мерасид. Ин ҷо ба ҷои он дарзи ШАБАКА иваз мешавад —
// `CrmHttp`. Тамоми қабати домен (`createAnalyticsApi`) ҳамон коди воқеист, ва
// тест роҳ ва параметрҳои ҳақиқиро мебинад.
//
// Ин ҳамон қоидаи «mock кардани сарҳади шабака мумкин аст, mock кардани худи
// компонент — не».

import { createCrmApi, type CrmHttp, type QueryParams } from "@buildhub/api-client";
import type {
  Building,
  CrmAgentRow,
  CrmAnalyticsActivities,
  CrmAnalyticsAgents,
  CrmAnalyticsFunnel,
  CrmAnalyticsPipeline,
  CrmAnalyticsReservations,
  CrmAnalyticsShowings,
  CrmAnalyticsSources,
  CrmAnalyticsSummary,
  CrmFunnelStep,
  CrmPipelineStage,
  CrmSourceRow,
  Paginated,
  Project,
  TimelineEvent,
} from "@buildhub/types";

// --- дарзи шабака ------------------------------------------------------------

export interface HttpCall {
  method: "get" | "getList";
  path: string;
  params: QueryParams | undefined;
}

/** Ҷавоб барои як роҳ; функсия имкон медиҳад, ки ҳар даъват ҷавоби дигар диҳад. */
export type RouteHandler = (params: QueryParams | undefined) => Promise<unknown>;

export interface TestCrmHttp {
  http: CrmHttp;
  calls: HttpCall[];
  /** Параметрҳои ОХИРИНи як роҳ — барои санҷиши филтрҳо. */
  lastParams: (path: string) => QueryParams | undefined;
  callCount: (path: string) => number;
}

/** Ҷавоби омодаи як роҳ. */
export function respond(value: unknown): RouteHandler {
  return () => Promise.resolve(value);
}

/**
 * `CrmHttp`-и санҷишӣ, ки аз рӯи РОҲ ҷавоб медиҳад.
 *
 * Роҳи номаълум хатои возеҳ мепартояд, на `undefined`: ҳамин тавр дархости
 * ғайричашмдошт дарҳол дида мешавад ва тест бо паёми фаҳмо меафтад.
 */
export function createTestCrmHttp(routes: Readonly<Record<string, RouteHandler>>): TestCrmHttp {
  const calls: HttpCall[] = [];

  const dispatch = async (
    method: "get" | "getList",
    path: string,
    params: QueryParams | undefined
  ): Promise<unknown> => {
    calls.push({ method, path, params });
    const handler = routes[path];
    if (handler === undefined) throw new Error(`Роҳи номаълум дар тест: ${path}`);
    return handler(params);
  };

  const http: CrmHttp = {
    // Дарзи транспорт generic аст ва типи ҷавобро донистан наметавонад — маҳз
    // барои ҳамин `as T` ин ҷо ҳатмист ва ЯГОНА cast-и ин файл мебошад.
    get: async <T,>(path: string, params?: QueryParams): Promise<T> =>
      (await dispatch("get", path, params)) as T,
    getList: async <T,>(path: string, params?: QueryParams): Promise<Paginated<T>> =>
      (await dispatch("getList", path, params)) as Paginated<T>,
    post: () => Promise.reject(new Error("POST дар таҳлил вуҷуд надорад")),
    patch: () => Promise.reject(new Error("PATCH дар таҳлил вуҷуд надорад")),
    del: () => Promise.reject(new Error("DELETE дар таҳлил вуҷуд надорад")),
    upload: () => Promise.reject(new Error("upload дар таҳлил вуҷуд надорад")),
    withVersion: (body, expectedVersion) => ({ ...body, expected_version: expectedVersion }),
  };

  return {
    http,
    calls,
    lastParams: (path) => calls.filter((call) => call.path === path).at(-1)?.params,
    callCount: (path) => calls.filter((call) => call.path === path).length,
  };
}

/** Ҷавоби саҳифабандишуда. */
export function page<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

// --- луғатҳо ва мета ---------------------------------------------------------

/** Роҳҳое, ки `useCrmDictionaries` ҳамеша мепурсад (ҳафттоаш). */
export function dictionaryRoutes(
  overrides: Readonly<Record<string, RouteHandler>> = {}
): Record<string, RouteHandler> {
  return {
    "/crm/lead-sources/": respond(page([])),
    "/crm/deal-stages/": respond(page([])),
    "/crm/lost-reasons/": respond(page([])),
    "/crm/activity-types/": respond(page([])),
    "/crm/sales-teams/": respond(page([])),
    "/crm/meta/enums/": respond({
      enums: {
        ActivityStatus: [
          { value: "planned", label: "Planned" },
          { value: "in_progress", label: "In progress" },
          { value: "completed", label: "Completed" },
          { value: "cancelled", label: "Cancelled" },
          { value: "missed", label: "Missed" },
        ],
        ShowingStatus: [
          { value: "scheduled", label: "Scheduled" },
          { value: "confirmed", label: "Confirmed" },
          { value: "completed", label: "Completed" },
          { value: "cancelled", label: "Cancelled" },
          { value: "no_show", label: "No show" },
          { value: "rescheduled", label: "Rescheduled" },
        ],
      },
    }),
    "/crm/meta/statuses/": respond({ statuses: {} }),
    ...overrides,
  };
}

// --- фикстураҳои таҳлил ------------------------------------------------------

const ENVELOPE = {
  scope: "company" as const,
  date_from: "2026-04-01T00:00:00Z",
  date_to: "2026-06-30T23:59:59Z",
};

export function makeSummary(overrides: Partial<CrmAnalyticsSummary> = {}): CrmAnalyticsSummary {
  return {
    ...ENVELOPE,
    new_leads: 120,
    unassigned_leads: 7,
    hot_leads: 14,
    overdue_followups: 3,
    today_activities: 5,
    today_showings: 2,
    active_holds: 9,
    expiring_holds: 1,
    pipeline_value: "1234567.89",
    weighted_pipeline_value: "456789.12",
    won_this_period: 15,
    conversion_rate: "0.1250",
    ...overrides,
  };
}

export function makeFunnelStep(
  step: string,
  overrides: Partial<CrmFunnelStep> = {}
): CrmFunnelStep {
  return {
    step,
    count: 0,
    conversion_from_previous: "0.0000",
    conversion_from_start: "0.0000",
    drop_off: 0,
    avg_transition_days: null,
    ...overrides,
  };
}

export function makeFunnel(steps: CrmFunnelStep[]): CrmAnalyticsFunnel {
  return { ...ENVELOPE, steps };
}

export function makeStage(
  id: string,
  name: string,
  overrides: Partial<CrmPipelineStage> = {}
): CrmPipelineStage {
  return {
    stage: { id, code: id, name },
    deal_count: 1,
    total_value: "1000.00",
    weighted_value: "500.00",
    average_value: "1000.00",
    average_age_days: "3.50",
    stale_count: 0,
    expected_close_value: "0.00",
    ...overrides,
  };
}

export function makePipeline(
  stages: CrmPipelineStage[],
  overrides: Partial<CrmAnalyticsPipeline> = {}
): CrmAnalyticsPipeline {
  return {
    ...ENVELOPE,
    stale_days: 14,
    stale_definition: "Deal-и OPEN, ки ҳаракат накардааст.",
    stages,
    ...overrides,
  };
}

export function makeSourceRow(
  code: string,
  overrides: Partial<CrmSourceRow> = {}
): CrmSourceRow {
  return {
    source: `src-${code}`,
    code,
    name: code.toUpperCase(),
    lead_count: 0,
    qualified_count: 0,
    opportunity_count: 0,
    reservation_count: 0,
    won_count: 0,
    conversion_rate: "0.0000",
    pipeline_value: "0.00",
    average_deal_value: null,
    ...overrides,
  };
}

/** Сатри ҷамъбастии «бе манбаъ» — маҳз ҳамон шакле, ки backend медиҳад. */
export function makeUnknownSource(overrides: Partial<CrmSourceRow> = {}): CrmSourceRow {
  return makeSourceRow("unknown", { source: null, name: "Номаълум", ...overrides });
}

export function makeSources(sources: CrmSourceRow[]): CrmAnalyticsSources {
  return { ...ENVELOPE, sources };
}

export function makeAgentRow(
  id: string,
  displayName: string,
  overrides: Partial<CrmAgentRow> = {}
): CrmAgentRow {
  return {
    agent: { id, display_name: displayName },
    assigned_leads: 10,
    new_leads: 4,
    qualified_leads: 3,
    active_deals: 2,
    pipeline_value: "5000.00",
    weighted_value: "2500.00",
    activities_completed: 6,
    overdue_activities: 1,
    showings_completed: 2,
    reservations_created: 1,
    reservations_confirmed: 1,
    conversion_rate: "0.2000",
    avg_first_response_hours: "2.50",
    ...overrides,
  };
}

export function makeAgents(agents: CrmAgentRow[]): CrmAnalyticsAgents {
  return { ...ENVELOPE, agents };
}

export function makeActivities(
  overrides: Partial<CrmAnalyticsActivities> = {}
): CrmAnalyticsActivities {
  return {
    ...ENVELOPE,
    by_status: { planned: 4, in_progress: 0, completed: 6, cancelled: 0, missed: 0 },
    completed_in_period: 6,
    overdue_now: 2,
    avg_completion_hours: "3.25",
    ...overrides,
  };
}

export function makeShowings(overrides: Partial<CrmAnalyticsShowings> = {}): CrmAnalyticsShowings {
  return {
    ...ENVELOPE,
    by_status: {
      scheduled: 3,
      confirmed: 2,
      completed: 4,
      cancelled: 0,
      no_show: 1,
      rescheduled: 0,
    },
    total_in_period: 10,
    no_show_rate: "0.1000",
    completed_in_period: 4,
    upcoming_7_days: 5,
    ...overrides,
  };
}

export function makeReservations(
  overrides: Partial<CrmAnalyticsReservations> = {}
): CrmAnalyticsReservations {
  return {
    ...ENVELOPE,
    current: { active_holds: 9, expiring_soon: 2, reserved_inventory_value: "980000.00" },
    period: {
      confirmed: 4,
      expired: 3,
      cancelled: 2,
      released: 1,
      avg_hold_duration_hours: "36.50",
      confirmation_rate: "0.4000",
      expiry_rate: "0.3000",
    },
    ...overrides,
  };
}

export function makeTimelineEvent(overrides: Partial<TimelineEvent> = {}): TimelineEvent {
  return {
    event_type: "lead.created",
    occurred_at: "2026-06-20T09:00:00Z",
    actor: { id: "u-1", display_name: "Karim S." },
    subject: { type: "lead", id: "l-1" },
    summary: "Lead сохта шуд",
    metadata: {},
    ...overrides,
  };
}

// --- ҳамаи роҳҳои таҳлил -----------------------------------------------------

/** Ҳашт роҳи таҳлил + лента, ҳамааш бо маълумоти пешфарзи солим. */
export function analyticsRoutes(
  overrides: Readonly<Record<string, RouteHandler>> = {}
): Record<string, RouteHandler> {
  return {
    "/crm/analytics/summary/": respond(makeSummary()),
    "/crm/analytics/funnel/": respond(makeFunnel([makeFunnelStep("lead_created", { count: 10 })])),
    "/crm/analytics/pipeline/": respond(makePipeline([makeStage("s-1", "Аввалин тамос")])),
    "/crm/analytics/sources/": respond(
      makeSources([makeSourceRow("instagram", { lead_count: 5 }), makeUnknownSource()])
    ),
    "/crm/analytics/agents/": respond(makeAgents([makeAgentRow("u-1", "Karim S.")])),
    "/crm/analytics/activities/": respond(makeActivities()),
    "/crm/analytics/showings/": respond(makeShowings()),
    "/crm/analytics/reservations/": respond(makeReservations()),
    "/crm/timeline/": respond(page([makeTimelineEvent()])),
    ...dictionaryRoutes(),
    ...overrides,
  };
}

/** Лоиҳаи ҳадди ақали типнок — танҳо барои рӯйхати филтр. */
export function makeProjectStub(id: string, name: string): Project {
  return {
    id,
    name,
    code: id,
    status: "active",
    project_type: "residential",
    city: "Dushanbe",
    currency: "TJS",
    is_active: true,
    archived_at: null,
    buildings_count: 0,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    row_version: 1,
  };
}

export function makeBuildingStub(id: string, name: string, project: string): Building {
  return {
    id,
    project,
    name,
    code: id,
    building_number: "1",
    status: "under_construction",
    construction_type: "monolithic",
    floors_above_ground: 5,
    is_active: true,
    archived_at: null,
    sort_order: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    row_version: 1,
  };
}

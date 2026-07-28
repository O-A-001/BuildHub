// Ёварони тестии домени deal.
//
// *** ЧАРО `createCrmApi` БО HTTP-и СОХТА, НА ОБЪЕКТИ ДАСТӢ ***
// Агар тест `client.crm.opportunities`-ро ҳамчун объекти оддии mock медод, вай
// қисми муҳимтарини қарордодро НАМЕСАНҶИД: роҳи воқеӣ
// (`/crm/opportunities/{id}/change-stage/`), шакли бадан ва мавҷудияти
// `expected_version`. Ин ҷо API-и ҲАҚИҚӢ сохта мешавад ва танҳо сарҳади шабака
// (`CrmHttp`) иваз мегардад — маҳз ҳамон ҷое, ки иваз кардан ҷоиз аст.
//
// Ҳар даъват сабт мешавад, бинобар ин тест метавонад бигӯяд: «маҳз ЯК POST
// рафт ва бадани он маҳз ҳамин буд».

import { vi } from "vitest";
import { createCrmApi, type CrmHttp } from "@buildhub/api-client";
import type {
  DealStage,
  LostReason,
  OpportunityAllowedActions,
  OpportunityAllowedStage,
  OpportunityDetail,
  OpportunityListItem,
  OpportunityStageHistoryItem,
  Paginated,
  SalesTeam,
} from "@buildhub/types";

export type TestQueryParams = Record<string, string | number | boolean | undefined | null>;

export interface RecordedCall {
  path: string;
  params?: TestQueryParams | undefined;
  body?: unknown;
}

export interface HttpRecorder {
  getList: RecordedCall[];
  get: RecordedCall[];
  post: RecordedCall[];
  patch: RecordedCall[];
}

export interface CrmHttpRoutes {
  getList?: (path: string, params?: TestQueryParams) => Promise<unknown> | undefined;
  get?: (path: string, params?: TestQueryParams) => Promise<unknown> | undefined;
  post?: (path: string, body: unknown) => Promise<unknown> | undefined;
  patch?: (path: string, body: unknown) => Promise<unknown> | undefined;
}

export function paginated<T>(results: T[], count = results.length, next: string | null = null): Paginated<T> {
  return { count, next, previous: null, results };
}

export interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

export function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  let reject: (reason: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// --- луғатҳо ------------------------------------------------------------------
export function makeDealStage(overrides: Partial<DealStage> = {}): DealStage {
  return {
    id: "stage-new",
    company: "company-1",
    is_global: false,
    code: "new",
    name: "Нав",
    description: "",
    is_active: true,
    sort_order: 10,
    is_closed: false,
    is_system: true,
    color: "",
    icon: "",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

export function makeLostReason(overrides: Partial<LostReason> = {}): LostReason {
  return {
    id: "lost-1",
    company: "company-1",
    is_global: false,
    code: "price",
    name: "Нарх",
    description: "",
    is_active: true,
    sort_order: 10,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

export function makeSalesTeam(overrides: Partial<SalesTeam> = {}): SalesTeam {
  return {
    id: "team-1",
    company: "company-1",
    code: "north",
    name: "Дастаи шимол",
    manager: null,
    members: [],
    projects: [],
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

/** Ду сутуни тахта — камтарин маҷмӯае, ки кӯчонидан маъно дорад. */
export const DEFAULT_STAGES: DealStage[] = [
  makeDealStage({ id: "stage-new", code: "new", name: "Нав", sort_order: 10 }),
  makeDealStage({
    id: "stage-qualified",
    code: "qualified",
    name: "Тасдиқшуда",
    sort_order: 20,
  }),
  // Марҳилаи ХОТИМАВӢ — тахта набояд онро ҳамчун сутун нишон диҳад.
  makeDealStage({
    id: "stage-won",
    code: "won",
    name: "Бурд",
    sort_order: 90,
    is_closed: true,
  }),
];

export const META_ENUMS = {
  enums: {
    OpportunityStatus: [
      { value: "open", label: "Кушода" },
      { value: "won", label: "Бурд" },
      { value: "lost", label: "Бохт" },
      { value: "cancelled", label: "Бекоршуда" },
      { value: "archived", label: "Бойгонишуда" },
    ],
    LeadPriority: [
      { value: "low", label: "Паст" },
      { value: "normal", label: "Муқаррарӣ" },
      { value: "high", label: "Баланд" },
      { value: "urgent", label: "Таъҷилӣ" },
    ],
    DiscountType: [
      { value: "none", label: "Бе тахфиф" },
      { value: "percent", label: "Фоизӣ" },
      { value: "fixed", label: "Маблағи собит" },
    ],
    CRMHistorySource: [
      { value: "manual", label: "Дастӣ" },
      { value: "api", label: "API" },
    ],
  },
};

export interface DictionaryData {
  dealStages?: DealStage[];
  lostReasons?: LostReason[];
  salesTeams?: SalesTeam[];
}

/**
 * `CrmHttp`-и сохта.
 *
 * Cast-ҳо танҳо ин ҷо ҳастанд ва ин қасдан аст: `CrmHttp` generic мебошад, ва
 * дубли шабака навъи `T`-ро дониста наметавонад — маҳз ҳамин сарҳади байни
 * маълумоти хоми шабака ва типҳо аст.
 */
export function makeCrmHttp(
  routes: CrmHttpRoutes = {},
  dictionaries: DictionaryData = {}
): {
  http: CrmHttp;
  crm: ReturnType<typeof createCrmApi>;
  calls: HttpRecorder;
} {
  const calls: HttpRecorder = { getList: [], get: [], post: [], patch: [] };

  const dictionaryRows: Record<string, unknown[]> = {
    "/crm/lead-sources/": [],
    "/crm/deal-stages/": dictionaries.dealStages ?? DEFAULT_STAGES,
    "/crm/lost-reasons/": dictionaries.lostReasons ?? [makeLostReason()],
    "/crm/activity-types/": [],
    "/crm/sales-teams/": dictionaries.salesTeams ?? [makeSalesTeam()],
  };

  const unknownPath = (method: string, path: string): Promise<never> =>
    Promise.reject(new Error(`Роҳи ғайричашмдошт дар тест: ${method} ${path}`));

  const http: CrmHttp = {
    getList: <T,>(path: string, params?: TestQueryParams): Promise<Paginated<T>> => {
      calls.getList.push({ path, params });
      const rows = dictionaryRows[path];
      if (rows !== undefined) return Promise.resolve(paginated<T>(rows as T[]));
      const answer = routes.getList?.(path, params);
      if (answer === undefined) return unknownPath("GET(list)", path);
      return answer as Promise<Paginated<T>>;
    },
    get: <T,>(path: string, params?: TestQueryParams): Promise<T> => {
      calls.get.push({ path, params });
      if (path === "/crm/meta/enums/") return Promise.resolve(META_ENUMS as unknown as T);
      if (path === "/crm/meta/statuses/") return Promise.resolve({ statuses: {} } as unknown as T);
      const answer = routes.get?.(path, params);
      if (answer === undefined) return unknownPath("GET", path);
      return answer as Promise<T>;
    },
    post: <T,>(path: string, body?: unknown): Promise<T> => {
      calls.post.push({ path, body });
      const answer = routes.post?.(path, body);
      if (answer === undefined) return unknownPath("POST", path);
      return answer as Promise<T>;
    },
    patch: <T,>(path: string, body: unknown): Promise<T> => {
      calls.patch.push({ path, body });
      const answer = routes.patch?.(path, body);
      if (answer === undefined) return unknownPath("PATCH", path);
      return answer as Promise<T>;
    },
    del: (path: string): Promise<void> => unknownPath("DELETE", path),
    upload: <T,>(path: string): Promise<T> => unknownPath("UPLOAD", path),
    withVersion: <T extends object>(body: T, expectedVersion: number) => ({
      ...body,
      expected_version: expectedVersion,
    }),
  };

  return { http, crm: createCrmApi(http), calls };
}

/** Метод-ҳои кӯҳнаи `ApiClient`, ки қабат метавонад даъват кунад. */
export function legacyStubs() {
  return {
    projects: vi.fn(() => Promise.resolve(paginated([]))),
    memberships: vi.fn(() => Promise.resolve(paginated([]))),
  };
}

// --- сохторҳои домен -----------------------------------------------------------
export function makeOpportunityListItem(
  overrides: Partial<OpportunityListItem> = {}
): OpportunityListItem {
  return {
    id: "op-1",
    lead: null,
    lead_title: "",
    contact: "c-1",
    contact_name: "Карим Раҳимов",
    title: "Хонаи 3-ҳуҷра",
    stage: "stage-new",
    stage_name: "Нав",
    stage_code: "new",
    status: "open",
    priority: "normal",
    assigned_to: "user-1",
    assigned_to_name: "Собир Ализода",
    sales_team: "team-1",
    sales_team_name: "Дастаи шимол",
    estimated_value: "250000.00",
    weighted_value: "75000.00",
    probability_percent: 30,
    currency: "TJS",
    expected_close_date: "2026-09-30",
    primary_project: "p-1",
    primary_project_name: "Tower A",
    primary_unit: "u-1",
    primary_unit_number: "101",
    stage_entered_at: "2026-07-01T08:00:00Z",
    created_at: "2026-06-01T08:00:00Z",
    row_version: 3,
    ...overrides,
  };
}

export function makeOpportunityDetail(
  overrides: Partial<OpportunityDetail> = {}
): OpportunityDetail {
  return {
    id: "op-1",
    lead: null,
    contact: "c-1",
    title: "Хонаи 3-ҳуҷра",
    stage: "stage-new",
    status: "open",
    priority: "normal",
    assigned_to: "user-1",
    sales_team: "team-1",
    estimated_value: "250000.00",
    expected_close_date: "2026-09-30",
    probability_percent: 30,
    weighted_value: "75000.00",
    currency: "TJS",
    primary_project: "p-1",
    primary_unit: "u-1",
    offered_price: "240000.00",
    discount_type: "none",
    discount_value: "0.00",
    final_offered_price: null,
    next_action: "Занг задан",
    next_action_at: "2026-08-01T09:00:00Z",
    won_at: null,
    lost_at: null,
    lost_reason: null,
    lost_comment: "",
    external_reference: "",
    stage_entered_at: "2026-07-01T08:00:00Z",
    archived_at: null,
    created_by: "user-1",
    updated_by: "user-1",
    created_at: "2026-06-01T08:00:00Z",
    updated_at: "2026-07-01T08:00:00Z",
    row_version: 3,
    ...overrides,
  };
}

export function makeAllowedStage(
  overrides: Partial<OpportunityAllowedStage> = {}
): OpportunityAllowedStage {
  return {
    stage_id: "stage-qualified",
    code: "qualified",
    name: "Тасдиқшуда",
    requirements: ["contact"],
    missing: [],
    available: true,
    ...overrides,
  };
}

export function makeAllowedActions(
  overrides: Partial<OpportunityAllowedActions> = {}
): OpportunityAllowedActions {
  return {
    opportunity_id: "op-1",
    stage: "new",
    status: "open",
    row_version: 3,
    weighted_value: "75000.00",
    actions: ["view", "update", "assign", "mark_won", "mark_lost"],
    allowed_stages: [makeAllowedStage()],
    ...overrides,
  };
}

export function makeStageHistory(
  overrides: Partial<OpportunityStageHistoryItem> = {}
): OpportunityStageHistoryItem {
  return {
    id: "h-1",
    opportunity: "op-1",
    from_stage: null,
    to_stage: "stage-new",
    from_status: "",
    to_status: "open",
    reason: "",
    source: "api",
    metadata: {},
    actor_role: "sales_manager",
    version_before: null,
    version_after: 1,
    changed_by: "user-1",
    created_at: "2026-06-01T08:00:00Z",
    ...overrides,
  };
}

// Ёварони муштараки тестҳои contacts ва leads.
//
// *** ФАЛСАФАИ ИН ФАЙЛ ***
// Ҳеҷ компонент ва ҳеҷ hook mock карда НАМЕШАВАД. Ягона чизе, ки иваз мешавад,
// САРҲАДИ ШАБАКА аст: ба ҷои `ApiClient`-и воқеӣ implementation-и `CrmHttp`
// гузошта мешавад. Ин маънои онро дорад, ки тест коди ВОҚЕИИ
// `packages/api-client/src/crm/*`-ро иҷро мекунад — роҳҳо, параметрҳо ва
// `expected_version` воқеан санҷида мешаванд, на «даъват шуд»-и холӣ.
//
// ЧАРО НЕ `globalThis.fetch`. Он низ роҳи иҷозатдодашуда аст, вале `ApiClient`
// ба `BASE`, токен, refresh ва cookie вобаста аст ва тест ба ҷои мантиқи домен
// ҳамон қабатро месанҷид. `CrmHttp` маҳз ҳамон дарзест, ки Foundation барои
// ҳамин мақсад сохтааст.

import type { ReactElement } from "react";
import { vi } from "vitest";
import type { RenderResult } from "@testing-library/react";
import { ApiClientError, createCrmApi, type CrmHttp, type QueryParams } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import type {
  ContactDetail,
  ContactListItem,
  LeadAllowedActions,
  LeadDetail,
  LeadListItem,
  Paginated,
} from "@buildhub/types";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import { clearCrmDictionariesCache } from "../../shared/hooks";

// --- Дархостҳои сабтшуда ------------------------------------------------------

export interface RecordedCall {
  method: "GET" | "POST" | "PATCH" | "DELETE" | "UPLOAD";
  path: string;
  params?: QueryParams | undefined;
  body?: unknown;
}

export interface RouteContext {
  path: string;
  params: QueryParams;
  body: unknown;
}

export interface CrmRoute {
  method: RecordedCall["method"];
  /** Роҳи ДАҚИҚ ё намунаи мутобиқат. */
  path: string | RegExp;
  respond: (context: RouteContext) => unknown;
}

/** Ҷавоби саҳифабандишуда. */
export function page<T>(results: T[], count = results.length, next: string | null = null): Paginated<T> {
  return { count, next, previous: null, results };
}

/** Хатои API бо ҳамон қарордоди `ApiClientError`. */
export function apiError(
  status: number,
  code: string,
  details: ApiClientError["details"] = null,
  message = "test error"
): ApiClientError {
  return new ApiClientError(status, { code, message, details, request_id: "req-test" });
}

/** Луғатҳои пешфарз — ҳар саҳифаи CRM онҳоро мепурсад. */
export function dictionaryRoutes(): CrmRoute[] {
  const empty = () => page([]);
  return [
    { method: "GET", path: "/crm/lead-sources/", respond: () => page([leadSource()]) },
    { method: "GET", path: "/crm/deal-stages/", respond: empty },
    { method: "GET", path: "/crm/lost-reasons/", respond: empty },
    { method: "GET", path: "/crm/activity-types/", respond: empty },
    { method: "GET", path: "/crm/sales-teams/", respond: () => page([salesTeam()]) },
    {
      method: "GET",
      path: "/crm/meta/enums/",
      respond: () => ({
        enums: {
          ContactType: [
            { value: "person", label: "Шахс" },
            { value: "company", label: "Ташкилот" },
          ],
          PreferredLanguage: [
            { value: "tg", label: "Тоҷикӣ" },
            { value: "ru", label: "Русӣ" },
          ],
          Gender: [
            { value: "male", label: "Мард" },
            { value: "female", label: "Зан" },
          ],
          LeadStatus: [
            { value: "new", label: "Нав" },
            { value: "assigned", label: "Таъиншуда" },
            { value: "qualified", label: "Тасдиқшуда" },
            { value: "lost", label: "Гумшуда" },
          ],
          LeadPriority: [
            { value: "normal", label: "Муқаррарӣ" },
            { value: "high", label: "Баланд" },
          ],
          LeadTemperature: [
            { value: "warm", label: "Гарм" },
            { value: "hot", label: "Тафсон" },
          ],
          PurchaseTimeline: [{ value: "within_3_months", label: "То 3 моҳ" }],
          FinancingType: [{ value: "cash", label: "Нақд" }],
          CRMHistorySource: [{ value: "api", label: "API" }],
        },
      }),
    },
    {
      method: "GET",
      path: "/crm/meta/statuses/",
      respond: () => ({ statuses: { lead: [{ value: "new", label: "Нав" }] } }),
    },
  ];
}

/**
 * `CrmHttp`-и санҷишӣ.
 *
 * Роҳи мутобиқи АВВАЛ ғолиб меояд, бинобар ин тест метавонад роҳи умумиро бо
 * роҳи мушаххас пеш аз он бекор кунад.
 */
export function createTestHttp(routes: readonly CrmRoute[]): {
  http: CrmHttp;
  calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];

  const resolve = (method: RecordedCall["method"], path: string, params: QueryParams, body: unknown) => {
    const route = routes.find(
      (candidate) =>
        candidate.method === method &&
        (typeof candidate.path === "string" ? candidate.path === path : candidate.path.test(path))
    );
    if (route === undefined) {
      return Promise.reject(new Error(`Роҳи санҷишӣ барои ${method} ${path} эълон нашудааст.`));
    }
    let value: unknown;
    try {
      value = route.respond({ path, params, body });
    } catch (raised: unknown) {
      return Promise.reject(raised);
    }
    return Promise.resolve(value);
  };

  const http: CrmHttp = {
    getList: <T,>(path: string, params?: QueryParams) => {
      calls.push({ method: "GET", path, params });
      return resolve("GET", path, params ?? {}, undefined) as Promise<Paginated<T>>;
    },
    get: <T,>(path: string, params?: QueryParams) => {
      calls.push({ method: "GET", path, params });
      return resolve("GET", path, params ?? {}, undefined) as Promise<T>;
    },
    post: <T,>(path: string, body?: unknown) => {
      calls.push({ method: "POST", path, body });
      return resolve("POST", path, {}, body) as Promise<T>;
    },
    patch: <T,>(path: string, body: unknown) => {
      calls.push({ method: "PATCH", path, body });
      return resolve("PATCH", path, {}, body) as Promise<T>;
    },
    del: (path: string) => {
      calls.push({ method: "DELETE", path });
      return resolve("DELETE", path, {}, undefined) as Promise<void>;
    },
    upload: <T,>(path: string, form: FormData) => {
      calls.push({ method: "UPLOAD", path, body: form });
      return resolve("POST", path, {}, form) as Promise<T>;
    },
    withVersion: (body, expectedVersion) => ({ ...body, expected_version: expectedVersion }),
  };

  return { http, calls };
}

export interface SetupOptions {
  routes?: readonly CrmRoute[];
  permissions?: readonly string[];
  /** Иловаҳои `ApiClient` берун аз CRM (`memberships`, `projects`, ...). */
  extra?: ClientStub;
}

export interface SetupResult {
  auth: AuthState;
  calls: RecordedCall[];
}

/**
 * `AuthState`-и тайёр бо CRM-и ВОҚЕӢ ва шабакаи санҷишӣ.
 *
 * `memberships`/`projects`/`unitTypes` пешфарз рад мешаванд: маҳз ҳамин ҳолати
 * «иҷозати `membership.view` нест» дар истеҳсол маъмул аст ва компонентҳо бояд
 * ба майдони матнӣ гузаранд, на биафтанд. Тесте, ки рӯйхатро мехоҳад, онҳоро
 * ошкоро медиҳад.
 */
export function setupCrm(options: SetupOptions = {}): SetupResult {
  const { routes = [], permissions = [], extra = {} } = options;
  const { http, calls } = createTestHttp([...routes, ...dictionaryRoutes()]);

  const denied = () => Promise.reject(apiError(403, "permission_denied"));
  const client: ClientStub = {
    crm: createCrmApi(http),
    memberships: vi.fn(denied),
    projects: vi.fn(denied),
    unitTypes: vi.fn(denied),
    ...extra,
  };

  const auth = makeAuthState({ client, permissions });
  return { auth, calls };
}

/** Кэши луғатҳо дар сатҳи модул аст — байни тестҳо тоза карда мешавад. */
export function resetCrmCaches(): void {
  clearCrmDictionariesCache();
}

export function renderCrm(ui: ReactElement): RenderResult {
  return renderWithLocale(ui);
}

// --- Сохторҳои домен ----------------------------------------------------------

export function contactListItem(overrides: Partial<ContactListItem> = {}): ContactListItem {
  return {
    id: "c-1",
    contact_type: "person",
    display_name: "Алиев Карим",
    first_name: "Карим",
    last_name: "Алиев",
    organization_name: "",
    primary_phone: "+992•••••6161",
    email: "k•••@example.com",
    preferred_language: "tg",
    country: "TJ",
    region: "Душанбе",
    city: "Душанбе",
    assigned_to: "u-1",
    assigned_to_name: "Собиров Ф.",
    is_vip: false,
    is_blacklisted: false,
    is_active: true,
    archived_at: null,
    created_at: "2026-05-01T10:00:00Z",
    updated_at: "2026-05-02T10:00:00Z",
    row_version: 3,
    ...overrides,
  };
}

export function contactDetail(overrides: Partial<ContactDetail> = {}): ContactDetail {
  return {
    id: "c-1",
    contact_type: "person",
    first_name: "Карим",
    last_name: "Алиев",
    middle_name: "",
    display_name: "Алиев Карим",
    organization_name: "",
    tax_id: "",
    registration_number: "",
    primary_phone: "992446006161",
    secondary_phone: "",
    email: "karim@example.com",
    preferred_language: "tg",
    country: "TJ",
    region: "Душанбе",
    city: "Душанбе",
    district: "",
    address: "",
    birth_date: null,
    gender: "",
    document_reference: "",
    notes: "",
    marketing_consent: false,
    personal_data_consent: true,
    consent_source: "",
    consent_at: null,
    is_vip: false,
    is_blacklisted: false,
    blacklist_reason: "",
    assigned_to: null,
    created_by: null,
    updated_by: null,
    is_active: true,
    archived_at: null,
    created_at: "2026-05-01T10:00:00Z",
    updated_at: "2026-05-02T10:00:00Z",
    row_version: 3,
    sensitive_masked: false,
    ...overrides,
  };
}

export function leadListItem(overrides: Partial<LeadListItem> = {}): LeadListItem {
  return {
    id: "l-1",
    contact: "c-1",
    contact_name: "Алиев Карим",
    title: "Хонаи семоҳа",
    source: "src-1",
    source_name: "Instagram",
    status: "new",
    priority: "normal",
    temperature: "warm",
    assigned_to: null,
    assigned_to_name: "",
    team: null,
    team_name: "",
    estimated_budget_min: "100000.00",
    estimated_budget_max: "250000.00",
    currency: "TJS",
    preferred_project: null,
    preferred_project_name: "",
    next_follow_up_at: "2026-06-01T09:00:00Z",
    score: 40,
    created_at: "2026-05-01T10:00:00Z",
    row_version: 2,
    ...overrides,
  };
}

export function leadDetail(overrides: Partial<LeadDetail> = {}): LeadDetail {
  return {
    id: "l-1",
    contact: "c-1",
    title: "Хонаи семоҳа",
    source: "src-1",
    source_detail: "",
    campaign_reference: "",
    status: "new",
    priority: "normal",
    temperature: "warm",
    assigned_to: null,
    team: null,
    estimated_budget_min: "100000.00",
    estimated_budget_max: "250000.00",
    currency: "TJS",
    preferred_project: null,
    preferred_unit_type: null,
    preferred_rooms_min: 2,
    preferred_rooms_max: 3,
    preferred_area_min: null,
    preferred_area_max: null,
    preferred_price_min: null,
    preferred_price_max: null,
    preferred_floor_min: null,
    preferred_floor_max: null,
    preferred_location: "",
    preferred_features: [],
    purchase_timeline: "",
    financing_type: "",
    first_contact_at: null,
    last_contact_at: null,
    next_follow_up_at: null,
    qualified_at: null,
    converted_at: null,
    lost_at: null,
    lost_reason: null,
    lost_comment: "",
    score: 40,
    archived_at: null,
    created_by: null,
    updated_by: null,
    created_at: "2026-05-01T10:00:00Z",
    updated_at: "2026-05-02T10:00:00Z",
    row_version: 2,
    ...overrides,
  };
}

export function leadAllowedActions(
  overrides: Partial<LeadAllowedActions> = {}
): LeadAllowedActions {
  return {
    lead_id: "l-1",
    status: "new",
    row_version: 2,
    actions: ["view"],
    allowed_status_transitions: [],
    ...overrides,
  };
}

function leadSource() {
  return {
    id: "src-1",
    company: "company-1",
    is_global: false,
    code: "instagram",
    name: "Instagram",
    description: "",
    is_active: true,
    sort_order: 1,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    source_type: "social_media",
  };
}

function salesTeam() {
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
  };
}

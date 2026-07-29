// Ёварони тестии домен-ҳои «замима / воридот / содирот / танзимот».
//
// *** ЧАРО `createCrmApi` БО HTTP-и СОХТА, НА ОБЪЕКТИ ДАСТӢ ***
// Агар тест `client.crm.imports`-ро ҳамчун объекти оддии mock медод, вай
// қисми муҳимтарини қарордодро НАМЕСАНҶИД: роҳи воқеӣ
// (`/crm/imports/{id}/confirm/`), шакли бадан ва мавҷудияти
// `expected_version`. Ин ҷо API-и ҲАҚИҚӢ сохта мешавад ва танҳо сарҳади шабака
// (`CrmHttp`) иваз мегардад — маҳз ҳамон ҷое, ки иваз кардан ҷоиз аст.
//
// Ҳар даъват сабт мешавад, бинобар ин тест метавонад бигӯяд: «маҳз ЯК POST
// рафт ва бадани он маҳз ҳамин буд».
//
// Файл ба ҳамаи чор домени ҳамин agent хизмат мекунад (замима, воридот,
// содирот, танзимот): онҳо як маҷмӯи луғат ва як шакли дублро истифода
// мебаранд, ва ду нусхаи ҳамин код зуд аз ҳам фарқ мекард.

import { vi } from "vitest";
import { createCrmApi, type CrmHttp } from "@buildhub/api-client";
import type {
  ActivityType,
  CrmAttachment,
  CrmExportJob,
  CrmImportJob,
  CrmImportJobListItem,
  DealStage,
  LeadSource,
  LostReason,
  Paginated,
  SalesTeam,
} from "@buildhub/types";

export type TestQueryParams = Record<string, string | number | boolean | undefined | null>;

export interface RecordedCall {
  path: string;
  params?: TestQueryParams | undefined;
  body?: unknown;
  form?: FormData;
}

export interface HttpRecorder {
  getList: RecordedCall[];
  get: RecordedCall[];
  post: RecordedCall[];
  patch: RecordedCall[];
  upload: RecordedCall[];
}

export interface CrmHttpRoutes {
  getList?: (path: string, params?: TestQueryParams) => Promise<unknown> | undefined;
  get?: (path: string, params?: TestQueryParams) => Promise<unknown> | undefined;
  post?: (path: string, body: unknown) => Promise<unknown> | undefined;
  patch?: (path: string, body: unknown) => Promise<unknown> | undefined;
  upload?: (path: string, form: FormData) => Promise<unknown> | undefined;
}

/** Луғатҳое, ки `useCrmDictionaries` мехонад. */
export interface DictionaryData {
  leadSources?: LeadSource[];
  dealStages?: DealStage[];
  lostReasons?: LostReason[];
  activityTypes?: ActivityType[];
  salesTeams?: SalesTeam[];
}

export function paginated<T>(
  results: T[],
  count = results.length,
  next: string | null = null
): Paginated<T> {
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

/** Enum-ҳои `/crm/meta/enums/`, ки саҳифаҳои ин agent мехоҳанд. */
const META_ENUMS = {
  enums: {
    LeadSourceType: [
      { value: "social_media", label: "Шабакаи иҷтимоӣ" },
      { value: "referral", label: "Тавсия" },
      { value: "other", label: "Дигар" },
    ],
  },
};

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
  const calls: HttpRecorder = { getList: [], get: [], post: [], patch: [], upload: [] };

  const dictionaryRows: Record<string, unknown[]> = {
    "/crm/lead-sources/": dictionaries.leadSources ?? [],
    "/crm/deal-stages/": dictionaries.dealStages ?? [],
    "/crm/lost-reasons/": dictionaries.lostReasons ?? [],
    "/crm/activity-types/": dictionaries.activityTypes ?? [],
    "/crm/sales-teams/": dictionaries.salesTeams ?? [],
  };

  const unknownPath = (method: string, path: string): Promise<never> =>
    Promise.reject(new Error(`Роҳи ғайричашмдошт дар тест: ${method} ${path}`));

  const http: CrmHttp = {
    getList: <T,>(path: string, params?: TestQueryParams): Promise<Paginated<T>> => {
      calls.getList.push({ path, params });
      // Маршрути ошкорои тест бартарӣ дорад — саҳифаи танзимот ҳамон
      // роҳҳоеро мехонад, ки луғатҳои муштарак.
      const answer = routes.getList?.(path, params);
      if (answer !== undefined) return answer as Promise<Paginated<T>>;
      const rows = dictionaryRows[path];
      if (rows !== undefined) return Promise.resolve(paginated<T>(rows as T[]));
      return unknownPath("GET(list)", path);
    },
    get: <T,>(path: string, params?: TestQueryParams): Promise<T> => {
      calls.get.push({ path, params });
      if (path === "/crm/meta/enums/") return Promise.resolve(META_ENUMS as unknown as T);
      if (path === "/crm/meta/statuses/") {
        return Promise.resolve({ statuses: {} } as unknown as T);
      }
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
    upload: <T,>(path: string, form: FormData): Promise<T> => {
      calls.upload.push({ path, form });
      const answer = routes.upload?.(path, form);
      if (answer === undefined) return unknownPath("UPLOAD", path);
      return answer as Promise<T>;
    },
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

// --- сохторҳои домен ----------------------------------------------------------

export function makeAttachment(overrides: Partial<CrmAttachment> = {}): CrmAttachment {
  return {
    id: "att-1",
    attachment_type: "customer_document",
    is_confidential: false,
    title: "",
    note: "",
    contact: "c-1",
    lead: null,
    opportunity: null,
    activity: null,
    showing: null,
    reservation_id: null,
    file: "file-1",
    original_filename: "passport.pdf",
    content_type: "application/pdf",
    size: 20480,
    file_status: "ready",
    archived_at: null,
    created_by: "user-1",
    created_at: "2026-07-01T08:00:00Z",
    updated_at: "2026-07-01T08:00:00Z",
    row_version: 3,
    ...overrides,
  };
}

export function makeImportJob(overrides: Partial<CrmImportJob> = {}): CrmImportJob {
  return {
    id: "imp-1",
    target: "contacts",
    status: "ready",
    original_filename: "contacts.csv",
    column_mapping: {},
    duplicate_strategy: "skip",
    total_rows: 3,
    processed_rows: 0,
    created: 0,
    updated: 0,
    skipped: 0,
    failed: 0,
    progress: 0,
    errors_file: null,
    error_note: "",
    created_by: "user-1",
    started_at: null,
    finished_at: null,
    created_at: "2026-07-01T08:00:00Z",
    row_version: 2,
    preview: {
      headers: ["ном", "телефон"],
      rows: [
        { "ном": "Карим", "телефон": "+992900000001" },
        { "ном": "Салим", "телефон": "+992900000002" },
      ],
      total_rows: 3,
      suggested_mapping: { columns: { "телефон": "primary_phone" } },
      duplicates: { analyzed: true, existing_matches: 1, in_file_duplicates: 0, samples: [] },
    },
    ...overrides,
  };
}

export function makeImportListItem(
  overrides: Partial<CrmImportJobListItem> = {}
): CrmImportJobListItem {
  const { preview: _preview, ...rest } = makeImportJob();
  return { ...rest, ...overrides };
}

export function makeExportJob(overrides: Partial<CrmExportJob> = {}): CrmExportJob {
  return {
    id: "exp-1",
    target: "leads",
    format: "csv",
    filters: {},
    status: "completed",
    row_count: 42,
    expires_at: "2099-01-01T00:00:00Z",
    error_note: "",
    result_filename: "leads.csv",
    result_size: 4096,
    result_content_type: "text/csv",
    created_by: "user-1",
    created_at: "2026-07-01T08:00:00Z",
    updated_at: "2026-07-01T09:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

export function makeLeadSource(overrides: Partial<LeadSource> = {}): LeadSource {
  return {
    id: "src-1",
    company: "company-1",
    is_global: false,
    code: "instagram",
    name: "Instagram",
    description: "Реклама дар Instagram",
    is_active: true,
    sort_order: 10,
    source_type: "social_media",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    ...overrides,
  };
}

export function makeDealStage(overrides: Partial<DealStage> = {}): DealStage {
  return {
    id: "stage-1",
    company: "company-1",
    is_global: false,
    code: "negotiation",
    name: "Гуфтушунид",
    description: "",
    is_active: true,
    sort_order: 20,
    is_closed: false,
    is_system: false,
    color: "#2563eb",
    icon: "",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    ...overrides,
  };
}

export function makeSalesTeam(overrides: Partial<SalesTeam> = {}): SalesTeam {
  return {
    id: "team-1",
    company: "company-1",
    code: "north",
    name: "Дастаи шимол",
    manager: "11111111-1111-4111-8111-111111111111",
    members: ["22222222-2222-4222-8222-222222222222"],
    projects: [],
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    ...overrides,
  };
}

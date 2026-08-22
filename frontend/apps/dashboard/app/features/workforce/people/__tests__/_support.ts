// Ёварони тестҳои workspace-и ОДАМОН (Phase 8.1–8.3, 8.8).
//
// Ҳамон қарордоди Phase 5–7: дарзи иваз танҳо ШАБАКА (`WorkforceHttp`) аст —
// худи `createWorkforceApi` коди МАҲСУЛОТ аст, бинобар ин ҳар даъвати саҳифа
// роҳ ва номи параметрҳои воқеиро сабт мекунад. Роҳи бе коркард хатои ОШКОРО
// мепартояд — камбудии «тест сабз, саҳифа ба роҳи дигар меравад» баста
// мешавад.

import { createWorkforceApi } from "../../../../../../../packages/api-client/src/workforce";
import type { WorkforceHttp } from "../../../../../../../packages/api-client/src/workforce";
import { ApiClientError } from "@buildhub/api-client";
import type { QueryParams } from "../../../../../../../packages/api-client/src/index";
import type {
  ApiError,
  CertificationType,
  PPERequirement,
  Paginated,
  SafetyInduction,
  SiteAccessRule,
  Trade,
  WorkTeam,
  WorkTeamMember,
  Worker,
  WorkerCertification,
  WorkerDocument,
  WorkerDocumentType,
  WorkforceContractor,
} from "@buildhub/types";

export interface RecordedRequest {
  method: "getList" | "get" | "post" | "patch" | "del";
  path: string;
  params?: Record<string, unknown> | undefined;
  body?: unknown;
}

export interface TestWorkforceHttp {
  http: WorkforceHttp;
  requests: RecordedRequest[];
  last: (path: string) => RecordedRequest | undefined;
}

export type RouteHandler = (request: RecordedRequest) => unknown;

export function createTestWorkforceHttp(handlers: Record<string, RouteHandler>): TestWorkforceHttp {
  const requests: RecordedRequest[] = [];

  const dispatch = (request: RecordedRequest): unknown => {
    requests.push(request);
    const handler = handlers[request.path];
    if (handler === undefined) {
      throw new Error(`Роҳи бе коркард дар тест: ${request.method} ${request.path}`);
    }
    return handler(request);
  };

  const http: WorkforceHttp = {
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

/**
 * Роҳҳое, ки саҳифаҳои workspace-и ОДАМОН мезананд.
 *
 * Роҳи `/projects/` ба домени workforce тааллуқ надорад — он луғати Phase 1
 * аст ва танҳо барои интихобкунандаи «лоиҳа» дар диалогҳо лозим меояд.
 */
export const PATHS = {
  workers: "/workforce/workers/",
  documents: "/workforce/worker-documents/",
  documentTypes: "/workforce/worker-document-types/",
  certifications: "/workforce/worker-certifications/",
  certificationTypes: "/workforce/certification-types/",
  inductions: "/workforce/safety-inductions/",
  ppeRequirements: "/workforce/ppe-requirements/",
  accessRules: "/workforce/site-access-rules/",
  shiftTemplates: "/workforce/shift-templates/",
  projects: "/projects/",
} as const;

/** Роҳи як action-и ҳуҷҷат (`verify`/`reject`/`revoke`). */
export const documentAction = (id: string, action: string): string =>
  `${PATHS.documents}${id}/${action}/`;

/** Роҳи як сабти ҳуҷҷат (PATCH/DELETE). */
export const documentDetail = (id: string): string => `${PATHS.documents}${id}/`;

/**
 * `client`-и санҷишӣ бо домени workforce.
 *
 * `projects` методи РЕШАГИИ `ApiClient` аст (на домени workforce), бинобар ин
 * ин ҷо дастӣ ба ҳамон дарзи HTTP баста мешавад — ҳамин тавр роҳи воқеӣ ва
 * параметрҳо низ сабт мешаванд.
 */
export function makeWorkforceClient(handlers: Record<string, RouteHandler>): {
  client: {
    workforce: ReturnType<typeof createWorkforceApi>;
    projects: (params?: QueryParams) => Promise<Paginated<unknown>>;
  };
  http: TestWorkforceHttp;
} {
  const http = createTestWorkforceHttp(handlers);
  return {
    client: {
      workforce: createWorkforceApi(http.http),
      projects: (params?: QueryParams) => http.http.getList<unknown>(PATHS.projects, params),
    },
    http,
  };
}

export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

/**
 * Хатои сервер бо ҳамон шаклест, ки `ApiClient` месозад — коркарди хатои
 * модул (409 `stale_version`, 403, 422) ба `status`/`code` такя мекунад.
 */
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
// Фабрикаҳо — майдонҳо АЙНАН аз serializer-ҳо (типҳои `@buildhub/types`)
// =============================================================================

const AUDIT = {
  archived_at: null,
  created_at: "2026-08-01T10:00:00Z",
  updated_at: "2026-08-02T10:00:00Z",
  row_version: 3,
} as const;

const ACTORS = {
  created_by: null,
  updated_by: null,
} as const;

/** Корманд — БЕ `view_sensitive`: PII маскшуда, суроғаҳо холӣ. */
export function makeWorker(overrides: Partial<Worker> = {}): Worker {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "wrk-1",
    worker_number: "WRK-000001",
    user: null,
    first_name: "Салим",
    last_name: "Раҳимов",
    middle_name: "",
    display_name: "Салим Раҳимов",
    photo: null,
    work_phone: "+992900000001",
    // Маҳз ҳамон шакле, ки `services_worker.mask_contact` месозад.
    personal_phone: "****7890",
    work_email: "salim@buildhub.tj",
    personal_email: "****l.tj",
    date_of_birth: null,
    gender: "male",
    employment_type: "employee",
    status: "active",
    hire_date: "2026-02-01",
    end_date: null,
    primary_branch: null,
    primary_trade: null,
    notes: "",
    addresses: [],
    emergency_contacts: [],
    ...overrides,
  };
}

/** Ҳамон корманд бо PII-и КУШОДА (бо `view_sensitive`). */
export function makeWorkerSensitive(overrides: Partial<Worker> = {}): Worker {
  return makeWorker({
    personal_phone: "+992901234567",
    personal_email: "salim@mail.tj",
    date_of_birth: "1990-05-10",
    ...overrides,
  });
}

export function makeContractor(
  overrides: Partial<WorkforceContractor> = {}
): WorkforceContractor {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "ctr-1",
    supplier: null,
    name: "ҶДММ Бинокор",
    code: "CTR-01",
    status: "active",
    specialization: "Кори бетонӣ",
    contact_name: "Фаррух",
    contact_phone: "****4321",
    insurance_expiry: "2026-12-31",
    notes: "",
    ...overrides,
  };
}

export function makeTeamMember(overrides: Partial<WorkTeamMember> = {}): WorkTeamMember {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "tm-1",
    team: "team-1",
    worker: "wrk-1",
    worker_display: "Салим Раҳимов",
    role: "member",
    joined_at: "2026-03-01",
    left_at: null,
    is_primary: true,
    ...overrides,
  };
}

export function makeTeam(overrides: Partial<WorkTeam> = {}): WorkTeam {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "team-1",
    project: null,
    name: "Бригадаи 1",
    code: "BRG-01",
    team_type: "brigade",
    leader: null,
    status: "active",
    members: [makeTeamMember()],
    ...overrides,
  };
}

export function makeTrade(overrides: Partial<Trade> = {}): Trade {
  return {
    ...AUDIT,
    id: "trd-1",
    code: "MASON",
    name: "Гилкор",
    description: "",
    ...overrides,
  };
}

export function makeCertification(
  overrides: Partial<WorkerCertification> = {}
): WorkerCertification {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "cert-1",
    worker: "wrk-1",
    worker_display: "Салим Раҳимов",
    certification_type: "ct-1",
    certificate_number: "****9876",
    issued_by: "Хадамоти давлатӣ",
    issued_date: "2025-09-01",
    expiry_date: "2026-09-01",
    revoked: false,
    revoked_reason: "",
    document: null,
    verified_by: null,
    verified_at: null,
    status: "expiring_soon",
    ...overrides,
  };
}

export function makeDocument(overrides: Partial<WorkerDocument> = {}): WorkerDocument {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "doc-1",
    worker: "wrk-1",
    worker_display: "Салим Раҳимов",
    document_type: "dt-1",
    document_type_name: "Шиноснома",
    document_number: "****1122",
    issued_date: "2025-01-01",
    expiry_date: "2026-08-20",
    file: null,
    status: "valid",
    derived_status: "expiring_soon",
    status_reason: "",
    verified_by: null,
    verified_at: null,
    ...overrides,
  };
}

export function makeDocumentType(overrides: Partial<WorkerDocumentType> = {}): WorkerDocumentType {
  return {
    ...AUDIT,
    id: "dt-1",
    code: "PASSPORT",
    name: "Шиноснома",
    requires_expiry: true,
    required_for_site_access: true,
    ...overrides,
  };
}

export function makeCertificationType(
  overrides: Partial<CertificationType> = {}
): CertificationType {
  return {
    ...AUDIT,
    id: "ct-1",
    code: "SAFETY-BASE",
    name: "Бехатарии асосӣ",
    requires_expiry: true,
    validity_months: 12,
    ...overrides,
  };
}

/** Инструктаж — бо номҳои намоишӣ (serializer `worker_display`/`project_name`). */
export function makeInduction(overrides: Partial<SafetyInduction> = {}): SafetyInduction {
  return {
    ...AUDIT,
    id: "ind-1",
    worker: "wrk-1",
    worker_display: "Салим Раҳимов",
    worker_number: "WRK-000001",
    project: "prj-1",
    project_name: "Бинои маъмурӣ",
    induction_type: "site_induction",
    completed_at: "2026-08-01T08:00:00Z",
    expires_at: "2027-08-01T08:00:00Z",
    trainer: "Ҷӯраев Н.",
    evidence: null,
    status: "valid",
    ...overrides,
  };
}

export function makePpeRequirement(overrides: Partial<PPERequirement> = {}): PPERequirement {
  return {
    ...AUDIT,
    id: "ppe-1",
    project: "prj-1",
    project_name: "Бинои маъмурӣ",
    item: "helmet",
    is_mandatory: true,
    ...overrides,
  };
}

export function makeAccessRule(overrides: Partial<SiteAccessRule> = {}): SiteAccessRule {
  return {
    ...AUDIT,
    id: "rule-1",
    project: "prj-1",
    project_name: "Бинои маъмурӣ",
    require_active_assignment: true,
    require_safety_induction: true,
    required_certification_types: ["ct-1"],
    required_document_types: ["dt-1"],
    ...overrides,
  };
}

/** Лоиҳаи Phase 1 — танҳо майдонҳое, ки интихобкунанда мехонад. */
export function makeProject(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { id: "prj-1", name: "Бинои маъмурӣ", code: "PRJ-01", ...overrides };
}

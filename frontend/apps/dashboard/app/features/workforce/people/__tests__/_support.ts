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
import type {
  ApiError,
  Paginated,
  Trade,
  WorkTeam,
  WorkTeamMember,
  Worker,
  WorkerCertification,
  WorkerDocument,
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

/** `client`-и санҷишӣ бо домени workforce. */
export function makeWorkforceClient(handlers: Record<string, RouteHandler>): {
  client: { workforce: ReturnType<typeof createWorkforceApi> };
  http: TestWorkforceHttp;
} {
  const http = createTestWorkforceHttp(handlers);
  return { client: { workforce: createWorkforceApi(http.http) }, http };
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

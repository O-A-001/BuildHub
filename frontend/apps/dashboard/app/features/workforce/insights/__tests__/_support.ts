// Ёварони тестҳои workspace-и INSIGHTS-и қувваи корӣ (Phase 8).
//
// Ҳамон қарордоди Phase 5/6/7: дарзи иваз танҳо ШАБАКА (`WorkforceHttp`) аст —
// худи `createWorkforceApi` коди МАҲСУЛОТ аст, бинобар ин ҳар даъвати саҳифа
// роҳ ва номи параметрҳои ВОҚЕИРО сабт мекунад. Роҳи бе коркард хатои ОШКОРО
// мепартояд, вагарна тест «сабз» мешуд, ҳол он ки саҳифа ба роҳи нодуруст
// меравад.

import { ApiClientError } from "@buildhub/api-client";
import { createWorkforceApi } from "../../../../../../../packages/api-client/src/workforce";
import type { WorkforceHttp } from "../../../../../../../packages/api-client/src/workforce";
import type {
  CertificationType,
  PPERequirement,
  Paginated,
  SafetyInduction,
  ShiftTemplate,
  SiteAccessEvaluation,
  SiteAccessRule,
  WorkerDocumentType,
  WorkforceAttendanceAnalytics,
  WorkforceComplianceAnalytics,
  WorkforceContractorsAnalytics,
  WorkforceHoursAnalytics,
  WorkforceLeaveAnalytics,
  WorkforceProductivityAnalytics,
  WorkforceProjectsAnalytics,
  WorkforceReportCatalog,
  WorkforceSummaryAnalytics,
  WorkforceTradesAnalytics,
} from "@buildhub/types";

// =============================================================================
// 1. Дарзи HTTP
// =============================================================================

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
  countOf: (path: string) => number;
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
    countOf: (path) => requests.filter((request) => request.path === path).length,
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

/** Хатои API-и воқеӣ — тестҳои 403/404/409 ҳамонро мебинанд, ки саҳифа. */
export function apiError(status: number, code: string, details: unknown = null): ApiClientError {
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
  summary: "/workforce/analytics/summary/",
  attendance: "/workforce/analytics/attendance/",
  hours: "/workforce/analytics/hours/",
  projects: "/workforce/analytics/projects/",
  trades: "/workforce/analytics/trades/",
  contractors: "/workforce/analytics/contractors/",
  compliance: "/workforce/analytics/compliance/",
  productivity: "/workforce/analytics/productivity/",
  leave: "/workforce/analytics/leave/",
  reports: "/workforce/reports/",
  accessEvaluate: "/workforce/access/evaluate/",
  inductions: "/workforce/safety-inductions/",
  ppeRequirements: "/workforce/ppe-requirements/",
  shiftTemplates: "/workforce/shift-templates/",
  documentTypes: "/workforce/worker-document-types/",
  certificationTypes: "/workforce/certification-types/",
  accessRules: "/workforce/site-access-rules/",
} as const;

/** Ҳар 9 роҳи analytics — барои тести «ҳамаашон даъват шуданд». */
export const ANALYTICS_PATHS = [
  PATHS.summary,
  PATHS.attendance,
  PATHS.hours,
  PATHS.projects,
  PATHS.trades,
  PATHS.contractors,
  PATHS.compliance,
  PATHS.productivity,
  PATHS.leave,
] as const;

// =============================================================================
// 3. Фабрикаҳо — майдонҳо АЙНАН аз serializer-ҳо (типҳои `@buildhub/types`)
// =============================================================================

const ENVELOPE = {
  date_from: null,
  date_to: null,
  generated_at: "2026-08-10T09:00:00Z",
  filters: { project: null },
} as const;

const AUDIT = {
  archived_at: null,
  created_at: "2026-08-01T10:00:00Z",
  updated_at: "2026-08-02T10:00:00Z",
  row_version: 3,
} as const;

const WINDOW = { date_from: "2026-07-11", date_to: "2026-08-10" } as const;

export function makeSummary(
  overrides: Partial<WorkforceSummaryAnalytics> = {}
): WorkforceSummaryAnalytics {
  return {
    ...ENVELOPE,
    cached: false,
    active_workers: 42,
    workers_by_status: { active: 42, on_leave: 3 },
    workers_by_employment_type: [
      { employment_type: "employee", count: 30 },
      { employment_type: "subcontractor_worker", count: 12 },
    ],
    active_teams: 5,
    active_contractors: 4,
    on_site_now: 17,
    ...overrides,
  };
}

export function makeAttendanceAnalytics(
  overrides: Partial<WorkforceAttendanceAnalytics> = {}
): WorkforceAttendanceAnalytics {
  return {
    ...ENVELOPE,
    date: "2026-08-10",
    scheduled: 40,
    present: 31,
    late: 4,
    absent: 2,
    on_leave: 3,
    excused: 1,
    missing_checkout: 6,
    by_status: { present: 27, late: 4, absent: 2, missing_checkout: 6 },
    ...overrides,
  };
}

export function makeHours(overrides: Partial<WorkforceHoursAnalytics> = {}): WorkforceHoursAnalytics {
  return {
    ...ENVELOPE,
    window: WINDOW,
    attendance: {
      worked_minutes: 54000,
      overtime_minutes: 1200,
      by_project: [
        {
          project_id: "prj-1",
          project_code: "SOM-01",
          project_name: "Бинои Сомон",
          worked_minutes: 54000,
          overtime_minutes: 1200,
        },
      ],
      by_trade: [
        { trade_id: "trd-1", trade_code: "ELEC", worked_minutes: 30000, overtime_minutes: 600 },
        { trade_id: null, trade_code: "", worked_minutes: 24000, overtime_minutes: 600 },
      ],
    },
    timesheets: {
      regular_minutes: 48000,
      overtime_minutes: 900,
      by_project: [
        {
          project_id: "prj-1",
          project_code: "SOM-01",
          project_name: "Бинои Сомон",
          regular_minutes: 48000,
          overtime_minutes: 900,
        },
      ],
    },
    ...overrides,
  };
}

export function makeProjectsAnalytics(
  overrides: Partial<WorkforceProjectsAnalytics> = {}
): WorkforceProjectsAnalytics {
  return {
    ...ENVELOPE,
    window: WINDOW,
    projects: [
      {
        project_id: "prj-1",
        project_code: "SOM-01",
        project_name: "Бинои Сомон",
        roster: 25,
        present_today: 17,
        worked_minutes: 54000,
        overtime_minutes: 1200,
      },
    ],
    ...overrides,
  };
}

export function makeTrades(
  overrides: Partial<WorkforceTradesAnalytics> = {}
): WorkforceTradesAnalytics {
  return {
    ...ENVELOPE,
    trades: [
      { trade_id: "trd-1", code: "ELEC", name: "Барқчӣ", active_workers: 12, active_assignments: 10 },
      { trade_id: null, code: "", name: "", active_workers: 5, active_assignments: 0 },
    ],
    ...overrides,
  };
}

export function makeContractorsAnalytics(
  overrides: Partial<WorkforceContractorsAnalytics> = {}
): WorkforceContractorsAnalytics {
  return {
    ...ENVELOPE,
    contractors: [
      {
        contractor_id: "ctr-1",
        code: "SUB-01",
        name: "Пудратчии Ватан",
        status: "active",
        workers: 12,
        present_today: 8,
      },
    ],
    ...overrides,
  };
}

export function makeCompliance(
  overrides: Partial<WorkforceComplianceAnalytics> = {}
): WorkforceComplianceAnalytics {
  return {
    ...ENVELOPE,
    certifications: {
      total: 60,
      by_status: { valid: 50, expiring_soon: 7, expired: 3 },
    },
    documents_available: true,
    documents: { total: 90, expired: 5, expiring: 9, valid: 76 },
    ...overrides,
  };
}

export function makeProductivity(
  overrides: Partial<WorkforceProductivityAnalytics> = {}
): WorkforceProductivityAnalytics {
  return {
    ...ENVELOPE,
    window: WINDOW,
    projects: [
      {
        project_id: "prj-1",
        project_code: "SOM-01",
        project_name: "Бинои Сомон",
        worked_minutes: 54000,
        overtime_minutes: 1200,
        unit: "m2",
        completed_quantity: "120.500",
        labor_minutes_per_unit: "448.13",
      },
      {
        project_id: "prj-2",
        project_code: "NAV-02",
        project_name: "Бинои Наврӯз",
        worked_minutes: 9000,
        overtime_minutes: 0,
        unit: null,
        completed_quantity: null,
        labor_minutes_per_unit: null,
        labor_minutes_per_unit_reason: "mixed_units",
      },
    ],
    ...overrides,
  };
}

export function makeLeave(overrides: Partial<WorkforceLeaveAnalytics> = {}): WorkforceLeaveAnalytics {
  return {
    ...ENVELOPE,
    active: 3,
    upcoming: 5,
    pending: 2,
    by_kind: [
      { kind: "annual", count: 4 },
      { kind: "sick", count: 2 },
    ],
    ...overrides,
  };
}

export function makeReportCatalog(
  overrides: Partial<WorkforceReportCatalog> = {}
): WorkforceReportCatalog {
  return {
    reports: [
      { slug: "workers", title: "Workers", columns: ["worker_number", "full_name", "status"] },
      { slug: "attendance", title: "Attendance", columns: ["date", "worker", "status"] },
      {
        slug: "certification_expiry",
        title: "Certification expiry",
        columns: ["worker", "certification", "expiry_date"],
      },
    ],
    formats: ["csv", "xlsx"],
    ...overrides,
  };
}

export function makeEvaluation(
  overrides: Partial<SiteAccessEvaluation> = {}
): SiteAccessEvaluation {
  return {
    worker_id: "wrk-1",
    project_id: "prj-1",
    allowed: false,
    blocked: [
      { code: "induction_missing", kind: "safety_induction" },
      {
        code: "certification_missing_or_inactive",
        kind: "certification",
        certification_type: "crt-1",
      },
    ],
    warnings: [{ code: "document_expiring_soon", kind: "document", document_type: "doc-1" }],
    ...overrides,
  };
}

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
    trainer: "Раҳимов С.",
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

export function makeShiftTemplate(overrides: Partial<ShiftTemplate> = {}): ShiftTemplate {
  return {
    ...AUDIT,
    id: "tpl-1",
    name: "Басти рӯзона",
    start_time: "08:00:00",
    end_time: "17:00:00",
    break_minutes: 60,
    crosses_midnight: false,
    grace_minutes: 15,
    created_by: null,
    updated_by: null,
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
    name: "Сертификати бехатарӣ",
    requires_expiry: true,
    validity_months: 12,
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

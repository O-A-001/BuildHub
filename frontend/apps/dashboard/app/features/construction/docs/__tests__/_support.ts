// Ёварони тестҳои бахши «Ҳуҷҷатҳо ва таҳлил».
//
// *** ЧАРО `createConstructionApi`-и ВОҚЕӢ, НА STUB-и ДАСТӢ ***
// Маҳз ин ҷо камбудии Phase 4.5 пинҳон мешуд: тест stub-и ШАКЛИ ХУДРО
// месохт (`{ documents: { list: vi.fn() } }`), сабз мешуд ва ҳеҷ гоҳ
// намедид, ки роҳи ҳақиқӣ `/construction/documents/` не, балки чизи дигар
// аст. Ин ҷо ягона чизи ивазшуда ШАБАКА аст: `ConstructionHttp`. Худи
// `createConstructionApi` коди МАҲСУЛОТ аст, бинобар ин ҳар даъвати саҳифа
// роҳ ва номи параметрҳои ВОҚЕИРО сабт мекунад.
//
// Роҳи нисбӣ ба `packages/api-client/src/construction` қасдан аст: барел
// `packages/api-client/src/index.ts` ҳанӯз домени сохтмонро содир намекунад
// (он файли ОРКЕСТРАТОР аст). Ҳамин ки сатри содирот пайдо шавад, воридот ба
// `@buildhub/api-client` кӯтоҳ мешавад.

import { existsSync } from "node:fs";
import path from "node:path";
import { createConstructionApi } from "../../../../../../../packages/api-client/src/construction";
import type { ConstructionHttp } from "../../../../../../../packages/api-client/src/construction";
import type {
  ConstructionAnalyticsEnvelope,
  ConstructionDailyReportAnalytics,
  ConstructionDefectAnalytics,
  ConstructionDocument,
  ConstructionDocumentAnalytics,
  ConstructionDocumentListItem,
  ConstructionDocumentRevision,
  ConstructionInspectionAnalytics,
  ConstructionProgressAnalytics,
  ConstructionScheduleAnalytics,
  ConstructionSummary,
  ConstructionTaskAnalytics,
  Paginated,
  Project,
} from "@buildhub/types";

export interface RecordedRequest {
  method: "getList" | "get" | "post" | "patch" | "del";
  path: string;
  params?: Record<string, unknown> | undefined;
  body?: unknown;
}

export interface TestConstructionHttp {
  http: ConstructionHttp;
  requests: RecordedRequest[];
  /** Охирин дархост ба роҳи додашуда (ё `undefined`). */
  last: (path: string) => RecordedRequest | undefined;
}

export type RouteHandler = (request: RecordedRequest) => unknown;

/**
 * `ConstructionHttp`-и санҷишӣ.
 *
 * `handlers` калиди худро аз роҳи ПУРРА мегирад (`/construction/documents/`).
 * Роҳи бе коркард хатои ОШКОРО мепартояд: тест набояд ба ҷавоби «холии
 * тасодуфӣ» такя кунад — маҳз он камбудиро пинҳон мекард.
 */
export function createTestConstructionHttp(
  handlers: Record<string, RouteHandler>
): TestConstructionHttp {
  const requests: RecordedRequest[] = [];

  const dispatch = (request: RecordedRequest): unknown => {
    requests.push(request);
    const handler = handlers[request.path];
    if (handler === undefined) {
      throw new Error(`Роҳи бе коркард дар тест: ${request.method} ${request.path}`);
    }
    return handler(request);
  };

  const http: ConstructionHttp = {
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

/** `client`-и санҷишӣ бо домени сохтмон ва рӯйхати лоиҳаҳо. */
export function makeConstructionClient(
  handlers: Record<string, RouteHandler>,
  projects: Project[] = []
): { client: { construction: ReturnType<typeof createConstructionApi>; projects: () => Promise<Paginated<Project>> }; http: TestConstructionHttp } {
  const http = createTestConstructionHttp(handlers);
  return {
    client: {
      construction: createConstructionApi(http.http),
      projects: async () => paginated(projects),
    },
    http,
  };
}

export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

// =============================================================================
// Фабрикаҳо — майдонҳо АЙНАН аз serializer-ҳо
// =============================================================================
export function makeDocumentListItem(
  overrides: Partial<ConstructionDocumentListItem> = {}
): ConstructionDocumentListItem {
  return {
    id: "doc-1",
    project: "project-1",
    document_number: "AR-001",
    title: "Нақшаи ошёнаи якум",
    doc_type: "drawing",
    discipline: "architectural",
    status: "draft",
    confidentiality: "internal",
    current_revision: null,
    current_revision_code: "",
    effective_date: null,
    archived_at: null,
    updated_at: "2026-08-01T10:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

export function makeRevision(
  overrides: Partial<ConstructionDocumentRevision> = {}
): ConstructionDocumentRevision {
  return {
    id: "rev-1",
    document: "doc-1",
    revision_code: "A",
    checksum: "a".repeat(64),
    file_size: 2048,
    content_type: "application/pdf",
    original_filename: "plan.pdf",
    file_status: "ready",
    notes: "",
    issued_at: null,
    is_immutable: false,
    created_by: null,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-01T10:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

export function makeDocument(
  overrides: Partial<ConstructionDocument> = {}
): ConstructionDocument {
  return {
    id: "doc-1",
    project: "project-1",
    location: null,
    document_number: "AR-001",
    title: "Нақшаи ошёнаи якум",
    description: "",
    doc_type: "drawing",
    discipline: "architectural",
    status: "draft",
    confidentiality: "internal",
    current_revision: null,
    revisions_count: 0,
    author: null,
    reviewer: null,
    approver: null,
    effective_date: null,
    superseded_date: null,
    superseded_by: null,
    archived_at: null,
    created_by: null,
    created_at: "2026-08-01T10:00:00Z",
    updated_at: "2026-08-01T10:00:00Z",
    row_version: 3,
    ...overrides,
  };
}

export function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "project-1",
    name: "Боғи Шифо",
    code: "BSH",
    status: "active",
    project_type: "residential",
    city: "Душанбе",
    currency: "TJS",
    is_active: true,
    archived_at: null,
    buildings_count: 2,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

/**
 * Ҷамъбасти таҳлил — ҲАМАИ майдонҳо пур.
 *
 * Объекти нопурра ҳамон камбудии Phase 4.5-ро месохт: тест сабз, вале дар
 * маҳсулот саҳифа ба майдони набуда муроҷиат мекард.
 */
export function makeSummary(overrides: Partial<ConstructionSummary> = {}): ConstructionSummary {
  return {
    date_from: null,
    date_to: null,
    generated_at: "2026-08-02T08:00:00Z",
    filters: {
      project: null,
      building: null,
      phase: null,
      work_package: null,
      manager: null,
      status: null,
      severity: null,
    },
    cached: false,
    progress: {
      projects: 3,
      planned: "42.50",
      actual: "39.10",
      variance: "-3.40",
      at_risk_projects: 1,
    },
    schedule: {
      milestones_total: 10,
      achieved: 4,
      missed: 1,
      at_risk: 2,
      completion_rate: "0.4000",
    },
    tasks: {
      total: 120,
      open: 45,
      overdue: 7,
      blocked: 3,
      completed: 60,
      completion_rate: "0.5000",
    },
    daily_reports: { total: 88, submitted: 70, approved: 65, draft: 18 },
    inspections: { total: 30, passed: 24, failed: 4, pass_rate: "0.8571" },
    defects: { total: 52, open: 19, overdue: 5, critical_open: 2 },
    documents: {
      total: 210,
      pending_review: 12,
      superseded: 8,
      unacknowledged: 6,
      expired_certificates: 1,
      expiring_certificates: 3,
    },
    ...overrides,
  };
}

// =============================================================================
// Ҷавобҳои таҳлил — ҲАМАИ майдонҳо пур
// =============================================================================
// ЧАРО ПУРРА: ин фикстураҳо дар тести луғат истифода мешаванд, ки ҳар
// `labelKey`-и сохташударо ҷамъ мекунад. Объекти нопурра як шохаи метрикаро
// хомӯшона мепӯшонд ва тарҷумаи набуда ошкор намешуд.

const ENVELOPE: ConstructionAnalyticsEnvelope = {
  date_from: null,
  date_to: null,
  generated_at: "2026-08-02T08:00:00Z",
  filters: {
    project: null,
    building: null,
    phase: null,
    work_package: null,
    manager: null,
    status: null,
    severity: null,
  },
};

export function makeProgressAnalytics(): ConstructionProgressAnalytics {
  return {
    ...ENVELOPE,
    projects: 2,
    planned: "50.00",
    actual: "45.00",
    variance: "-5.00",
    average_delay_days: "2.50",
    at_risk_projects: 1,
    stale_projects: 0,
    trend: [
      { date: "2026-08-01", planned: "50.00", actual: "45.00", variance: "-5.00", projects: 2 },
    ],
    by_phase: [
      { node_id: "n-1", code: "P1", name: "Пойдевор", planned: "60.00", actual: "58.00", variance: "-2.00" },
    ],
    by_building: [
      { building_id: "b-1", node_count: 4, planned: "50.00", actual: "45.00", variance: "-5.00" },
    ],
  };
}

export function makeScheduleAnalytics(): ConstructionScheduleAnalytics {
  return {
    ...ENVELOPE,
    entries: {
      total: 20,
      not_started: 5,
      in_progress: 8,
      completed: 7,
      on_time: 6,
      finished_late: 1,
      overdue: 2,
      at_risk: 3,
      on_time_rate: "0.8571",
      average_finish_delay_days: "1.20",
      average_overdue_days: "3.00",
      average_delay_days: null,
    },
    milestones: {
      total: 6,
      planned: 2,
      at_risk: 1,
      achieved: 2,
      missed: 1,
      cancelled: 0,
      critical_open: 1,
      completion_rate: "0.3333",
      on_time_rate: "0.5000",
      average_delay_days: null,
    },
  };
}

export function makeTaskAnalytics(): ConstructionTaskAnalytics {
  return {
    ...ENVELOPE,
    total: 12,
    by_status: {
      draft: 1,
      planned: 2,
      ready: 1,
      in_progress: 3,
      blocked: 1,
      on_hold: 0,
      completed: 3,
      verified: 1,
      cancelled: 0,
    },
    open: 7,
    overdue: 2,
    blocked: 1,
    unassigned: 2,
    completion_rate: "0.3333",
    average_open_progress: "42.00",
    average_verification_hours: null,
    created_in_period: 4,
    completed_in_period: 3,
    verified_total: 1,
  };
}

export function makeDailyReportAnalytics(): ConstructionDailyReportAnalytics {
  return {
    ...ENVELOPE,
    total: 30,
    by_status: { draft: 4, submitted: 10, approved: 14, rejected: 1, reopened: 1 },
    submitted: 10,
    approved: 14,
    submission_rate: "0.8000",
    approval_rate: "0.7000",
    average_approval_hours: "5.25",
    worker_count_reported: 120,
    worker_count_detailed: 118,
    worker_hours: "960.00",
    equipment_entries: 12,
    equipment_hours: "88.00",
    equipment_downtime_hours: "4.00",
    issues_total: 6,
    issues_unresolved: 2,
    issues_critical: 1,
    missing_window_from: "2026-07-01",
    missing_window_to: "2026-07-31",
    expected_report_days: 31,
    reported_days: 28,
    missing_days: 3,
    missing_by_project: [
      { project_id: "project-1", expected_days: 31, reported_days: 28, missing_days: 3 },
    ],
  };
}

export function makeInspectionAnalytics(): ConstructionInspectionAnalytics {
  return {
    ...ENVELOPE,
    total: 25,
    by_status: {
      draft: 2,
      scheduled: 3,
      in_progress: 4,
      passed: 12,
      failed: 3,
      conditional: 1,
      cancelled: 0,
    },
    decided: 16,
    pass_rate: "0.7500",
    fail_rate: "0.1875",
    conditional_rate: "0.0625",
    repeat_count: 2,
    repeat_rate: "0.0800",
    average_reopened: "0.20",
    overdue_conditions: 1,
    average_duration_hours: "2.10",
    items_checked: 220,
    items_failed: 14,
    item_fail_rate: "0.0636",
    critical_failures: 2,
    inspections_with_critical_failure: 2,
    corrective_actions_required: 3,
    certificates: { total: 9, draft: 1, issued: 6, revoked: 1, expired: 1, expiring_soon: 2 },
  };
}

export function makeDefectAnalytics(): ConstructionDefectAnalytics {
  return {
    ...ENVELOPE,
    total: 40,
    open: 15,
    closed: 25,
    overdue: 4,
    critical_open: 2,
    unassigned: 3,
    by_status: { resolved: 12, verified: 10, rejected: 2, cancelled: 1 },
    by_severity: { low: 10, medium: 18, high: 9, critical: 3 },
    reopened_count: 3,
    reopen_rate: "0.0750",
    average_resolution_hours: "36.40",
    average_verification_hours: null,
    by_category: [{ code: "finishing", name: "Пардоз", total: 12, open: 5, critical: 1 }],
    by_location: [
      { location_id: "loc-1", location_label: "Блоки А, ошёнаи 3", kind: "floor", total: 8, open: 3 },
    ],
  };
}

export function makeDocumentAnalytics(): ConstructionDocumentAnalytics {
  return {
    ...ENVELOPE,
    total: 210,
    by_status: {
      draft: 40,
      under_review: 12,
      approved: 30,
      rejected: 5,
      issued: 100,
      superseded: 18,
      archived: 5,
    },
    pending_review: 12,
    superseded: 18,
    without_revision: 6,
    approvals: { total: 60, pending: 8, approved: 45, rejected: 7, average_decision_hours: "9.50" },
    distributions: {
      total: 80,
      issued: 80,
      acknowledged: 62,
      unacknowledged: 18,
      overdue_acknowledgement: 5,
      acknowledgement_rate: "0.7750",
      average_acknowledgement_hours: null,
    },
    certificates: { total: 9, draft: 1, issued: 6, revoked: 1, expired: 1, expiring_soon: 2 },
  };
}

// =============================================================================
// Роҳҳо дар диски воқеӣ
// =============================================================================
/**
 * Решаи repo (папкае, ки ҳам `frontend`, ҳам `backend` дорад).
 *
 * *** ЧАРО ҶУСТУҶӮИ БОЛОРАВ, НА `import.meta.url` ***
 * Дар vitest бо муҳити `jsdom` қимати `import.meta.url` схемаи `/@fs/…`-и
 * Vite мегирад ва `fileURLToPath` онро рад мекунад. `process.cwd()` низ
 * устувор нест: он аз ҷои даъвати фармон вобаста аст (`frontend` ё
 * `apps/dashboard`). Ҷустуҷӯи болорав ҳарду ҳолатро мебандад.
 */
export function repoRoot(): string {
  let dir = process.cwd();
  for (let depth = 0; depth < 10; depth += 1) {
    if (existsSync(path.join(dir, "backend")) && existsSync(path.join(dir, "frontend"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(`Решаи repo аз "${process.cwd()}" ёфт нашуд.`);
}

/** Роҳи мутлақ дар дохили `frontend/apps/dashboard`. */
export function dashboardPath(relative: string): string {
  return path.join(repoRoot(), "frontend", "apps", "dashboard", relative);
}

/** Роҳи мутлақ ба файли `backend/apps/construction/`. */
export function backendConstructionPath(relative: string): string {
  return path.join(repoRoot(), "backend", "apps", "construction", relative);
}

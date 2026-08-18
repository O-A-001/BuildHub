// Ёварони тестҳои workspace-и таҷҳизот.
//
// *** ЧАРО `createEquipmentApi`-и ВОҚЕӢ, НА STUB-и ДАСТӢ ***
// Ҳамон дарси Phase 4.5/5: stub-и шакли худсохт сабз мешавад ва ҳеҷ гоҳ
// намебинад, ки роҳи ҳақиқӣ `/equipment/equipment/` аст, на чизи дигар.
// Ин ҷо танҳо ШАБАКА иваз мешавад (`EquipmentHttp`); худи `createEquipmentApi`
// коди маҳсулот аст, бинобар ин ҳар даъвати саҳифа роҳ ва номи параметрҳои
// ВОҚЕИРО сабт мекунад.

import { createEquipmentApi } from "@buildhub/api-client";
import type { EquipmentHttp } from "@buildhub/api-client";
import type {
  Equipment,
  EquipmentAnalytics,
  EquipmentAssignment,
  EquipmentDowntime,
  EquipmentMaintenancePlan,
  EquipmentMaintenanceRecord,
  EquipmentUsageLog,
  EquipmentCategory,
  Membership,
  Paginated,
  Project,
  Warehouse,
} from "@buildhub/types";

export interface RecordedRequest {
  method: "getList" | "get" | "post" | "patch" | "del";
  path: string;
  params?: Record<string, unknown> | undefined;
  body?: unknown;
}

export interface TestEquipmentHttp {
  http: EquipmentHttp;
  requests: RecordedRequest[];
  /** Охирин дархост ба роҳи додашуда (ё `undefined`). */
  last: (path: string) => RecordedRequest | undefined;
  /**
   * Охирин дархости РӮЙХАТИ саҳифадор ба роҳ — count-query-ҳои ҷамъбаст
   * (`page_size=1`, бе `page`) ба ин филтр намеафтанд.
   */
  lastPaged: (path: string) => RecordedRequest | undefined;
}

export type RouteHandler = (request: RecordedRequest) => unknown;

/**
 * `EquipmentHttp`-и санҷишӣ. `handlers` калидро аз роҳи ПУРРА мегирад
 * (`/equipment/equipment/`). Роҳи бе коркард хатои ошкоро мепартояд.
 */
export function createTestEquipmentHttp(
  handlers: Record<string, RouteHandler>
): TestEquipmentHttp {
  const requests: RecordedRequest[] = [];

  const dispatch = (request: RecordedRequest): unknown => {
    requests.push(request);
    const handler = handlers[request.path];
    if (handler === undefined) {
      throw new Error(`Роҳи бе коркард дар тест: ${request.method} ${request.path}`);
    }
    return handler(request);
  };

  const http: EquipmentHttp = {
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
    lastPaged: (path) =>
      [...requests]
        .reverse()
        .find((request) => request.path === path && request.params?.page !== undefined),
  };
}

export function paginated<T>(results: T[], count = results.length): Paginated<T> {
  return { count, next: null, previous: null, results };
}

export interface EquipmentClientStubOptions {
  projects?: Project[];
  memberships?: Membership[];
  warehouses?: Warehouse[];
}

/** `client`-и санҷишӣ бо домени таҷҳизот ва луғатҳои беруна. */
export function makeEquipmentClient(
  handlers: Record<string, RouteHandler>,
  options: EquipmentClientStubOptions = {}
): {
  client: {
    equipment: ReturnType<typeof createEquipmentApi>;
    projects: () => Promise<Paginated<Project>>;
    memberships: () => Promise<Paginated<Membership>>;
    warehouse: { warehouses: { list: () => Promise<Paginated<Warehouse>> } };
  };
  http: TestEquipmentHttp;
} {
  const http = createTestEquipmentHttp(handlers);
  return {
    client: {
      equipment: createEquipmentApi(http.http),
      projects: async () => paginated(options.projects ?? []),
      memberships: async () => paginated(options.memberships ?? []),
      warehouse: { warehouses: { list: async () => paginated(options.warehouses ?? []) } },
    },
    http,
  };
}

// =============================================================================
// Роҳҳои воқеии backend (аз `packages/api-client/src/equipment`)
// =============================================================================
export const ITEMS_PATH = "/equipment/equipment/";
export const ASSIGNMENTS_PATH = "/equipment/assignments/";
export const USAGE_LOGS_PATH = "/equipment/usage-logs/";
export const MAINTENANCE_RECORDS_PATH = "/equipment/maintenance-records/";
export const MAINTENANCE_PLANS_PATH = "/equipment/maintenance-plans/";
export const DOWNTIMES_PATH = "/equipment/downtimes/";
export const DOCUMENTS_PATH = "/equipment/documents/";
export const CATEGORIES_PATH = "/equipment/categories/";
export const ANALYTICS_PATH = "/equipment/analytics/";

// =============================================================================
// Фабрикаҳо — майдонҳо АЙНАН аз serializer-ҳо (объекти ПУРРА, на нопурра)
// =============================================================================

/** Ҷавоби `GET /equipment/analytics/` — майдонҳо АЙНАН аз serializer. */
export function makeEquipmentAnalytics(
  overrides: Partial<EquipmentAnalytics> = {}
): EquipmentAnalytics {
  return {
    generated_at: "2026-08-01T10:00:00Z",
    filters: { project: null, category: null },
    cached: false,
    fleet_total: 10,
    by_status: {
      available: 4,
      assigned: 3,
      in_use: 2,
      maintenance: 1,
      out_of_service: 0,
      retired: 0,
    },
    utilization_rate: "0.5000",
    available: 4,
    assignments_active: 5,
    assignments_overdue: 2,
    assignments_returned: 1,
    downtime_open: 3,
    downtime_open_high: 1,
    downtime_resolved: 7,
    downtime_resolved_hours: "12.50",
    maintenance_plans_active: 2,
    maintenance_plans_overdue: 1,
    maintenance_records_open: 4,
    maintenance_records_overdue: 1,
    overdue_maintenance: 2,
    ...overrides,
  };
}

export function makeEquipment(overrides: Partial<Equipment> = {}): Equipment {
  return {
    id: "e-1",
    code: "EXC-01",
    name: "Экскаватор Hitachi",
    category: null,
    manufacturer: "Hitachi",
    model_name: "ZX200",
    serial_number: "SN-777",
    year: 2022,
    ownership: "owned",
    status: "available",
    warehouse: null,
    current_project: null,
    meter_type: "hours",
    meter_value: "1250.50",
    maintenance_interval_value: "250.00",
    maintenance_interval_days: 90,
    last_maintenance_at: "2026-06-01T08:00:00Z",
    notes: "",
    archived_at: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-07-01T00:00:00Z",
    row_version: 4,
    ...overrides,
  };
}

export function makeCategory(overrides: Partial<EquipmentCategory> = {}): EquipmentCategory {
  return {
    id: "cat-1",
    name: "Мошинҳои заминканӣ",
    code: "EARTH",
    archived_at: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

export function makeAssignment(
  overrides: Partial<EquipmentAssignment> = {}
): EquipmentAssignment {
  return {
    id: "as-1",
    equipment: "e-1",
    project: "p-1",
    task: null,
    responsible: "u-1",
    started_at: "2026-07-10T09:00:00Z",
    expected_return_at: null,
    returned_at: null,
    condition_out: "",
    condition_in: "",
    status: "active",
    created_at: "2026-07-10T09:00:00Z",
    updated_at: "2026-07-10T09:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

export function makeUsageLog(overrides: Partial<EquipmentUsageLog> = {}): EquipmentUsageLog {
  return {
    id: "ul-1",
    equipment: "e-1",
    date: "2026-08-01",
    hours: "8.00",
    meter_reading: "1258.50",
    operator_label: "Раҳимов",
    project: null,
    task: null,
    notes: "",
    created_at: "2026-08-01T18:00:00Z",
    updated_at: "2026-08-01T18:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

export function makeMaintenanceRecord(
  overrides: Partial<EquipmentMaintenanceRecord> = {}
): EquipmentMaintenanceRecord {
  return {
    id: "m-1",
    equipment: "e-1",
    plan: null,
    kind: "preventive",
    status: "planned",
    scheduled_at: null,
    started_at: null,
    completed_at: null,
    cost: null,
    notes: "",
    performed_by: "",
    created_at: "2026-07-20T10:00:00Z",
    updated_at: "2026-07-20T10:00:00Z",
    row_version: 2,
    ...overrides,
  };
}

export function makeMaintenancePlan(
  overrides: Partial<EquipmentMaintenancePlan> = {}
): EquipmentMaintenancePlan {
  return {
    id: "pl-1",
    equipment: "e-1",
    kind: "preventive",
    interval_days: 90,
    interval_meter: null,
    next_due_at: "2026-09-01T08:00:00Z",
    next_due_meter: null,
    is_active: true,
    created_at: "2026-06-01T08:00:00Z",
    updated_at: "2026-06-01T08:00:00Z",
    row_version: 1,
    ...overrides,
  };
}

export function makeDowntime(overrides: Partial<EquipmentDowntime> = {}): EquipmentDowntime {
  return {
    id: "dt-1",
    equipment: "e-1",
    started_at: "2026-07-25T07:30:00Z",
    ended_at: null,
    reason: "Шикасти насос",
    severity: "high",
    maintenance: null,
    status: "open",
    // Сервер ин рӯйхатро ҲАМЕША медиҳад (холӣ, агар замима набошад), бинобар
    // ин навъ онро ҳатмӣ мешуморад. Фикстура бояд ҳамон қарордодро такрор
    // кунад, вагарна тест ҳолатеро месанҷад, ки API ҳеҷ гоҳ намедиҳад.
    attachments: [],
    created_at: "2026-07-25T07:30:00Z",
    updated_at: "2026-07-25T07:30:00Z",
    row_version: 1,
    ...overrides,
  };
}

export function makeMembership(overrides: Partial<Membership> = {}): Membership {
  return {
    id: "mem-1",
    user: { id: "u-1", email: "foreman@example.com", full_name: "Карим Шариф" },
    // `branch`/`suspended_at` дар `MembershipSerializer` ҳамеша буданд ва дар
    // Phase 11 ба типи `Membership` илова шуданд (ниг. тести қарордоди
    // `api-client/src/saas`). `null` = сатҳи тамоми ширкат / боздошта нашуда.
    branch: null,
    status: "active",
    job_title: "Прораб",
    roles: ["foreman"],
    joined_at: "2026-01-01T00:00:00Z",
    suspended_at: null,
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

export function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "p-1",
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

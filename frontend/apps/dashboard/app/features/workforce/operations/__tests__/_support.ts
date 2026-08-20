// Ёварони тестҳои бахши OPERATIONS-и қувваи корӣ (Phase 8 — гурӯҳи B).
//
// Ҳамон қарордоди Phase 5/6/7: дарзи иваз танҳо ШАБАКА (`WorkforceHttp`) аст —
// худи `createWorkforceApi` коди МАҲСУЛОТ аст, бинобар ин ҳар даъвати саҳифа
// роҳ ва номи параметрҳои воқеиро сабт мекунад. Роҳи бе коркард хатои ОШКОРО
// мепартояд.

import { createWorkforceApi } from "../../../../../../../packages/api-client/src/workforce";
import type { WorkforceHttp } from "../../../../../../../packages/api-client/src/workforce";
import { ApiClientError } from "@buildhub/api-client";
import type {
  ApiError,
  AttendanceRecord,
  AttendanceTodayResponse,
  LeaveRequest,
  LeaveType,
  Paginated,
  ShiftBulkScheduleResult,
  ShiftTemplate,
  TeamAssignment,
  Timesheet,
  TimesheetEntry,
  OvertimeRequest,
  Worker,
  WorkerAssignment,
  WorkerAvailabilityResponse,
  WorkerAvailabilityRow,
  WorkShift,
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
  count: (path: string) => number;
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
    count: (path) => requests.filter((request) => request.path === path).length,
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

export function makeWorker(overrides: Partial<Worker> = {}): Worker {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "wrk-1",
    worker_number: "WRK-000001",
    user: null,
    first_name: "Далер",
    last_name: "Раҳимов",
    middle_name: "",
    display_name: "Далер Раҳимов",
    photo: null,
    work_phone: "+992900000001",
    // Бе `view_sensitive` сервер маҳз ҳамин шаклро мефиристад.
    personal_phone: "****4321",
    work_email: "daler@example.com",
    personal_email: "****@mail.tj",
    date_of_birth: null,
    gender: "male",
    employment_type: "employee",
    status: "active",
    hire_date: "2026-01-15",
    end_date: null,
    primary_branch: null,
    primary_trade: null,
    notes: "",
    addresses: [],
    emergency_contacts: [],
    ...overrides,
  };
}

export function makeWorkerAssignment(
  overrides: Partial<WorkerAssignment> = {}
): WorkerAssignment {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "wa-1",
    worker: "wrk-1",
    worker_display: "Далер Раҳимов",
    worker_number: "WRK-000001",
    project: "prj-1",
    project_name: "Бинои Сомониён",
    building: null,
    wbs_node: null,
    task: null,
    location: null,
    trade: null,
    trade_code: "MASON",
    start_date: "2026-08-01",
    end_date: null,
    supervisor: null,
    status: "active",
    allocation_percent: 100,
    ...overrides,
  };
}

export function makeTeamAssignment(overrides: Partial<TeamAssignment> = {}): TeamAssignment {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "ta-1",
    team: "team-1",
    team_code: "BRG-01",
    team_name: "Бригадаи бетонӣ",
    project: "prj-1",
    project_name: "Бинои Сомониён",
    building: null,
    wbs_node: null,
    task: null,
    start_date: "2026-08-01",
    end_date: null,
    status: "planned",
    members_snapshot: [],
    ...overrides,
  };
}

export function makeShiftTemplate(overrides: Partial<ShiftTemplate> = {}): ShiftTemplate {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "tpl-1",
    name: "Рӯзона",
    start_time: "08:00:00",
    end_time: "17:00:00",
    break_minutes: 60,
    crosses_midnight: false,
    grace_minutes: 15,
    ...overrides,
  };
}

export function makeShift(overrides: Partial<WorkShift> = {}): WorkShift {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "shift-1",
    worker: "wrk-1",
    worker_number: "WRK-000001",
    worker_display: "Далер Раҳимов",
    team: null,
    // XOR-и worker/team: басти инфиродӣ даста надорад (ниг. `WorkShift`).
    team_code: null,
    team_name: null,
    project: "prj-1",
    template: "tpl-1",
    template_name: "Рӯзона",
    date: "2026-08-10",
    planned_start: "2026-08-10T08:00:00+05:00",
    planned_end: "2026-08-10T17:00:00+05:00",
    status: "scheduled",
    ...overrides,
  };
}

export function makeAttendanceRecord(
  overrides: Partial<AttendanceRecord> = {}
): AttendanceRecord {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "att-1",
    worker: "wrk-1",
    worker_number: "WRK-000001",
    worker_display: "Далер Раҳимов",
    project: "prj-1",
    shift: "shift-1",
    shift_name: "Басти рӯзона",
    date: "2026-08-10",
    check_in: "2026-08-10T08:05:00+05:00",
    check_out: null,
    worked_minutes: 0,
    break_minutes: 0,
    late_minutes: 5,
    early_leave_minutes: 0,
    overtime_minutes: 0,
    status: "late",
    source: "web",
    ...overrides,
  };
}

export function makeTodayResponse(
  results: AttendanceRecord[] = [makeAttendanceRecord()],
  date = "2026-08-10"
): AttendanceTodayResponse {
  return { date, results };
}

export function makeBulkResult(
  overrides: Partial<ShiftBulkScheduleResult> = {}
): ShiftBulkScheduleResult {
  return {
    created: ["shift-1", "shift-2"],
    skipped: [
      {
        worker: "wrk-2",
        worker_display: "Салим Раҳимов",
        worker_number: "WRK-000002",
        date: "2026-08-11",
        reason: "busy",
      },
    ],
    ...overrides,
  };
}

export function makeTimesheet(overrides: Partial<Timesheet> = {}): Timesheet {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "ts-1",
    worker: "wrk-1",
    worker_display: "Далер Раҳимов",
    worker_number: "WRK-000001",
    period_start: "2026-08-03",
    period_end: "2026-08-09",
    status: "draft",
    regular_minutes: 2400,
    overtime_minutes: 120,
    approved_by: null,
    ...overrides,
  };
}

export function makeTimesheetEntry(overrides: Partial<TimesheetEntry> = {}): TimesheetEntry {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "tse-1",
    timesheet: "ts-1",
    date: "2026-08-03",
    project: "prj-1",
    project_name: "Бинои Сомониён",
    task: null,
    regular_minutes: 480,
    overtime_minutes: 0,
    notes: "",
    source: "attendance",
    ...overrides,
  };
}

export function makeOvertime(overrides: Partial<OvertimeRequest> = {}): OvertimeRequest {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "ot-1",
    worker: "wrk-1",
    worker_display: "Далер Раҳимов",
    worker_number: "WRK-000001",
    date: "2026-08-08",
    minutes: 120,
    reason: "Супориши фаврӣ",
    status: "submitted",
    approver: null,
    ...overrides,
  };
}

export function makeLeaveType(overrides: Partial<LeaveType> = {}): LeaveType {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "lt-1",
    code: "ANN",
    name: "Рухсатии меҳнатӣ",
    kind: "annual",
    quota_days: 24,
    ...overrides,
  };
}

export function makeLeaveRequest(overrides: Partial<LeaveRequest> = {}): LeaveRequest {
  return {
    ...AUDIT,
    ...ACTORS,
    id: "lr-1",
    worker: "wrk-1",
    worker_display: "Далер Раҳимов",
    worker_number: "WRK-000001",
    leave_type: "lt-1",
    leave_type_code: "ANN",
    start_date: "2026-08-17",
    end_date: "2026-08-21",
    partial_day: false,
    reason: "",
    status: "submitted",
    approved_by: null,
    ...overrides,
  };
}

export function makeAvailabilityRow(
  overrides: Partial<WorkerAvailabilityRow> = {}
): WorkerAvailabilityRow {
  return {
    worker_id: "wrk-1",
    worker_number: "WRK-000001",
    date: "2026-08-10",
    status: "available",
    details: {},
    ...overrides,
  };
}

export function makeAvailabilityResponse(
  results: WorkerAvailabilityRow[],
  date = "2026-08-10"
): WorkerAvailabilityResponse {
  return { date, results };
}

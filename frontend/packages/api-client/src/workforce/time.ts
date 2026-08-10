// API-и 8.6–8.7 — `timesheets/`, `timesheet-entries/`, `overtime-requests/`,
// `leave-types/`, `leave-requests/` ва роҳи СОБИТи `availability/`.
//
// *** LOCKED ***
// Varaqaи `locked` тамоман тағйирнопазир аст: ҳар mutation 422
// `timesheet_already_locked` мегирад — UI пеш аз таҳрир статусро санҷад.

import type {
  LeaveRequest,
  LeaveRequestCreateBody,
  LeaveRequestFilters,
  LeaveRequestWriteBody,
  LeaveType,
  LeaveTypeCreateBody,
  LeaveTypeFilters,
  LeaveTypeWriteBody,
  OvertimeRequest,
  OvertimeRequestCreateBody,
  OvertimeRequestFilters,
  OvertimeRequestWriteBody,
  Paginated,
  Timesheet,
  TimesheetCreateBody,
  TimesheetEntry,
  TimesheetEntryCreateBody,
  TimesheetEntryFilters,
  TimesheetEntryWriteBody,
  TimesheetFilters,
  TimesheetWriteBody,
  UUID,
  WorkerAvailabilityParams,
  WorkerAvailabilityResponse,
  WorkforceTransitionBody,
} from "@buildhub/types";
import { WORKFORCE_ROOT, type WorkforceHttp } from "./http";

const TIMESHEETS = `${WORKFORCE_ROOT}timesheets/`;
const TIMESHEET_ENTRIES = `${WORKFORCE_ROOT}timesheet-entries/`;
const OVERTIME_REQUESTS = `${WORKFORCE_ROOT}overtime-requests/`;
const LEAVE_TYPES = `${WORKFORCE_ROOT}leave-types/`;
const LEAVE_REQUESTS = `${WORKFORCE_ROOT}leave-requests/`;

export function createTimesheetsApi(http: WorkforceHttp) {
  return {
    list(params?: TimesheetFilters): Promise<Paginated<Timesheet>> {
      return http.getList<Timesheet>(TIMESHEETS, { ...params });
    },

    get(id: UUID): Promise<Timesheet> {
      return http.get<Timesheet>(`${TIMESHEETS}${id}/`);
    },

    /** Давраи ҳамдигарафтода 409 `timesheet_overlap` мегирад. */
    create(body: TimesheetCreateBody): Promise<Timesheet> {
      return http.post<Timesheet>(TIMESHEETS, body);
    },

    update(id: UUID, body: TimesheetWriteBody, expectedVersion: number): Promise<Timesheet> {
      return http.patch<Timesheet>(`${TIMESHEETS}${id}/`, http.withVersion(body, expectedVersion));
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${TIMESHEETS}${id}/`, http.withVersion({}, expectedVersion));
    },

    /**
     * Тавлиди сатрҳо аз ҳозирии тасдиқшудаи давра (`source=attendance`).
     * Ҷамъҳоро сервер аз нав ҳисоб мекунад.
     */
    generateFromAttendance(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<Timesheet> {
      return http.post<Timesheet>(
        `${TIMESHEETS}${id}/generate-from-attendance/`,
        http.withVersion(body, expectedVersion)
      );
    },

    // --- гузаришҳо (матритса дар service) ------------------------------------
    submit(id: UUID, body: WorkforceTransitionBody, expectedVersion: number): Promise<Timesheet> {
      return http.post<Timesheet>(
        `${TIMESHEETS}${id}/submit/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Иҷозати ҶУДО: `workforce.approve_timesheets`. */
    approve(id: UUID, body: WorkforceTransitionBody, expectedVersion: number): Promise<Timesheet> {
      return http.post<Timesheet>(
        `${TIMESHEETS}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    reject(id: UUID, body: WorkforceTransitionBody, expectedVersion: number): Promise<Timesheet> {
      return http.post<Timesheet>(
        `${TIMESHEETS}${id}/reject/`,
        http.withVersion(body, expectedVersion)
      );
    },

    reopen(id: UUID, body: WorkforceTransitionBody, expectedVersion: number): Promise<Timesheet> {
      return http.post<Timesheet>(
        `${TIMESHEETS}${id}/reopen/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Қулфи НИҲОӢ — БОЗГАШТ НАДОРАД: пас аз lock ҳеҷ сатри ин varaqa тағйир
     * намеёбад. UI бояд тасдиқи алоҳида пурсад.
     */
    lock(id: UUID, body: WorkforceTransitionBody, expectedVersion: number): Promise<Timesheet> {
      return http.post<Timesheet>(
        `${TIMESHEETS}${id}/lock/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createTimesheetEntriesApi(http: WorkforceHttp) {
  return {
    list(params?: TimesheetEntryFilters): Promise<Paginated<TimesheetEntry>> {
      return http.getList<TimesheetEntry>(TIMESHEET_ENTRIES, { ...params });
    },

    get(id: UUID): Promise<TimesheetEntry> {
      return http.get<TimesheetEntry>(`${TIMESHEET_ENTRIES}${id}/`);
    },

    /** Қоидаҳо: сана дар давра, ҷамъи рӯз <= 1440, дубликат 409/422. */
    create(body: TimesheetEntryCreateBody): Promise<TimesheetEntry> {
      return http.post<TimesheetEntry>(TIMESHEET_ENTRIES, body);
    },

    /** Сатр ба varaqaи дигар кӯчонда НАМЕШАВАД (400). */
    update(
      id: UUID,
      body: TimesheetEntryWriteBody,
      expectedVersion: number
    ): Promise<TimesheetEntry> {
      return http.patch<TimesheetEntry>(
        `${TIMESHEET_ENTRIES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${TIMESHEET_ENTRIES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createOvertimeRequestsApi(http: WorkforceHttp) {
  return {
    list(params?: OvertimeRequestFilters): Promise<Paginated<OvertimeRequest>> {
      return http.getList<OvertimeRequest>(OVERTIME_REQUESTS, { ...params });
    },

    get(id: UUID): Promise<OvertimeRequest> {
      return http.get<OvertimeRequest>(`${OVERTIME_REQUESTS}${id}/`);
    },

    create(body: OvertimeRequestCreateBody): Promise<OvertimeRequest> {
      return http.post<OvertimeRequest>(OVERTIME_REQUESTS, body);
    },

    /** Таҳрир танҳо дар draft — вагарна 422 `overtime_invalid`. */
    update(
      id: UUID,
      body: OvertimeRequestWriteBody,
      expectedVersion: number
    ): Promise<OvertimeRequest> {
      return http.patch<OvertimeRequest>(
        `${OVERTIME_REQUESTS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${OVERTIME_REQUESTS}${id}/`, http.withVersion({}, expectedVersion));
    },

    submit(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<OvertimeRequest> {
      return http.post<OvertimeRequest>(
        `${OVERTIME_REQUESTS}${id}/submit/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Иҷозати ҶУДО: `workforce.approve_timesheets`. */
    approve(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<OvertimeRequest> {
      return http.post<OvertimeRequest>(
        `${OVERTIME_REQUESTS}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    reject(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<OvertimeRequest> {
      return http.post<OvertimeRequest>(
        `${OVERTIME_REQUESTS}${id}/reject/`,
        http.withVersion(body, expectedVersion)
      );
    },

    cancel(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<OvertimeRequest> {
      return http.post<OvertimeRequest>(
        `${OVERTIME_REQUESTS}${id}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createLeaveTypesApi(http: WorkforceHttp) {
  return {
    list(params?: LeaveTypeFilters): Promise<Paginated<LeaveType>> {
      return http.getList<LeaveType>(LEAVE_TYPES, { ...params });
    },

    get(id: UUID): Promise<LeaveType> {
      return http.get<LeaveType>(`${LEAVE_TYPES}${id}/`);
    },

    create(body: LeaveTypeCreateBody): Promise<LeaveType> {
      return http.post<LeaveType>(LEAVE_TYPES, body);
    },

    update(id: UUID, body: LeaveTypeWriteBody, expectedVersion: number): Promise<LeaveType> {
      return http.patch<LeaveType>(`${LEAVE_TYPES}${id}/`, http.withVersion(body, expectedVersion));
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${LEAVE_TYPES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createLeaveRequestsApi(http: WorkforceHttp) {
  return {
    list(params?: LeaveRequestFilters): Promise<Paginated<LeaveRequest>> {
      return http.getList<LeaveRequest>(LEAVE_REQUESTS, { ...params });
    },

    get(id: UUID): Promise<LeaveRequest> {
      return http.get<LeaveRequest>(`${LEAVE_REQUESTS}${id}/`);
    },

    create(body: LeaveRequestCreateBody): Promise<LeaveRequest> {
      return http.post<LeaveRequest>(LEAVE_REQUESTS, body);
    },

    /** Таҳрир танҳо дар draft — вагарна 422 `leave_transition_invalid`. */
    update(
      id: UUID,
      body: LeaveRequestWriteBody,
      expectedVersion: number
    ): Promise<LeaveRequest> {
      return http.patch<LeaveRequest>(
        `${LEAVE_REQUESTS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${LEAVE_REQUESTS}${id}/`, http.withVersion({}, expectedVersion));
    },

    submit(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<LeaveRequest> {
      return http.post<LeaveRequest>(
        `${LEAVE_REQUESTS}${id}/submit/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Иҷозати ҶУДО: `workforce.approve_leave`. Танҳо тасдиқшудаҳо бо ҳам
     * overlap месанҷанд (409 `leave_overlap`).
     */
    approve(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<LeaveRequest> {
      return http.post<LeaveRequest>(
        `${LEAVE_REQUESTS}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    reject(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<LeaveRequest> {
      return http.post<LeaveRequest>(
        `${LEAVE_REQUESTS}${id}/reject/`,
        http.withVersion(body, expectedVersion)
      );
    },

    cancel(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<LeaveRequest> {
      return http.post<LeaveRequest>(
        `${LEAVE_REQUESTS}${id}/cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

/** Роҳи СОБИТ: дастрасии кормандон барои сана (шаш ҳолати серверӣ). */
export function createAvailabilityApi(http: WorkforceHttp) {
  return {
    /** Бе `date` — имрӯз (Asia/Dushanbe); worker-и бегона 404 мегирад. */
    get(params?: WorkerAvailabilityParams): Promise<WorkerAvailabilityResponse> {
      return http.get<WorkerAvailabilityResponse>(`${WORKFORCE_ROOT}availability/`, {
        ...params,
      });
    },
  };
}

export type TimesheetsApi = ReturnType<typeof createTimesheetsApi>;
export type TimesheetEntriesApi = ReturnType<typeof createTimesheetEntriesApi>;
export type OvertimeRequestsApi = ReturnType<typeof createOvertimeRequestsApi>;
export type LeaveTypesApi = ReturnType<typeof createLeaveTypesApi>;
export type LeaveRequestsApi = ReturnType<typeof createLeaveRequestsApi>;
export type AvailabilityApi = ReturnType<typeof createAvailabilityApi>;

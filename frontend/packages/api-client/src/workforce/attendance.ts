// API-и 8.5 — `shift-templates/`, `shifts/`, `attendance-records/` ва
// роҳҳои СОБИТи check-in/out, today, presence, daily-report-comparison.
//
// *** САБТИ ҲОЗИРӢ ТАНҲО-ХОНДАНӢ АСТ ***
// `attendance-records/` POST/PATCH НАДОРАД: сабт танҳо аз check-in/out
// пайдо мешавад ва танҳо тавассути action-и `correct` (сабаби ҳатмӣ) тағйир
// меёбад — далели пардохт қалбакӣ намешавад.

import type {
  AttendanceCheckInBody,
  AttendanceCheckOutBody,
  AttendanceCorrection,
  AttendanceCorrectionRequestBody,
  AttendanceRecord,
  AttendanceRecordFilters,
  AttendanceTodayParams,
  AttendanceTodayResponse,
  DailyReportComparison,
  DailyReportComparisonParams,
  Paginated,
  ShiftBulkScheduleBody,
  ShiftBulkScheduleResult,
  ShiftTemplate,
  ShiftTemplateCreateBody,
  ShiftTemplateFilters,
  ShiftTemplateWriteBody,
  SitePresenceResponse,
  UUID,
  WorkShift,
  WorkShiftCreateBody,
  WorkShiftFilters,
  WorkShiftWriteBody,
} from "@buildhub/types";
import { WORKFORCE_ROOT, type WorkforceHttp } from "./http";

const SHIFT_TEMPLATES = `${WORKFORCE_ROOT}shift-templates/`;
const SHIFTS = `${WORKFORCE_ROOT}shifts/`;
const ATTENDANCE_RECORDS = `${WORKFORCE_ROOT}attendance-records/`;
const ATTENDANCE = `${WORKFORCE_ROOT}attendance/`;

export function createShiftTemplatesApi(http: WorkforceHttp) {
  return {
    list(params?: ShiftTemplateFilters): Promise<Paginated<ShiftTemplate>> {
      return http.getList<ShiftTemplate>(SHIFT_TEMPLATES, { ...params });
    },

    get(id: UUID): Promise<ShiftTemplate> {
      return http.get<ShiftTemplate>(`${SHIFT_TEMPLATES}${id}/`);
    },

    /** Мувофиқати соатҳо бо `crosses_midnight` дар serializer санҷида мешавад. */
    create(body: ShiftTemplateCreateBody): Promise<ShiftTemplate> {
      return http.post<ShiftTemplate>(SHIFT_TEMPLATES, body);
    },

    update(
      id: UUID,
      body: ShiftTemplateWriteBody,
      expectedVersion: number
    ): Promise<ShiftTemplate> {
      return http.patch<ShiftTemplate>(
        `${SHIFT_TEMPLATES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${SHIFT_TEMPLATES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createShiftsApi(http: WorkforceHttp) {
  return {
    list(params?: WorkShiftFilters): Promise<Paginated<WorkShift>> {
      return http.getList<WorkShift>(SHIFTS, { ...params });
    },

    get(id: UUID): Promise<WorkShift> {
      return http.get<WorkShift>(`${SHIFTS}${id}/`);
    },

    /** `planned_start/end`-ро СЕРВЕР аз template+date ҳисоб мекунад. */
    create(body: WorkShiftCreateBody): Promise<WorkShift> {
      return http.post<WorkShift>(SHIFTS, body);
    },

    update(id: UUID, body: WorkShiftWriteBody, expectedVersion: number): Promise<WorkShift> {
      return http.patch<WorkShift>(`${SHIFTS}${id}/`, http.withVersion(body, expectedVersion));
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${SHIFTS}${id}/`, http.withVersion({}, expectedVersion));
    },

    /**
     * Бастҳои инфиродӣ барои ҲАР узви фаъоли даста × ҳар сана.
     *
     * Идемпотентӣ: слоти банд skip мешавад (`skipped[].reason="busy"`), на
     * хато — amali даставӣ аз як такрор намеафтад.
     */
    bulkSchedule(body: ShiftBulkScheduleBody): Promise<ShiftBulkScheduleResult> {
      return http.post<ShiftBulkScheduleResult>(`${SHIFTS}bulk-schedule/`, body);
    },
  };
}

export function createAttendanceRecordsApi(http: WorkforceHttp) {
  return {
    list(params?: AttendanceRecordFilters): Promise<Paginated<AttendanceRecord>> {
      return http.getList<AttendanceRecord>(ATTENDANCE_RECORDS, { ...params });
    },

    get(id: UUID): Promise<AttendanceRecord> {
      return http.get<AttendanceRecord>(`${ATTENDANCE_RECORDS}${id}/`);
    },

    /**
     * Ислоҳи сабт — иҷозати ҶУДО (`workforce.correct_attendance`), сабаб
     * ҲАТМист; ҳам қиматро иваз мекунад, ҳам сатри correction месозад.
     */
    correct(
      id: UUID,
      body: AttendanceCorrectionRequestBody,
      expectedVersion: number
    ): Promise<AttendanceRecord> {
      return http.post<AttendanceRecord>(
        `${ATTENDANCE_RECORDS}${id}/correct/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Таърихи ислоҳҳои як сабт (нав аввал). */
    corrections(id: UUID): Promise<AttendanceCorrection[]> {
      return http.get<AttendanceCorrection[]>(`${ATTENDANCE_RECORDS}${id}/corrections/`);
    },

    // `create`/`update`/`remove` ҚАСДАН НЕСТАНД: viewset ReadOnly аст —
    // сабти ҳозирӣ танҳо аз check-in/out пайдо мешавад ва танҳо тавассути
    // `correct` тағйир меёбад (далели пардохт).
  };
}

/** Роҳҳои СОБИТи ҳозирӣ — ПЕШ аз router (доми DefaultRouter-pk). */
export function createAttendanceApi(http: WorkforceHttp) {
  return {
    /** Оғози ҳозирӣ; такрор 409 `attendance_already_checked_in` мегирад. */
    checkIn(body: AttendanceCheckInBody): Promise<AttendanceRecord> {
      return http.post<AttendanceRecord>(`${ATTENDANCE}check-in/`, body);
    },

    /** Анҷоми ҳозирӣ (idempotent аз тарафи backend). */
    checkOut(body: AttendanceCheckOutBody): Promise<AttendanceRecord> {
      return http.post<AttendanceRecord>(`${ATTENDANCE}check-out/`, body);
    },

    /** Сабтҳои рӯзи ҷории маҳаллӣ (Asia/Dushanbe). */
    today(params?: AttendanceTodayParams): Promise<AttendanceTodayResponse> {
      return http.get<AttendanceTodayResponse>(`${ATTENDANCE}today/`, { ...params });
    },

    /** Ҳозир дар объект = checked-in-and-not-out; `project` ҲАТМист. */
    presence(projectId: UUID): Promise<SitePresenceResponse> {
      return http.get<SitePresenceResponse>(`${ATTENDANCE}presence/`, { project: projectId });
    },

    /** Муқоиса бо DailySiteReport — ТАНҲО огоҳӣ, ҳеҷ чиз навишта намешавад. */
    dailyReportComparison(params: DailyReportComparisonParams): Promise<DailyReportComparison> {
      return http.get<DailyReportComparison>(`${ATTENDANCE}daily-report-comparison/`, {
        ...params,
      });
    },
  };
}

export type ShiftTemplatesApi = ReturnType<typeof createShiftTemplatesApi>;
export type ShiftsApi = ReturnType<typeof createShiftsApi>;
export type AttendanceRecordsApi = ReturnType<typeof createAttendanceRecordsApi>;
export type AttendanceApi = ReturnType<typeof createAttendanceApi>;

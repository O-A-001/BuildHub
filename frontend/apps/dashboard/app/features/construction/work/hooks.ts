"use client";

// Хониши маълумоти бахши кор.
//
// Ин ҷо ҳеҷ мантиқи UI нест — танҳо бастани `api.tasks.*` / `api.dailyReports.*`
// ба hook-ҳои муштараки `features/construction/shared`. Ҳамин ҷудоӣ кафолат
// медиҳад, ки саҳифа ҳеҷ гоҳ `fetch`-и хом нанависад ва ҳамаи ҳимояҳои
// `useConstructionQuery` (бекоркунӣ, муҳофизат аз ҷавоби КӮҲНА) худкор кор
// кунанд.
//
// *** ЧАРО ҲАР HOOK `api`-РО ҲАМЧУН АРГУМЕНТ МЕГИРАД ***
// `useAuth()` дар тест контекст талаб мекунад ва `client.construction` то
// васлкунии orchestrator `undefined` аст. Бо гирифтани `api` аз берун:
//   * саҳифа онро як маротиба тавассути `resolveConstructionWorkApi` мегирад ва
//     ҳолати хатои ошкоро нишон медиҳад, агар он набошад;
//   * тест дубли худро мустақим медиҳад ва ҳеҷ `vi.mock`-и глобалӣ лозим нест.
//
// `api === null` маънои «дархост умуман нафирист»-ро дорад: `enabled: false`
// мешавад ва ҳеҷ Promise-и рад накарда сохта намешавад.

import type {
  ConstructionTask,
  ConstructionTaskFilters,
  ConstructionTaskListItem,
  DailyReportHistoryEntry,
  DailySiteReport,
  DailySiteReportFilters,
  DailySiteReportListItem,
  Paginated,
  TaskAssignee,
  TaskAttachment,
  TaskChecklistItem,
  TaskComment,
  TaskHistoryEntry,
  UUID,
} from "@buildhub/types";
import {
  useConstructionList,
  useConstructionQuery,
  type ConstructionListState,
  type ConstructionQueryState,
} from "../shared";
import type { ConstructionWorkApi } from "./api";
import {
  DAILY_REPORT_FILTER_DEFAULTS,
  TASK_FILTER_DEFAULTS,
  cleanParams,
  type DailyReportFilterValues,
  type TaskFilterValues,
} from "./constants";

/** Хатои ягонаи «API ҳанӯз васл нашуд» — паём аз i18n дар саҳифа меояд. */
const NO_API = new Error("construction api is not wired");

// =============================================================================
// Вазифаҳо
// =============================================================================

/**
 * Рӯйхати вазифаҳо бо филтрҳои дар URL нигоҳдошташуда.
 *
 * `lockedProject` барои саҳифаи `/construction/projects/{id}/tasks` аст: он
 * лоиҳаро СОБИТ мекунад ва филтри лоиҳа дар URL умуман пайдо намешавад —
 * вагарна корбар метавонист дар саҳифаи лоиҳаи А вазифаҳои лоиҳаи Б-ро бинад
 * ва нофаҳмо мешуд, ки саҳифа аз они кист.
 */
export function useTaskList(
  api: ConstructionWorkApi | null,
  lockedProject?: string
): ConstructionListState<ConstructionTaskListItem, TaskFilterValues> {
  const defaults: TaskFilterValues =
    lockedProject === undefined
      ? TASK_FILTER_DEFAULTS
      : { ...TASK_FILTER_DEFAULTS, project: lockedProject };

  return useConstructionList<ConstructionTaskListItem, TaskFilterValues>({
    defaults,
    enabled: api !== null,
    fetch: (params) => {
      if (api === null) return Promise.reject(NO_API);
      // `view` танҳо намуди намоиш аст ва ба сервер НАМЕРАВАД: DRF параметри
      // ношиносро нодида мегирад, вале он дар лог ва дар кэш садо мекунад.
      const { view: _view, ...serverParams } = params;
      const query = cleanParams(serverParams) as ConstructionTaskFilters;
      if (lockedProject !== undefined) query.project = lockedProject;
      return api.tasks.list(query);
    },
  });
}

/**
 * Як вазифа.
 *
 * `keepPreviousData: false` (пешфарзи hook) қасдан: ҳангоми гузариш ба вазифаи
 * ДИГАР маълумоти пешина набояд лаҳзае намоён монад.
 */
export function useTask(
  api: ConstructionWorkApi | null,
  id: UUID | null
): ConstructionQueryState<ConstructionTask> {
  const active = api !== null && id !== null && id !== "";
  return useConstructionQuery<ConstructionTask>(
    () => (api === null || id === null ? Promise.reject(NO_API) : api.tasks.get(id)),
    { enabled: active, deps: [id, api === null] }
  );
}

/** Рӯйхати санҷиш — ҷавоби ХОМ (бе саҳифабандӣ), ниг. `views_task.checklist`. */
export function useTaskChecklist(
  api: ConstructionWorkApi | null,
  id: UUID | null,
  enabled = true
): ConstructionQueryState<TaskChecklistItem[]> {
  const active = enabled && api !== null && id !== null && id !== "";
  return useConstructionQuery<TaskChecklistItem[]>(
    () => (api === null || id === null ? Promise.reject(NO_API) : api.tasks.listChecklist(id)),
    { enabled: active, deps: [id, enabled, api === null] }
  );
}

/** Шарҳҳо — САҲИФАБАНДӢ мешаванд (`paginate_queryset` дар view). */
export function useTaskComments(
  api: ConstructionWorkApi | null,
  id: UUID | null,
  enabled = true
): ConstructionQueryState<Paginated<TaskComment>> {
  const active = enabled && api !== null && id !== null && id !== "";
  return useConstructionQuery<Paginated<TaskComment>>(
    () =>
      api === null || id === null
        ? Promise.reject(NO_API)
        : api.tasks.listComments(id, { page: 1, page_size: 50 }),
    { enabled: active, deps: [id, enabled, api === null] }
  );
}

/** Замимаҳо — рӯйхати ХОМ. */
export function useTaskAttachments(
  api: ConstructionWorkApi | null,
  id: UUID | null,
  enabled = true
): ConstructionQueryState<TaskAttachment[]> {
  const active = enabled && api !== null && id !== null && id !== "";
  return useConstructionQuery<TaskAttachment[]>(
    () => (api === null || id === null ? Promise.reject(NO_API) : api.tasks.listAttachments(id)),
    { enabled: active, deps: [id, enabled, api === null] }
  );
}

/** Бригадаи ҷорӣ — рӯйхати ХОМ. */
export function useTaskAssignees(
  api: ConstructionWorkApi | null,
  id: UUID | null,
  enabled = true
): ConstructionQueryState<TaskAssignee[]> {
  const active = enabled && api !== null && id !== null && id !== "";
  return useConstructionQuery<TaskAssignee[]>(
    () => (api === null || id === null ? Promise.reject(NO_API) : api.tasks.listAssignees(id)),
    { enabled: active, deps: [id, enabled, api === null] }
  );
}

/** Таърихи вазифа — САҲИФАБАНДӢ мешавад. */
export function useTaskHistory(
  api: ConstructionWorkApi | null,
  id: UUID | null,
  enabled = true
): ConstructionQueryState<Paginated<TaskHistoryEntry>> {
  const active = enabled && api !== null && id !== null && id !== "";
  return useConstructionQuery<Paginated<TaskHistoryEntry>>(
    () =>
      api === null || id === null
        ? Promise.reject(NO_API)
        : api.tasks.history(id, { page: 1, page_size: 50 }),
    { enabled: active, deps: [id, enabled, api === null] }
  );
}

// =============================================================================
// Ҳисоботи рӯзона
// =============================================================================

export function useDailyReportList(
  api: ConstructionWorkApi | null
): ConstructionListState<DailySiteReportListItem, DailyReportFilterValues> {
  return useConstructionList<DailySiteReportListItem, DailyReportFilterValues>({
    defaults: DAILY_REPORT_FILTER_DEFAULTS,
    enabled: api !== null,
    fetch: (params) => {
      if (api === null) return Promise.reject(NO_API);
      return api.dailyReports.list(cleanParams(params) as DailySiteReportFilters);
    },
  });
}

export function useDailyReport(
  api: ConstructionWorkApi | null,
  id: UUID | null
): ConstructionQueryState<DailySiteReport> {
  const active = api !== null && id !== null && id !== "";
  return useConstructionQuery<DailySiteReport>(
    () => (api === null || id === null ? Promise.reject(NO_API) : api.dailyReports.get(id)),
    { enabled: active, deps: [id, api === null] }
  );
}

/** Таърихи ҳисобот — рӯйхати ХОМ (бе саҳифабандӣ), ниг. `views_daily.history`. */
export function useDailyReportHistory(
  api: ConstructionWorkApi | null,
  id: UUID | null,
  enabled = true
): ConstructionQueryState<DailyReportHistoryEntry[]> {
  const active = enabled && api !== null && id !== null && id !== "";
  return useConstructionQuery<DailyReportHistoryEntry[]>(
    () => (api === null || id === null ? Promise.reject(NO_API) : api.dailyReports.history(id)),
    { enabled: active, deps: [id, enabled, api === null] }
  );
}

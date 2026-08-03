"use client";

// Хониши маълумоти бахши нақша.
//
// Ин ҷо ҳеҷ мантиқи UI нест — танҳо бастани `client.construction.*` ба hook-ҳои
// муштараки `features/construction/shared`. Ҳамин ҷудоӣ имкон медиҳад, ки
// саҳифа ҳеҷ гоҳ `fetch`-и мустақим нанависад ва ҳимояҳои `useConstructionQuery`
// (бекоркунӣ, муҳофизат аз ҷавоби КӮҲНА) ба таври худкор кор кунанд.

import { useCallback } from "react";
import { useAuth } from "@buildhub/auth";
import type { Paginated, Project } from "@buildhub/types";
import type {
  BaselineCompareResponse,
  ConstructionMilestone,
  ConstructionSchedule,
  CriticalPathResponse,
  ScheduleBaseline,
  ScheduleEntry,
  TaskDependency,
  WbsNode,
  WbsTemplate,
  WbsTemplateDetail,
} from "@buildhub/types/src/construction";
import {
  useConstructionList,
  useConstructionQuery,
  type ConstructionListState,
  type ConstructionQueryState,
} from "../shared";
import { usePlanApi, type ConstructionPlanApi } from "./api";
import {
  MILESTONE_FILTER_DEFAULTS,
  SCHEDULE_PAGE_SIZE,
  TEMPLATE_FILTER_DEFAULTS,
  WBS_TREE_PAGE_SIZE,
  type MilestoneFilterValues,
  type TemplateFilterValues,
} from "./constants";

/**
 * Ҳамаи саҳифаҳои як рӯйхатро ҷамъ мекунад.
 *
 * *** ЧАРО САҲИФАБАНДИИ СЕРВЕРӢ ИН ҶО КОР НАМЕКУНАД ***
 * Дарахти WBS ва графики ҷадвал ҳарду ба ҲАМАИ сатрҳо ниёз доранд: волиди берун
 * аз саҳифа сатри бесоҳиб месозад, ва шкалаи график аз рӯи саҳифаи 1 сохта шуда,
 * ҳангоми гузариш ба саҳифаи 2 «мепарад». Барои ҳамин сатрҳо бо порчаҳои калон
 * ҷамъ мешаванд.
 *
 * `maxPages` муҳофизати ҳатмист: агар backend `count`-и нодуруст диҳад, ҳалқаи
 * беохир браузерро мекушт.
 */
async function collectPages<T>(
  load: (page: number) => Promise<Paginated<T>>,
  maxPages = 20
): Promise<T[]> {
  const items: T[] = [];
  let page = 1;
  for (;;) {
    const chunk = await load(page);
    items.push(...chunk.results);
    const done = chunk.next === null || chunk.results.length === 0 || items.length >= chunk.count;
    if (done || page >= maxPages) return items;
    page += 1;
  }
}

/** `api` ҳаст ё хатои фаҳмо. Ҳар hook ҳамин ёварро истифода мебарад. */
function requireApi(api: ConstructionPlanApi | null): Promise<never> | null {
  if (api !== null) return null;
  return Promise.reject(
    new Error("client.construction сабт нашудааст (ниг. features/construction/plan/api.ts).")
  );
}

// --- лоиҳаҳо -----------------------------------------------------------------

/**
 * Лоиҳаҳои ФАЪОЛ барои интихобгар.
 *
 * `client.projects()` методи худи `ApiClient` аст (Phase 1) ва аз домени
 * сохтмон вобаста нест — бинобар ин интихоби лоиҳа ҳатто он гоҳ кор мекунад, ки
 * `client.construction` ҳанӯз васл нашуда бошад.
 */
export function useProjectOptions(): ConstructionQueryState<Project[]> {
  const { client } = useAuth();
  return useConstructionQuery<Project[]>(
    () =>
      collectPages<Project>((page) =>
        client.projects({ page, page_size: 100, is_active: true, ordering: "name" })
      ),
    { deps: [] }
  );
}

export function useProject(projectId: string | null): ConstructionQueryState<Project> {
  const { client } = useAuth();
  return useConstructionQuery<Project>(
    () => {
      if (projectId === null || projectId === "") {
        return Promise.reject(new Error("project id is missing"));
      }
      return client.project(projectId);
    },
    { enabled: projectId !== null && projectId !== "", deps: [projectId] }
  );
}

// --- WBS ---------------------------------------------------------------------

export interface WbsTreeState extends ConstructionQueryState<WbsNode[]> {
  /** `false` вақте домени сохтмон ба `ApiClient` васл нашудааст. */
  available: boolean;
}

/**
 * ҲАМАИ гиреҳҳои як лоиҳа.
 *
 * Филтрҳои матн/ҳолат/навъ дар хотира татбиқ мешаванд (ниг. `constants.ts`);
 * ба сервер танҳо `include_archived` меравад, зеро он ҳаҷми ҷавобро иваз
 * мекунад.
 */
export function useWbsTree(projectId: string | null, includeArchived: boolean): WbsTreeState {
  const { api, available } = usePlanApi();
  const query = useConstructionQuery<WbsNode[]>(
    () => {
      const missing = requireApi(api);
      if (missing !== null) return missing;
      if (projectId === null || projectId === "") {
        return Promise.reject(new Error("project id is missing"));
      }
      const domain = api as ConstructionPlanApi;
      return collectPages<WbsNode>((page) =>
        domain.wbs.listForProject(projectId, {
          page,
          page_size: WBS_TREE_PAGE_SIZE,
          include_archived: includeArchived,
        })
      );
    },
    {
      enabled: available && projectId !== null && projectId !== "",
      deps: [projectId, includeArchived, available],
      keepPreviousData: true,
    }
  );
  return { ...query, available };
}

// --- ҷадвал ------------------------------------------------------------------

/**
 * Ҷадвали лоиҳа.
 *
 * 404 бо `reason: "schedule_missing"` ҲОЛАТИ ОДДӢ аст, на камбудӣ: ҷадвал
 * ҳанӯз сохта нашудааст. Саҳифа онро ҳамчун «холӣ + тугмаи сохтан» нишон
 * медиҳад, на ҳамчун хато — барои ҳамин `useScheduleMissing` ҷудо аст.
 */
export function useSchedule(projectId: string | null): ConstructionQueryState<ConstructionSchedule> {
  const { api, available } = usePlanApi();
  return useConstructionQuery<ConstructionSchedule>(
    () => {
      const missing = requireApi(api);
      if (missing !== null) return missing;
      if (projectId === null || projectId === "") {
        return Promise.reject(new Error("project id is missing"));
      }
      return (api as ConstructionPlanApi).schedule.get(projectId);
    },
    { enabled: available && projectId !== null && projectId !== "", deps: [projectId, available] }
  );
}

export function useScheduleEntries(
  projectId: string | null,
  enabled: boolean
): ConstructionQueryState<ScheduleEntry[]> {
  const { api, available } = usePlanApi();
  const active = available && enabled && projectId !== null && projectId !== "";
  return useConstructionQuery<ScheduleEntry[]>(
    () => {
      const missing = requireApi(api);
      if (missing !== null) return missing;
      const domain = api as ConstructionPlanApi;
      const id = projectId as string;
      return collectPages<ScheduleEntry>((page) =>
        domain.schedule.listEntries(id, { page, page_size: SCHEDULE_PAGE_SIZE })
      );
    },
    { enabled: active, deps: [projectId, enabled, available], keepPreviousData: true }
  );
}

/**
 * Critical path.
 *
 * Ин ҳисоби ГАРОН аст (тамоми граф), бинобар ин он ТАНҲО он гоҳ хонда мешавад,
 * ки ҷадвал воқеан вуҷуд дошта бошад — `enabled` маҳз ҳаминро мегӯяд.
 */
export function useCriticalPath(
  projectId: string | null,
  enabled: boolean
): ConstructionQueryState<CriticalPathResponse> {
  const { api, available } = usePlanApi();
  const active = available && enabled && projectId !== null && projectId !== "";
  return useConstructionQuery<CriticalPathResponse>(
    () => {
      const missing = requireApi(api);
      if (missing !== null) return missing;
      return (api as ConstructionPlanApi).schedule.criticalPath(projectId as string);
    },
    { enabled: active, deps: [projectId, enabled, available], keepPreviousData: true }
  );
}

export function useDependencies(
  projectId: string | null,
  enabled: boolean
): ConstructionQueryState<TaskDependency[]> {
  const { api, available } = usePlanApi();
  const active = available && enabled && projectId !== null && projectId !== "";
  return useConstructionQuery<TaskDependency[]>(
    () => {
      const missing = requireApi(api);
      if (missing !== null) return missing;
      const domain = api as ConstructionPlanApi;
      const id = projectId as string;
      return collectPages<TaskDependency>((page) =>
        domain.dependencies.list(id, { page, page_size: SCHEDULE_PAGE_SIZE })
      );
    },
    { enabled: active, deps: [projectId, enabled, available], keepPreviousData: true }
  );
}

export function useBaselines(
  projectId: string | null,
  enabled: boolean
): ConstructionQueryState<ScheduleBaseline[]> {
  const { api, available } = usePlanApi();
  const active = available && enabled && projectId !== null && projectId !== "";
  return useConstructionQuery<ScheduleBaseline[]>(
    () => {
      const missing = requireApi(api);
      if (missing !== null) return missing;
      const domain = api as ConstructionPlanApi;
      const id = projectId as string;
      return collectPages<ScheduleBaseline>((page) =>
        domain.baselines.list(id, { page, page_size: 50 })
      );
    },
    { enabled: active, deps: [projectId, enabled, available], keepPreviousData: true }
  );
}

/**
 * Муқоисаи baseline бо ҳолати ҷорӣ.
 *
 * ДИҚҚАТ: ин `POST` аст, на `GET` (`views_schedule` — `{"post": "compare"}`) —
 * ҳисоб тамоми дарахтро мехонад ва backend онро қасдан аз кэш берун гузоштааст.
 */
export function useBaselineCompare(
  projectId: string | null,
  baselineId: string
): ConstructionQueryState<BaselineCompareResponse> {
  const { api, available } = usePlanApi();
  const active = available && baselineId !== "" && projectId !== null && projectId !== "";
  return useConstructionQuery<BaselineCompareResponse>(
    () => {
      const missing = requireApi(api);
      if (missing !== null) return missing;
      return (api as ConstructionPlanApi).baselines.compare(projectId as string, baselineId);
    },
    { enabled: active, deps: [projectId, baselineId, available] }
  );
}

// --- marra -------------------------------------------------------------------

/** Филтрҳои marra СЕРВЕРӢ мебошанд (`filterset_fields = ["status", "is_critical"]`). */
export function useMilestoneList(
  projectId: string | null
): ConstructionListState<ConstructionMilestone, MilestoneFilterValues> {
  const { api, available } = usePlanApi();
  const fetchPage = useCallback(
    (params: MilestoneFilterValues & { page: number; page_size: number }) => {
      const missing = requireApi(api);
      if (missing !== null) return missing;
      const domain = api as ConstructionPlanApi;
      return domain.milestones.list(projectId as string, {
        page: params.page,
        page_size: params.page_size,
        // Қимати холӣ УМУМАН фиристода намешавад: `?status=` дар DRF филтри
        // «холӣ» месозад ва рӯйхат ҳамеша холӣ бармегашт.
        ...(params.status === "" ? {} : { status: params.status as never }),
        ...(params.is_critical === "" ? {} : { is_critical: params.is_critical === "true" }),
      });
    },
    [api, projectId]
  );

  return useConstructionList<ConstructionMilestone, MilestoneFilterValues>({
    defaults: MILESTONE_FILTER_DEFAULTS,
    fetch: fetchPage,
    enabled: available && projectId !== null && projectId !== "",
  });
}

// --- шаблонҳо ----------------------------------------------------------------

export function useTemplateList(): ConstructionListState<WbsTemplate, TemplateFilterValues> {
  const { api, available } = usePlanApi();
  const fetchPage = useCallback(
    (params: TemplateFilterValues & { page: number; page_size: number }) => {
      const missing = requireApi(api);
      if (missing !== null) return missing;
      const domain = api as ConstructionPlanApi;
      return domain.templates.list({
        page: params.page,
        page_size: params.page_size,
        ...(params.search === "" ? {} : { search: params.search }),
        ...(params.scope === "" ? {} : { scope: params.scope as never }),
        ...(params.is_active === "" ? {} : { is_active: params.is_active === "true" }),
      });
    },
    [api]
  );

  return useConstructionList<WbsTemplate, TemplateFilterValues>({
    defaults: TEMPLATE_FILTER_DEFAULTS,
    fetch: fetchPage,
    enabled: available,
  });
}

/** Шаблон бо ҳамаи гиреҳҳояш — барои пешнамоиши пеш аз татбиқ. */
export function useTemplateDetail(templateId: string | null): ConstructionQueryState<WbsTemplateDetail> {
  const { api, available } = usePlanApi();
  const active = available && templateId !== null && templateId !== "";
  return useConstructionQuery<WbsTemplateDetail>(
    () => {
      const missing = requireApi(api);
      if (missing !== null) return missing;
      return (api as ConstructionPlanApi).templates.get(templateId as string);
    },
    { enabled: active, deps: [templateId, available] }
  );
}

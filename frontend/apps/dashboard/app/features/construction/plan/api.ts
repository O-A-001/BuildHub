"use client";

// Дарзи (seam) API-и бахши нақша.
//
// *** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***
//
// Пакети `@buildhub/api-client` аллакай `createConstructionApi()`-ро дорад
// (`packages/api-client/src/construction/index.ts`), ВАЛЕ ду сатри реестр ҳанӯз
// нестанд ва онҳо ба ОРКЕСТРАТОР тааллуқ доранд:
//
//   packages/types/src/index.ts       ->  export * from "./construction";
//   packages/api-client/src/index.ts  ->  readonly construction: ConstructionApi;
//                                          + adapter дар constructor
//
// То он лаҳза `client.construction` дар типи `ApiClient` НЕСТ ва ҳар воридот аз
// `@buildhub/api-client` барои домени сохтмон typecheck-ро мешиканад (пакет
// `@buildhub/types`-ро барои `WbsNode` ва ғ. мепурсад ва ҷавоб намегирад).
//
// РОҲИ ҲАЛЛ: саҳифаҳо ба interface-и ТАНГи поён вобастаанд, на ба класс. Типҳо
// аз ҳамон файлҳои воқеии `packages/types/src/construction/*` гирифта мешаванд
// (роҳи амиқ, зеро barrel ҳанӯз онҳоро содир намекунад), бинобар ин ҳеҷ шакл
// такрор навишта намешавад — маҳз ҳамон камбудии Phase 4.5, ки дар он ҳар тараф
// fixture-и худро дошт.
//
// БАЪДИ САБТИ ОРКЕСТРАТОР: `resolvePlanApi` бетағйир кор мекунад (сохтори
// `ConstructionApi` ҳамин interface-ро мепӯшонад), ва воридоти амиқро ба
// `@buildhub/types` иваз кардан кофист.

import { useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import type { Paginated, UUID } from "@buildhub/types";
import type {
  BaselineCompareResponse,
  ConstructionListParams,
  ConstructionMilestone,
  ConstructionMilestoneFilters,
  ConstructionMilestoneWriteBody,
  ConstructionSchedule,
  ConstructionScheduleWriteBody,
  CriticalPathResponse,
  MilestoneStatusChangeBody,
  ProjectWbsFilters,
  ScheduleBaseline,
  ScheduleBaselineCaptureBody,
  ScheduleEntry,
  ScheduleEntryCreateBody,
  ScheduleEntryUpdateBody,
  ScheduleStatusChangeBody,
  TaskDependency,
  TaskDependencyCreateBody,
  WbsArchiveBody,
  WbsMoveBody,
  WbsNode,
  WbsNodeCreateBody,
  WbsNodeUpdateBody,
  WbsReorderBody,
  WbsStatusChangeBody,
  WbsTemplate,
  WbsTemplateApplyBody,
  WbsTemplateApplyResult,
  WbsTemplateDetail,
  WbsTemplateFilters,
} from "@buildhub/types/src/construction";

// --- interface-и танг --------------------------------------------------------
//
// Ҳар метод АЙНАН ҳамон имзоеро дорад, ки дар
// `packages/api-client/src/construction/{wbs,schedule}.ts` навишта шудааст.
// Тести `__tests__/contract.test.ts` ҳамон файлҳоро МЕХОНАД ва мавҷудияти ҳар
// метод ва роҳи онро месанҷад.

export interface PlanWbsApi {
  listForProject(projectId: UUID, params?: ProjectWbsFilters): Promise<Paginated<WbsNode>>;
  get(id: UUID): Promise<WbsNode>;
  create(projectId: UUID, body: WbsNodeCreateBody): Promise<WbsNode>;
  update(id: UUID, body: WbsNodeUpdateBody, expectedVersion: number): Promise<WbsNode>;
  move(id: UUID, body: WbsMoveBody, expectedVersion: number): Promise<WbsNode>;
  changeStatus(id: UUID, body: WbsStatusChangeBody, expectedVersion: number): Promise<WbsNode>;
  archive(id: UUID, body: WbsArchiveBody, expectedVersion: number): Promise<WbsNode>;
  reorder(projectId: UUID, body: WbsReorderBody): Promise<WbsNode[]>;
}

export interface PlanScheduleApi {
  get(projectId: UUID): Promise<ConstructionSchedule>;
  create(projectId: UUID, body: ConstructionScheduleWriteBody): Promise<ConstructionSchedule>;
  update(
    projectId: UUID,
    body: ConstructionScheduleWriteBody,
    expectedVersion: number
  ): Promise<ConstructionSchedule>;
  changeStatus(
    projectId: UUID,
    body: ScheduleStatusChangeBody,
    expectedVersion: number
  ): Promise<ConstructionSchedule>;
  criticalPath(projectId: UUID): Promise<CriticalPathResponse>;
  listEntries(
    projectId: UUID,
    params?: ConstructionListParams
  ): Promise<Paginated<ScheduleEntry>>;
  createEntry(projectId: UUID, body: ScheduleEntryCreateBody): Promise<ScheduleEntry>;
  updateEntry(
    projectId: UUID,
    entryId: UUID,
    body: ScheduleEntryUpdateBody,
    expectedVersion: number
  ): Promise<ScheduleEntry>;
  deleteEntry(projectId: UUID, entryId: UUID, expectedVersion: number): Promise<void>;
}

export interface PlanMilestonesApi {
  list(
    projectId: UUID,
    params?: ConstructionMilestoneFilters
  ): Promise<Paginated<ConstructionMilestone>>;
  create(projectId: UUID, body: ConstructionMilestoneWriteBody): Promise<ConstructionMilestone>;
  update(
    projectId: UUID,
    milestoneId: UUID,
    body: ConstructionMilestoneWriteBody,
    expectedVersion: number
  ): Promise<ConstructionMilestone>;
  changeStatus(
    projectId: UUID,
    milestoneId: UUID,
    body: MilestoneStatusChangeBody,
    expectedVersion: number
  ): Promise<ConstructionMilestone>;
  remove(projectId: UUID, milestoneId: UUID, expectedVersion: number): Promise<void>;
}

export interface PlanDependenciesApi {
  list(projectId: UUID, params?: ConstructionListParams): Promise<Paginated<TaskDependency>>;
  create(
    projectId: UUID,
    body: TaskDependencyCreateBody,
    expectedVersion: number
  ): Promise<TaskDependency>;
  remove(projectId: UUID, dependencyId: UUID, expectedVersion: number): Promise<void>;
}

export interface PlanBaselinesApi {
  list(projectId: UUID, params?: ConstructionListParams): Promise<Paginated<ScheduleBaseline>>;
  capture(
    projectId: UUID,
    body: ScheduleBaselineCaptureBody,
    expectedVersion: number
  ): Promise<ScheduleBaseline>;
  compare(projectId: UUID, baselineId: UUID): Promise<BaselineCompareResponse>;
}

export interface PlanTemplatesApi {
  list(params?: WbsTemplateFilters): Promise<Paginated<WbsTemplate>>;
  get(id: UUID): Promise<WbsTemplateDetail>;
  apply(id: UUID, body: WbsTemplateApplyBody): Promise<WbsTemplateApplyResult>;
}

/** Ҳамаи он чизе, ки саҳифаҳои нақша аз `client.construction` мехонанд. */
export interface ConstructionPlanApi {
  wbs: PlanWbsApi;
  schedule: PlanScheduleApi;
  milestones: PlanMilestonesApi;
  dependencies: PlanDependenciesApi;
  baselines: PlanBaselinesApi;
  templates: PlanTemplatesApi;
}

/**
 * Хатои «домен ҳанӯз ба `ApiClient` васл нашудааст».
 *
 * *** ЧАРО ХАТОИ ОШКОРО ВА НА `undefined`-и ХОМӮШ ***
 * Маҳз ҳамин ҳолат дар Phase 4.12 бо `publicContent` рух дод: майдон дар
 * constructor гум буд, `client.publicContent` `undefined` мемонд ва саҳифа
 * ҳатто як дархост намефиристод — бе ягон хато, бе ягон тести сурх. Ин ҷо
 * набудани домен ФАВРАН ба ҳолати хатои саҳифа табдил меёбад.
 */
export class ConstructionApiUnavailableError extends Error {
  constructor() {
    super(
      "client.construction сабт нашудааст: ба packages/api-client/src/index.ts " +
        "майдони `readonly construction: ConstructionApi` ва adapter-и он илова карда шавад."
    );
    this.name = "ConstructionApiUnavailableError";
  }
}

/** Шакли эҳтимолии `ApiClient` — то лаҳзаи сабти оркестратор майдон нест. */
type MaybeConstructionClient = { construction?: ConstructionPlanApi };

/**
 * `client.construction`-ро мебарорад ё хатои фаҳмо мепартояд.
 *
 * Функсия СОФ аст (бе hook), то тестҳо онро бе React санҷида тавонанд.
 */
export function resolvePlanApi(client: unknown): ConstructionPlanApi {
  const domain = (client as MaybeConstructionClient | null)?.construction;
  if (domain === undefined || domain === null) throw new ConstructionApiUnavailableError();
  return domain;
}

/** Ҳамон чиз, вале бе партофтан — барои гейти саҳифа. */
export function planApiOrNull(client: unknown): ConstructionPlanApi | null {
  const domain = (client as MaybeConstructionClient | null)?.construction;
  return domain ?? null;
}

/**
 * API-и нақша барои саҳифаи ҷорӣ.
 *
 * `available: false` маънои онро дорад, ки домен ҳанӯз васл нашудааст — саҳифа
 * ҳолати хатои фаҳмо нишон медиҳад, на экрани сафед.
 */
export interface PlanApiState {
  api: ConstructionPlanApi | null;
  available: boolean;
}

export function usePlanApi(): PlanApiState {
  const { client } = useAuth();
  return useMemo(() => {
    const api = planApiOrNull(client);
    return { api, available: api !== null };
  }, [client]);
}

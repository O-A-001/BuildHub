// Дарзи (seam) HTTP-и модули сохтмон.
//
// МУАММО: `ApiClient` як класси калон бо helper-ҳои PRIVATE аст
// (`getList`/`getOne`/`post`/`patch`/`remove`/`withVersion`). Агар ҳар домени
// сохтмон ба ҳамон класс метод илова кунад, як файл ба майдони бархӯрди чанд
// муаллиф табдил меёбад ва helper-ҳои private аз берун дастрас нестанд.
//
// ҲАЛ: домен-ҳо ба КЛАСС не, балки ба ҳамин interface-и танг вобастаанд.
// `ApiClient` дар constructor як adapter-и сабук месозад (arrow-ҳо `this`-ро
// нигоҳ медоранд) ва онро ба `createConstructionApi` медиҳад. Ҳамон нақшаи
// `crm/http.ts`-и Phase 3 — қасдан ЯК ХЕЛ, то хонанда ду модели зеҳнӣ
// нигоҳ надорад.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки домен-ҳои сохтмон лозим доранд.
 *
 * Рӯйхат қасдан МАҲДУД аст: сарлавҳаҳо, refresh ва parse-и envelope-и хато
 * кори `ApiClient` мемонанд ва домен-ҳо онҳоро намебинанд.
 *
 * `upload` ин ҷо НЕСТ (бар хилофи `CrmHttp`): дар Phase 5 ҳеҷ файл тавассути
 * `multipart` намеравад — ҳамааш presigned PUT аст, ки браузер онро мустақим
 * ба storage мефиристад.
 */
export interface ConstructionHttp {
  /** `GET`-и рӯйхати саҳифабандишуда. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `GET`-и як объект ё ҷавоби ғайрисаҳифабандӣ (detail, ҳисобот, рӯйхати хом). */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /**
   * `POST` — сохтан ё amali домен (`/move/`, `/approve/` ва ғ.).
   *
   * *** ЧАРО ПАРАМЕТРИ СЕЮМ (Phase 15) ***
   *
   * Дар `apps/construction/views_task.py` ҳар навишт бо `@_idempotent_write`
   * (яъне `@idempotent("construction_task_mutate", required=False)`) пӯшида
   * шудааст — ба истиснои ошкори `followers`/`unfollow`, ки дедупликатсияи
   * худро дар қабати service доранд. Ин маҳз барои навбати офлайни телефон
   * аст: дар объект шабака ноустувор буда, мизоҷ ҳамон дархостро дубора
   * мефиристад.
   *
   * Бе ин параметр калид ҳеҷ гоҳ ба `fetch` намерасид ва тамоми ҳимоя
   * хомӯшона беэътибор мемонд: сервер омода, мизоҷ калид дорад, вале он дар
   * байни роҳ гум мешуд. Ҳамон қарордоди `DocumentsHttp`/`IntegrationsHttp`.
   *
   * Ихтиёрӣ аст — ҳамаи даъватҳои мавҷуд бе тағйир кор мекунанд.
   */
  post<T>(path: string, body?: unknown, idempotencyKey?: string): Promise<T>;
  /**
   * `PATCH` — навсозии қисман. `PUT` дар backend қасдан вуҷуд надорад.
   *
   * `idempotencyKey` ҳамон сабаби `post`-ро дорад ва як сабаби ИЛОВАГӢ:
   * `PATCH`-и versioned такрорро бо 409 `stale_version` ҷавоб медиҳад, зеро
   * навишти якум `row_version`-ро сарф кардааст. Яъне бе калид корбар хатои
   * БАРДУРӮҒи конфликт мебинад, дар ҳоле ки кори ӯ аллакай сабт шудааст.
   */
  patch<T>(path: string, body: unknown, idempotencyKey?: string): Promise<T>;
  /**
   * `DELETE` бо БАДАН — ҷавоби 204.
   *
   * *** ЧАРО БАДАН ВА НА QUERY ***
   * Ҳар `destroy`-и Phase 5 (`schedule/entries/`, `milestones/`,
   * `dependencies/`, `calendars/`) `expected_version`-ро бо
   * `parse_expected_version(request.data)` мехонад — яъне аз БАДАНи дархост.
   * `request.query_params` умуман хонда намешавад, бинобар ин
   * `?expected_version=…` 400 `expected_version_required` медиҳад.
   *
   * ДИҚҚАТ БАРОИ ADAPTER-и `ApiClient`: `del` бояд баданро ВОҚЕАН фиристад.
   * Агар он ба `remove(path)`-и бебадан баста шавад, ҳар ҳазфи Phase 5
   * хомӯшона 400 мегирад ва ҳеҷ тести пакет инро намебинад.
   */
  del(path: string, body?: unknown): Promise<void>;
  /** Ба бадан `expected_version` илова мекунад (optimistic locking). */
  withVersion<T extends object>(
    body: T,
    expectedVersion: number
  ): T & { expected_version: number };
}

/**
 * Ҳамон корро мекунад, ки `ConstructionHttp.withVersion`, вале ҳамчун
 * функсияи озод — барои ҷойҳое, ки бадан пеш аз даъвати `http` сохта мешавад.
 */
export function versioned<T extends object>(
  body: T,
  expectedVersion: number
): T & { expected_version: number } {
  return { ...body, expected_version: expectedVersion };
}

/**
 * Реша-и ҳамаи роҳҳои модул. Роҳ НИСБӢ аст — `ApiClient` префикси `/api/v1`-ро
 * худаш дорад.
 */
export const CONSTRUCTION_ROOT = "/construction/";

/**
 * Роҳи лоиҳа-scoped: `/construction/projects/{id}/…`.
 *
 * *** ЧАРО ЁРИДИҲАНДА ВА НА САТРИ ХОМ ***
 * Дар `urls.py` сегменти `projects` СОБИТ аст ва ПЕШ аз router меистад. Агар
 * ҳар домен ин префиксро аз худ месохт, як хатои имло (`project/` ба ҷои
 * `projects/`) 404-и хомӯш медод — ҳамон камбудии `filter-options`-и Phase 4.
 */
export function projectPath(projectId: string, suffix: string): string {
  return `${CONSTRUCTION_ROOT}projects/${projectId}/${suffix}`;
}

// --- КОНВЕНСИЯИ ҲАР ФАЙЛИ ДОМЕН (ҳатмист — вайрон накунед) -------------------
//
//   import type { ConstructionTask, ConstructionTaskFilters, Paginated, UUID }
//     from "@buildhub/types";
//   import type { ConstructionHttp } from "./http";
//
//   const TASKS = "/construction/tasks/";
//
//   export function createConstructionTasksApi(http: ConstructionHttp) {
//     return {
//       list(params?: ConstructionTaskFilters): Promise<Paginated<ConstructionTaskListItem>> {
//         return http.getList<ConstructionTaskListItem>(TASKS, { ...params });
//       },
//       archive(id: UUID, body: TaskArchiveBody, expectedVersion: number): Promise<ConstructionTask> {
//         return http.post<ConstructionTask>(
//           `${TASKS}${id}/archive/`,
//           http.withVersion(body, expectedVersion)
//         );
//       },
//     };
//   }
//
// ҚОИДАҲО:
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар `@buildhub/types`
//   (`packages/types/src/construction/*`) ҳастанд; ин файлҳо ТАНҲО роҳ ва феъл
//   доранд;
// * роҳҳо НИСБӢ ҳастанд ва ҳар яке бо `/` тамом мешавад (Django `APPEND_SLASH`);
// * филтрро ҲАМЕША бо spread диҳед — `{ ...params }`, на `params`. Типҳои
//   филтр `type` мебошанд (на `interface`), вале spread ба ҳар ҳол типи
//   анонимӣ месозад, ки `QueryParams`-ро мегирад — бе он typecheck меафтад;
// * ҳар mutation-и объекти versioned бояд аз `http.withVersion` ё `versioned`
//   гузарад — бе `expected_version` backend 400 `expected_version_required` ва
//   бо версияи кӯҳна 409 `stale_version` бармегардонад;
// * гузаришҳои ҳолат ҳеҷ гоҳ дар frontend ҳисоб намешаванд — `allowed_transitions`
//   ва `allowed-actions/` манбаи ягона мебошанд.

// Дарзи (seam) HTTP-и модули таъминот — ҳамон нақшаи `construction/http.ts`.
//
// Домен-ҳо ба КЛАСС не, балки ба ҳамин interface-и танг вобастаанд.
// `ApiClient` дар constructor adapter-и сабук месозад (arrow-ҳо `this`-ро
// нигоҳ медоранд) ва онро ба `createProcurementApi` медиҳад.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки домен-ҳои таъминот лозим доранд.
 *
 * `upload` НЕСТ: файлҳои Phase 6 (ҳуҷҷати таъминкунанда, шартнома) аз
 * модули `files` бо presigned PUT мераванд — таъминот танҳо `FileObject`-и
 * тайёрро истинод мекунад.
 */
export interface ProcurementHttp {
  /** `GET`-и рӯйхати саҳифабандишуда. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `GET`-и як объект ё ҷавоби ғайрисаҳифабандӣ. */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /**
   * `POST` — сохтан ё amali домен (`/submit/`, `/approve/` ва ғ.).
   *
   * *** ЧАРО ПАРАМЕТРИ СЕЮМ ***
   *
   * Дар `apps/procurement` ҳар навишти муҳим бо `@idempotent(..., required=False)`
   * пӯшида шудааст — яъне сервер калидро аз рӯзи аввал қабул мекард. Вале то
   * ин ҷо имзо танҳо `(path, body)` буд ва адаптери `ApiClient` онро ба
   * `this.post` мебаст, ки сарлавҳаи иловагӣ намебарад: калид дар байни роҳ
   * ГУМ мешуд ва тамоми ҳимоя хомӯшона беэътибор мемонд. Исботи зинда — ду
   * POST-и айнан якхела ба `/purchase-requests/` ду ҳуҷҷати ҷудо доданд.
   *
   * Ихтиёрӣ аст — ҳамаи даъватҳои мавҷуд бе тағйир кор мекунанд. Ҳамон
   * қарордоди `ConstructionHttp.post`.
   */
  post<T>(path: string, body?: unknown, idempotencyKey?: string): Promise<T>;
  /** `PATCH` — навсозии қисман. `PUT` дар backend қасдан вуҷуд надорад. */
  patch<T>(path: string, body: unknown): Promise<T>;
  /**
   * `DELETE` бо БАДАН — ҷавоби 204.
   *
   * Ҳар `destroy`-и Phase 6 `expected_version`-ро аз БАДАНи дархост мехонад
   * (`InventoryViewSetMixin.get_expected_version`); `?expected_version=…`
   * дар query 400 `expected_version_required` медиҳад. Adapter-и `ApiClient`
   * бояд баданро ВОҚЕАН фиристад (`remove(path, body)`).
   */
  del(path: string, body?: unknown): Promise<void>;
  /** Ба бадан `expected_version` илова мекунад (optimistic locking). */
  withVersion<T extends object>(
    body: T,
    expectedVersion: number
  ): T & { expected_version: number };
}

/**
 * Реша-и ҳамаи роҳҳои модул. Префикси `procurement/` дар
 * `apps/common/api/urls_v1.py` гузошта шудааст; `ApiClient` префикси
 * `/api/v1`-ро худаш дорад.
 */
export const PROCUREMENT_ROOT = "/procurement/";

// --- КОНВЕНСИЯИ ҲАР ФАЙЛИ ДОМЕН (ҳамон қоидаҳои construction/http.ts) --------
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар
//   `packages/types/src/procurement/*` ҳастанд;
// * роҳҳо НИСБӢ ҳастанд ва бо `/` тамом мешаванд (Django `APPEND_SLASH`);
// * филтрро ҲАМЕША бо spread диҳед — `{ ...params }`;
// * ҳар mutation-и объекти versioned аз `http.withVersion` мегузарад;
// * гузаришҳои ҳолат ҳеҷ гоҳ дар frontend ҳисоб намешаванд.

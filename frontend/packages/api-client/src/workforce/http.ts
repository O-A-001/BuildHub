// Дарзи (seam) HTTP-и модули қувваи корӣ — ҳамон нақшаи `finance/http.ts`.
//
// Домен-ҳо ба КЛАСС не, балки ба ҳамин interface-и танг вобастаанд.
// `ApiClient` дар constructor adapter-и сабук месозад (arrow-ҳо `this`-ро
// нигоҳ медоранд) ва онро ба `createWorkforceApi` медиҳад.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки домен-ҳои workforce лозим доранд.
 *
 * `upload` НЕСТ: акси корманд, скани сертификат/ҳуҷҷат ва далели инструктаж
 * аз модули `files` бо presigned PUT мераванд — workforce танҳо
 * `FileObject`-и тайёрро истинод мекунад (`photo`/`document`/`file`/
 * `evidence: UUID`).
 */
export interface WorkforceHttp {
  /** `GET`-и рӯйхати саҳифабандишуда. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `GET`-и як объект ё ҷавоби ғайрисаҳифабандӣ (`roster/`, `presence/`…). */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `POST` — сохтан ё amali домен (`/activate/`, `/check-in/` ва ғ.). */
  post<T>(path: string, body?: unknown): Promise<T>;
  /** `PATCH` — навсозии қисман. `PUT` дар backend қасдан вуҷуд надорад. */
  patch<T>(path: string, body: unknown): Promise<T>;
  /**
   * `DELETE` бо БАДАН — ҷавоби 204.
   *
   * Ҳар `destroy`-и Phase 8 `expected_version`-ро аз БАДАНи дархост мехонад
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
 * Реша-и ҳамаи роҳҳои модул. Префикси `workforce/` дар
 * `apps/common/api/urls_v1.py` гузошта шудааст; `ApiClient` префикси
 * `/api/v1`-ро худаш дорад.
 */
export const WORKFORCE_ROOT = "/workforce/";

// --- КОНВЕНСИЯИ ҲАР ФАЙЛИ ДОМЕН (ҳамон қоидаҳои finance/http.ts) --------------
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар
//   `packages/types/src/workforce/*` ҳастанд;
// * роҳҳо НИСБӢ ҳастанд ва бо `/` тамом мешаванд (Django `APPEND_SLASH`);
// * филтрро ҲАМЕША бо spread диҳед — `{ ...params }`;
// * ҳар mutation-и объекти versioned аз `http.withVersion` мегузарад ва
//   `expectedVersion` дар имзои метод ҲАТМист (на ихтиёрӣ);
// * гузаришҳои ҳолат ҳеҷ гоҳ дар frontend ҳисоб намешаванд.

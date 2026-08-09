// Дарзи (seam) HTTP-и модули молия — ҳамон нақшаи `procurement/http.ts`.
//
// Домен-ҳо ба КЛАСС не, балки ба ҳамин interface-и танг вобастаанд.
// `ApiClient` дар constructor adapter-и сабук месозад (arrow-ҳо `this`-ро
// нигоҳ медоранд) ва онро ба `createFinanceApi` медиҳад.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки домен-ҳои молия лозим доранд.
 *
 * `upload` НЕСТ: скани ҳисобномаи коғазӣ (`InvoiceAttachment`) аз модули
 * `files` бо presigned PUT меравад — молия танҳо `FileObject`-и тайёрро
 * истинод мекунад (`file: UUID`).
 */
export interface FinanceHttp {
  /** `GET`-и рӯйхати саҳифабандишуда. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `GET`-и як объект ё ҷавоби ғайрисаҳифабандӣ (`summary/`, `tree/`, `compare/`). */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `POST` — сохтан ё amali домен (`/approve/`, `/post/`, `/apply/` ва ғ.). */
  post<T>(path: string, body?: unknown): Promise<T>;
  /** `PATCH` — навсозии қисман. `PUT` дар backend қасдан вуҷуд надорад. */
  patch<T>(path: string, body: unknown): Promise<T>;
  /**
   * `DELETE` бо БАДАН — ҷавоби 204.
   *
   * Ҳар `destroy`-и Phase 7 `expected_version`-ро аз БАДАНи дархост мехонад
   * (`InventoryViewSetMixin.get_expected_version`); `?expected_version=…`
   * дар query 400 `expected_version_required` медиҳад. Adapter-и `ApiClient`
   * бояд баданро ВОҚЕАН фиристад (`remove(path, body)`).
   *
   * `DELETE invoices/{id}/attachments/` ҳам бадан мехоҳад, вале аз навъи
   * дигар: `{ attachment: UUID }` (`InvoiceAttachmentRemoveSerializer`).
   */
  del(path: string, body?: unknown): Promise<void>;
  /** Ба бадан `expected_version` илова мекунад (optimistic locking). */
  withVersion<T extends object>(
    body: T,
    expectedVersion: number
  ): T & { expected_version: number };
}

/**
 * Реша-и ҳамаи роҳҳои модул. Префикси `finance/` дар
 * `apps/common/api/urls_v1.py` гузошта шудааст; `ApiClient` префикси
 * `/api/v1`-ро худаш дорад.
 */
export const FINANCE_ROOT = "/finance/";

// --- КОНВЕНСИЯИ ҲАР ФАЙЛИ ДОМЕН (ҳамон қоидаҳои procurement/http.ts) ---------
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар
//   `packages/types/src/finance/*` ҳастанд;
// * роҳҳо НИСБӢ ҳастанд ва бо `/` тамом мешаванд (Django `APPEND_SLASH`);
// * филтрро ҲАМЕША бо spread диҳед — `{ ...params }`;
// * ҳар mutation-и объекти versioned аз `http.withVersion` мегузарад ва
//   `expectedVersion` дар имзои метод ҲАТМист (на ихтиёрӣ) — вагарна
//   фаромӯшкунӣ ба 400-и вақти иҷро мубаддал мешуд, на ба хатои компилятсия;
// * гузаришҳои ҳолат ҳеҷ гоҳ дар frontend ҳисоб намешаванд.

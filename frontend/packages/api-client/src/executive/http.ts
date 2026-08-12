// Дарзи (seam) HTTP-и Маркази назорати роҳбарият — ҳамон нақшаи
// `customerPortal/http.ts` ва `workforce/http.ts`.
//
// Домен ба КЛАСС не, балки ба ҳамин interface-и ТАНГ вобаста аст. `ApiClient`
// дар constructor adapter-и сабук месозад (arrow-ҳо `this`-ро нигоҳ медоранд)
// ва онро ба `createExecutiveApi` медиҳад.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки домени роҳбарият лозим дорад.
 *
 * *** ЧАРО ИН ҶО `put` ҲАСТ, ҲОЛ ОН КИ ДОМЕНҲОИ ДИГАР ОНРО НАДОРАНД ***
 * Ду захираи Phase 10 ҚАСДАН `PUT` доранд, на `PATCH`:
 * * `preferences/` — сатри ЯГОНАИ корбар, ки ҳамеша пурра бознавишта мешавад
 *   (`ExecutivePreferenceView.put`);
 * * `projects/{id}/health-override/` — «як сатр ба як лоиҳа», ки бо ҳамон
 *   `PUT` ҳам сохта ва ҳам навсозӣ мешавад (`ProjectHealthOverrideView.update`).
 * Ҳарду `PATCH` НАДОРАНД: дархости `PATCH` ба онҳо 405 мегирад.
 *
 * *** ЧАРО `del` БАДАН МЕГИРАД ***
 * `InventoryViewSetMixin.get_expected_version` версияро аз
 * `request.data` мехонад (`parse_expected_version`), на аз query. Бе бадан
 * ҳар ҳазфи ҳадаф ё намуд хомӯшона 400 `expected_version_required` мегирифт.
 */
export interface ExecutiveHttp {
  /** `GET`-и рӯйхати саҳифабандишуда (`targets/`, `saved-views/`, `portfolios/`). */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `GET`-и ҷавоби ғайрисаҳифабандӣ (`dashboard/`, `projects/`, `kpis/values/`). */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body: unknown): Promise<T>;
  /** `PUT` — ниг. эзоҳи interface. */
  put<T>(path: string, body: unknown): Promise<T>;
  del(path: string, body?: unknown): Promise<void>;
  /** Ба бадан `expected_version` илова мекунад (қулфи оптимистӣ). */
  withVersion<T extends object>(
    body: T,
    expectedVersion: number
  ): T & { expected_version: number };
}

/**
 * Реша-и ҳамаи роҳҳои Марказ.
 *
 * Префикс `executive/` дар `apps/common/api/urls_v1.py` гузошта мешавад;
 * `ApiClient` префикси `/api/v1`-ро худаш дорад.
 */
export const EXECUTIVE_ROOT = "/executive/";

// --- КОНВЕНСИЯИ ФАЙЛҲОИ ИН ДОМЕН -------------------------------------------
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар
//   `packages/types/src/executive/*` ҳастанд;
// * ҳар роҳ НИСБӢ аст, аз `EXECUTIVE_ROOT` сар мешавад ва бо `/` тамом
//   мешавад (Django `APPEND_SLASH`) — тести contract инро месанҷад;
// * тартиби роҳҳои СОБИТ дар backend муҳим аст (`projects/compare/` пеш аз
//   `projects/{id}/`), вале мизоҷ ҳамеша роҳи ПУРРАро мефиристад ва ба он
//   тартиб вобаста нест;
// * ҳар mutation-и объекти versioned `expectedVersion`-и typed-ҲАТМӢ мегирад.

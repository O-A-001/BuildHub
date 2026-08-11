// Дарзи (seam) HTTP-и домени портал — ҳамон нақшаи `workforce/http.ts`.
//
// Домен ба КЛАСС не, балки ба ҳамин interface-и танг вобаста аст.
// `ApiClient` дар constructor adapter-и сабук месозад (arrow-ҳо `this`-ро
// нигоҳ медоранд) ва онро ба `createCustomerPortalApi` медиҳад.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки домени портал лозим дорад.
 *
 * *** ЧАРО `del`/`patch`/`withVersion` АКНУН ҲАСТАНД (тағйири W2) ***
 * Дар мавҷи W0 ин seam танҳо `get`/`post` дошт ва шарҳи он мегуфт «харидор
 * ҳеҷ сабтро таҳрир намекунад». Ин ҳоло ҳам рост аст — вале ҳамин домен
 * тарафи КОРМАНДРО низ дар бар мегирад (`/api/v1/customers/…`), ки маҳз
 * навиштан аст: `PATCH`, `DELETE` бо бадан ва `expected_version`. Ду seam
 * барои як пӯшаи домен сохтан маънои ду adapter дар `ApiClient` ва ду ҷои
 * фаромӯшкунӣ мебуд.
 *
 * Ҷудоӣ дар ҷои дурусташ меистад — на дар interface, балки дар РОҲ: ҳар
 * функсияи муштарӣ аз `PORTAL_ROOT` ва ҳар функсияи корманд аз `STAFF_ROOT`
 * сар мешавад, ва `__tests__/contract.test.ts` инро месанҷад.
 */
export interface CustomerPortalHttp {
  /** `GET`-и рӯйхати саҳифабандишуда (`properties/`, `customers/`). */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `GET`-и як объект (`me/`) ё ҷавоби ғайрисаҳифабандӣ. */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `POST` — амали auth (`auth/login/`) ё амали корманд (`invite/`). */
  post<T>(path: string, body?: unknown): Promise<T>;
  /** `PATCH` — навсозии қисман. `PUT` дар backend қасдан вуҷуд надорад. */
  patch<T>(path: string, body: unknown): Promise<T>;
  /**
   * `DELETE` бо БАДАН — ҷавоби 204.
   *
   * `CustomerViewSet.destroy` `expected_version`-ро аз БАДАНи дархост мехонад
   * (`get_expected_version` -> `parse_expected_version(request.data)`);
   * `?expected_version=…` дар query 400 `expected_version_required` медиҳад.
   */
  del(path: string, body?: unknown): Promise<void>;
  /** Ба бадан `expected_version` илова мекунад (optimistic locking). */
  withVersion<T extends object>(
    body: T,
    expectedVersion: number
  ): T & { expected_version: number };
}

/**
 * Реша-и роҳҳои МУШТАРӢ. Префикси `portal/` дар
 * `apps/common/api/urls_v1.py` гузошта мешавад; `ApiClient` префикси
 * `/api/v1`-ро худаш дорад.
 *
 * Ин реша ба `/auth/`-и КОРМАНДӢ ҳеҷ рабте надорад: сессияи харидор cookie-и
 * ҷудогонаи refresh дорад (`bh_portal_refresh`), бинобар ин вуруд ба портал
 * сессияи dashboard-и ҳамон браузерро намекушояд ва баръакс.
 */
export const PORTAL_ROOT = "/portal/";

/**
 * Реша-и роҳҳои КОРМАНД (`apps/portal/urls_staff.py` зери
 * `path("customers/", …)`).
 *
 * Ҳамон домен, вале сарҳади ДИГАР: ин ҷо RBAC-и `customers.*` кор мекунад,
 * на `IsCustomerMembership`. Портали муштарӣ ҳеҷ гоҳ ин решаро даъват
 * намекунад — `apps/customer-portal` танҳо `client.customerPortal.me` ва
 * `…​.properties`-ро мебинад.
 */
export const STAFF_ROOT = "/customers/";

// --- КОНВЕНСИЯИ ФАЙЛҲОИ ДОМЕНИ ПОРТАЛ --------------------------------------
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар
//   `packages/types/src/customerPortal/*` ҳастанд;
// * роҳҳо НИСБӢ ҳастанд ва бо `/` тамом мешаванд (Django `APPEND_SLASH`);
// * ҳар роҳ ҲАТМАН аз `PORTAL_ROOT` ё `STAFF_ROOT` сар мешавад — тести
//   contract инро месанҷад, то роҳи «беэҳтиётона» ба API-и бегона нарасад;
// * ҳар mutation-и объекти versioned аз `http.withVersion` мегузарад ва
//   `expectedVersion` дар имзои метод ҲАТМист (на ихтиёрӣ);
// * гузаришҳои ҳолат ҳеҷ гоҳ дар frontend ҳисоб намешаванд.

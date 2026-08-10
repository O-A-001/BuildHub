// Дарзи (seam) HTTP-и портали муштарӣ — ҳамон нақшаи `workforce/http.ts`.
//
// Домен ба КЛАСС не, балки ба ҳамин interface-и танг вобаста аст.
// `ApiClient` дар constructor adapter-и сабук месозад (arrow-ҳо `this`-ро
// нигоҳ медоранд) ва онро ба `createCustomerPortalApi` медиҳад.

import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки портал ҳоло лозим дорад.
 *
 * *** ЧАРО ТАНҲО `get`/`post` ***
 * Мавҷи ҷорӣ (W0) танҳо auth/me аст. `getList`/`patch`/`del`/`withVersion`
 * ҚАСДАН нестанд: харидор ҳеҷ сабтеро таҳрир ё ҳазф намекунад ва
 * `expected_version` барои ӯ маъно надорад. Вақте ки саҳифаҳои домен ояд,
 * ин interface бо `getList` васеъ мешавад — вале ҳеҷ гоҳ бо `del`.
 */
export interface CustomerPortalHttp {
  /** `GET`-и як объект (`me/`) ё ҷавоби ғайрисаҳифабандӣ. */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `POST` — амали auth (`auth/login/`, `auth/refresh/`, `auth/logout/`…). */
  post<T>(path: string, body?: unknown): Promise<T>;
}

/**
 * Реша-и ҳамаи роҳҳои портал. Префикси `portal/` дар
 * `apps/common/api/urls_v1.py` гузошта мешавад; `ApiClient` префикси
 * `/api/v1`-ро худаш дорад.
 *
 * Ин реша ба `/auth/`-и КОРМАНДӢ ҳеҷ рабте надорад: сессияи харидор cookie-и
 * ҷудогонаи refresh дорад (`bh_portal_refresh`), бинобар ин вуруд ба портал
 * сессияи dashboard-и ҳамон браузерро намекушояд ва баръакс.
 */
export const PORTAL_ROOT = "/portal/";

// --- КОНВЕНСИЯИ ФАЙЛҲОИ ДОМЕНИ ПОРТАЛ --------------------------------------
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар
//   `packages/types/src/customerPortal/*` ҳастанд;
// * роҳҳо НИСБӢ ҳастанд ва бо `/` тамом мешаванд (Django `APPEND_SLASH`);
// * ҳар роҳ ҲАТМАН аз `PORTAL_ROOT` сар мешавад — тести contract инро
//   месанҷад, то роҳи «беэҳтиётона» ба API-и кормандӣ нарасад;
// * гузаришҳои ҳолат ҳеҷ гоҳ дар frontend ҳисоб намешаванд.

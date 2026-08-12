// Дарзи (seam) HTTP-и ПЛАТФОРМАИ SaaS — ҳамон нақшаи `executive/http.ts`.
//
// Домен ба класси `ApiClient` вобаста НЕСТ: он танҳо ҳамин interface-и
// тангро мебинад. `ApiClient` дар constructor adapter-и сабук месозад
// (arrow-ҳо `this`-ро нигоҳ медоранд) ва онро ба `createSaasApi` медиҳад.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки платформаи SaaS лозим дорад.
 *
 * *** ЧАРО ҲАМ `get` ВА ҲАМ `getList` ***
 * ЯГОН endpoint-и ХУДИ Phase 11 саҳифабандӣ НАМЕШАВАД: `PlanCatalogView.get`
 * рӯйхати оддии `PlanSerializer(plans, many=True).data`-ро медиҳад,
 * `FeatureCatalogView` — объекти ду калида, боқӣ — як объект. Барои онҳо
 * `get` истифода мешавад; даъвати `getList` дар ҷои онҳо `data.results`-и
 * ҳамеша `undefined` медод ва каталог ХОЛӢ менамуд.
 *
 * `getList` танҳо барои ду захираи КӮҲНА лозим аст, ки бахши танзимот онҳоро
 * такрор истифода мебарад: `/memberships/` ва `/roles/`. Ҳарду тавассути
 * `DefaultRouter` мераванд ва саҳифабандии стандартии DRF-ро доранд.
 *
 * *** ЧАРО `postPublic` АЗ `post` ҶУДОСТ ***
 * `POST /api/v1/signup/` ду фарқи ҲАЁТӢ дорад:
 *
 * 1. Он БЕ auth кор мекунад. `SignupView.authentication_classes = []` —
 *    токени кӯҳнаи сарлавҳа умуман хонда намешавад. Бе роҳи ҷудо ҳар
 *    дархости signup аз `raw()`-и умумӣ мегузашт ва он дар 401 кӯшиши
 *    `refresh`-и худкор мекард: браузери меҳмон cookie надорад, refresh
 *    ноком мешавад ва ҷараёни бақайдгирӣ сессияи ҷориро НЕСТ мекард.
 * 2. Он `Idempotency-Key`-и ҲАТМӢ мегирад (`@idempotent("saas_signup")` бе
 *    `required=False`). Ҳеҷ метод-и муқаррарӣ сарлавҳаи иловагӣ намегирад.
 *
 * Аз ин рӯ seam маҳз ҳамин ду хосиятро дар ЯК метод ошкоро эълон мекунад.
 */
export interface SaasHttp {
  /** `GET`-и ҷавоби ғайрисаҳифабандӣ. */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `GET`-и рӯйхати саҳифабандишуда — танҳо `/memberships/` ва `/roles/`. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /**
   * `POST` бо сарлавҳаи ИХТИЁРИИ `Idempotency-Key`.
   *
   * Ду view-и домен `@idempotent` доранд: `signup` (ҳатмӣ, ниг. `postPublic`)
   * ва `subscriptions/change-plan/` (`scope="saas_change_plan"`). Дуюмӣ
   * дархости ПУЛ аст ва такрори шабакавии он бе калид ду амали молиявӣ
   * месохт, бинобар ин калид маҳз тавассути ҳамин параметр мегузарад.
   */
  post<T>(path: string, body?: unknown, idempotencyKey?: string): Promise<T>;
  patch<T>(path: string, body: unknown): Promise<T>;
  /**
   * `PUT` — ягона захираи домен, ки онро талаб мекунад: `billing/profile/`.
   *
   * `BillingProfileView` сатри ЯГОНАИ ширкатро идора мекунад ва `PATCH`
   * НАДОРАД: дархости `PATCH` 405 мегирад.
   */
  put<T>(path: string, body: unknown): Promise<T>;
  /**
   * `POST`-и сарҳади ОММАВӢ: БЕ `Authorization`, БЕ refresh-и худкор ва бо
   * сарлавҳаҳои иловагӣ (`Idempotency-Key`).
   */
  postPublic<T>(path: string, body: unknown, headers?: Record<string, string>): Promise<T>;
  /** `GET`-и сарҳади ОММАВӢ — каталоги план пеш аз ҳар логин. */
  getPublic<T>(path: string, params?: QueryParams): Promise<T>;
}

/**
 * Реша-и роҳҳои SaaS.
 *
 * *** ЧАРО ИН ҶО САТРИ ХОЛӢ АСТ, НА `"/saas/"` ***
 * Дар `apps/common/api/urls_v1.py` роҳҳои Phase 11 бо ЧОР префикси гуногун
 * сабт шудаанд ва ҳеҷ префикси ягонаи `saas/` вуҷуд НАДОРАД:
 *
 *   path("signup/",    include("apps.companies.urls_signup"))
 *   path("onboarding/", include("apps.companies.urls_onboarding"))
 *   path("",           include("apps.subscriptions.urls"))   # plans/, subscriptions/
 *
 * Гузоштани решаи сохта («/saas/») ҳар роҳро 404 мекард. Ба ҷои он ҳар
 * модули домен решаи ХУДРО эълон мекунад ва тести қарордод ҳар кадомро бо
 * `urls*.py`-и мувофиқ муқоиса менамояд.
 */
export const SAAS_ROOT = "";

/** `apps.subscriptions.urls` — каталоги ОММАВИИ планҳо. */
export const SAAS_PLANS_ROOT = `${SAAS_ROOT}/plans/`;

/** `apps.subscriptions.urls` — сарҳади ДОХИЛИИ обуна. */
export const SAAS_SUBSCRIPTIONS_ROOT = `${SAAS_ROOT}/subscriptions/`;

/** `apps.subscriptions.urls` — биллинги ПЛАТФОРМА (Phase 11.7–11.10). */
export const SAAS_BILLING_ROOT = `${SAAS_ROOT}/billing/`;

/**
 * `GET /api/v1/usage/` — роҳи САТҲИ БОЛО, на `subscriptions/usage/`.
 *
 * `apps/subscriptions/urls.py` онро маҳз ҳамчун `path("usage/", …)` эълон
 * мекунад ва префикси блок ХОЛӢ аст. Тахмини «мантиқан он бояд дар
 * `subscriptions/` бошад» ҳар дархостро 404 мекард.
 */
export const SAAS_USAGE_ROOT = `${SAAS_ROOT}/usage/`;

/**
 * `GET /api/v1/usage/history/` — таърихи метрика (Phase 11.32).
 *
 * Дар `urls.py` он ҲАТМАН ПЕШ аз `usage/` эълон мешавад, вагарна роҳи
 * кӯтоҳтар онро мепӯшонд (Django аввалин мутобиқатро мегирад). Дар мизоҷ ин
 * аҳамият надорад, вале реша ошкоро сабт мешавад, то тести қарордод ҳарду
 * тарафро бо ҳам муқоиса кунад.
 */
export const SAAS_USAGE_HISTORY_ROOT = `${SAAS_USAGE_ROOT}history/`;

/** `apps.companies.urls_signup` — сарҳади ОММАВИИ бақайдгирӣ. */
export const SAAS_SIGNUP_ROOT = `${SAAS_ROOT}/signup/`;

/** `apps.companies.urls_onboarding` — сарҳади ДОХИЛИИ онбординг. */
export const SAAS_ONBOARDING_ROOT = `${SAAS_ROOT}/onboarding/`;

// --- захираҳои КӮҲНА, ки бахши танзимот такрор истифода мебарад -------------
// Ин се реша ба Phase 11 тааллуқ надоранд, вале ЯГОНА истеъмолкунандаи онҳо
// дар UI бахши `/settings/company/**` аст (ниг. `./company.ts`).

/** `apps.companies.urls` — профили ширкати ҷорӣ. */
export const SAAS_COMPANY_ROOT = `${SAAS_ROOT}/companies/`;

/** `apps.memberships.urls` — аъзоён ва даъватномаҳо. */
export const SAAS_MEMBERSHIPS_ROOT = `${SAAS_ROOT}/memberships/`;
export const SAAS_INVITATIONS_ROOT = `${SAAS_ROOT}/invitations/`;

/** `apps.permissions.urls` — каталоги нақшҳо. */
export const SAAS_ROLES_ROOT = `${SAAS_ROOT}/roles/`;

/** Сарлавҳаи идемпотентӣ — ҳамон номе, ки `apps/common/idempotency.py` мехонад. */
export const IDEMPOTENCY_HEADER = "Idempotency-Key";

// --- КОНВЕНСИЯИ ФАЙЛҲОИ ИН ДОМЕН -------------------------------------------
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар
//   `packages/types/src/saas/*` ҳастанд;
// * ҳар роҳ бо `/` тамом мешавад (Django `APPEND_SLASH`) — тести contract
//   инро месанҷад;
// * ҳеҷ mutation-и ин домен `expected_version` НАМЕГИРАД: ягон модели Phase 11
//   `row_version` надорад (`Subscription`/`CompanyOnboarding` версия
//   намедиҳанд), бинобар ин `withVersion` дар seam умуман нест — гузоштани он
//   ба ҳар даъват майдони бегона илова мекард ва serializer-и DRF онро
//   хомӯшона мепартофт.

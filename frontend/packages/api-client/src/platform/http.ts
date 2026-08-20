// Дарзи (seam) HTTP-и КОНСОЛИ ПЛАТФОРМА — ҳамон нақшаи `executive/http.ts`.
//
// Домен ба класси `ApiClient` вобаста НЕСТ: он танҳо ҳамин interface-и тангро
// мебинад. `ApiClient` дар constructor adapter-и сабук месозад (arrow-ҳо
// `this`-ро нигоҳ медоранд) ва онро ба `createPlatformApi` медиҳад.

import type { Paginated, PlatformRefreshResult } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки консоли платформа лозим дорад.
 *
 * *** ЧАРО ИН СЕАМ ҲАНӮЗ ҲАМ АЗ ҲАМАИ СЕАМҲОИ ДИГАР КӮТОҲТАР АСТ ***
 * Дар ин домен `put` ва `withVersion` УМУМАН нестанд:
 *
 * * ҳеҷ view-и `apps/platform_admin/urls.py` метод-и `PUT` надорад;
 * * ҳеҷ модели домен `row_version` надорад (`PlatformMembership`,
 *   `SupportSession`, `CompanySuspension` ва `Plan` аз
 *   `UUIDModel + TimeStampedModel` мерос мегиранд), бинобар ин
 *   `expected_version` дар ҳеҷ бадан лозим нест. Гузоштани `withVersion` ба
 *   ҳар даъват майдони бегона илова мекард ва serializer-и DRF онро
 *   хомӯшона мепартофт — дурӯғи қарордод.
 *
 * *** ЧАРО `patch` ИЛОВА ШУД (мавҷи биллинги платформа) ***
 * `PlatformPlanDetailView.patch` ЯГОНА методи навсозии қисмани ин апп аст
 * (`PATCH /platform/plans/{id}/`). То пайдо шудани каталоги планҳо чунин
 * метод набуд ва сеам онро ошкоро эълон намекард. Ҳоло он ҲАСТ ва маҳз як
 * роҳро хизмат мекунад — ҳар истеъмолкунандаи дигар бояд ҳамин ҷо тавзеҳ
 * гирад.
 *
 * `del` бадани ИХТИЁРӢ мегирад: `PlatformMemberDetailView.delete`
 * `request.data.get("reason", …)`-ро мехонад, яъне сабаб дар БАДАН меравад,
 * на дар query.
 *
 * *** ЧАРО `post` АРГУМЕНТИ СЕЮМ ГИРИФТ (Phase 17.2) ***
 * Ду сарҳади нави биллинг бо `@idempotent(..., required=False)` пӯшида
 * шудаанд (`POST invoices/`, `POST payments/`). Барои дархости ПУЛ ин на
 * ороиш аст: такрори ШАБАКАВИИ як варақаи бонкӣ бе калид ду сатри пардохти
 * ҷудо месохт. Калид ИХТИЁРист (сервер онро талаб намекунад), вале мизоҷ
 * онро ҳамеша мефиристад — ва маҳз аз ин рӯ он ба ҳамон методи `post`
 * илова шуд, на ба методи дуюми параллел.
 */
export interface PlatformHttp {
  /** `GET`-и ҷавоби ғайрисаҳифабандӣ (танҳо `dashboard/` ва тафсилоти ширкат). */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `GET`-и рӯйхати саҳифабандишуда — `DefaultPageNumberPagination`. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `POST` бо сарлавҳаи ИХТИЁРИИ `Idempotency-Key`. */
  post<T>(path: string, body?: unknown, idempotencyKey?: string): Promise<T>;
  /** `PATCH` — ТАНҲО `plans/{id}/` (ниг. docstring-и болоӣ). */
  patch<T>(path: string, body?: unknown): Promise<T>;
  /** `DELETE` бо бадани ихтиёрӣ (сабаби бекоркунӣ). */
  del(path: string, body?: unknown): Promise<void>;
  /**
   * `POST`-и сарҳади ОММАВӢ — БЕ `Authorization` ва БЕ refresh-и худкор.
   *
   * ЯГОНА истеъмолкунанда `auth/login/` аст
   * (`authentication_classes = []`). Бе роҳи ҷудо дархости вуруд аз `raw()`-и
   * умумӣ мегузашт ва он дар 401 занҷири refresh-ро оғоз мекард: вуруди
   * НОКОМ ба консол сессияи КОРМАНДИИ ҳамон браузерро вайрон мекард — маҳз
   * ҳамон бархӯрде, ки ин мавҷ мебандад.
   */
  postPublic<T>(path: string, body: unknown): Promise<T>;
  /**
   * Гардиши сессия аз cookie-и `bh_platform_refresh`.
   *
   * *** ЧАРО ИН МЕТОДИ ҶУДО, НА `postPublic("auth/refresh/")` ***
   * Refresh-и платформа ду чизи иловагӣ мехоҳад, ки `postPublic` онҳоро
   * НАМЕдиҳад: сарлавҳаи `X-CSRF-Token` (double-submit; сервер бе он 403
   * медиҳад) ва ҳамон роҳи `refreshPath`-и `ApiClient`, ки 401-и ХУДКОР низ
   * онро истифода мебарад. Ду имплементатсия ду роҳро месохт — ва як рӯз
   * яктояш ба `/auth/refresh/`-и кормандӣ бармегашт.
   */
  refreshSession(): Promise<PlatformRefreshResult>;
}

/**
 * Решаи ҲАМАИ роҳҳои консол.
 *
 * *** ЧАРО ЯК РЕША, БАР ХИЛОФИ `saas` ***
 * `apps/common/api/urls_v1.py` барои ин апп ЯК сатр дорад:
 *
 *     path("platform/", include("apps.platform_admin.urls"))
 *
 * ва ҳамаи роҳҳо — ҳам домен, ҳам сарҳади `auth/` — дар дохили он мезиянд.
 * Ин фарқи муҳим аз домени `saas` аст, ки чор префикси пароканда дорад ва
 * решаи ХОЛӢ гирифт.
 *
 * *** ДИҚҚАТ: `/platform/` -и BACKEND ≠ `/platform/` -и FRONTEND ***
 * `basePath`-и апп-и `super-admin` низ `/platform` аст, вале он ба саҳифаҳои
 * браузер дахл дорад (`http://host/platform/dashboard`), дар ҳоле ки ин реша
 * зери `/api/v1/` меистад (`http://host/api/v1/platform/dashboard/`). Дар
 * nginx ҳарду бо ду `location`-и ҷудо ҳал мешаванд ва бархӯрд надоранд —
 * `location /api/` префикси комилан дигар дорад.
 */
export const PLATFORM_ROOT = "/platform/";

/**
 * `/api/v1/platform/auth/…` — сарҳади сессияи ХУДИ консол (11.W4-A).
 *
 * *** ЧАРО МАҲЗ ИН САТР ***
 * Ҳамин роҳ дар backend роҳи cookie-и `bh_platform_refresh` низ ҳаст
 * (`PLATFORM_REFRESH_COOKIE_PATH = "/api/v1/platform/auth/"`). Браузер
 * cookie-ро ТАНҲО ба ин зерроҳ мефиристад, бинобар ин ҳар кӯчонидани роҳ
 * дар мизоҷ ё дар сервер сессияро хомӯшона мешиканад — тести қарордод ҳарду
 * тарафро мебандад.
 */
export const PLATFORM_AUTH_ROOT = `${PLATFORM_ROOT}auth/`;

/** `GET /api/v1/platform/me/` — корбар, нақш ва иҷозатҳо дар ЯК ҷавоб. */
export const PLATFORM_ME_ROOT = `${PLATFORM_ROOT}me/`;

/** `GET /api/v1/platform/dashboard/` — `platform.access`. */
export const PLATFORM_DASHBOARD_ROOT = `${PLATFORM_ROOT}dashboard/`;

/** `GET /api/v1/platform/companies/…` — `platform.company_view`. */
export const PLATFORM_COMPANIES_ROOT = `${PLATFORM_ROOT}companies/`;

/** `GET|POST|DELETE /api/v1/platform/members/…` — `platform.company_manage`. */
export const PLATFORM_MEMBERS_ROOT = `${PLATFORM_ROOT}members/`;

/** `GET /api/v1/platform/audit/` — `platform.audit_view`. */
export const PLATFORM_AUDIT_ROOT = `${PLATFORM_ROOT}audit/`;
/** `GET /api/v1/platform/audit/actions/` — ҳамон дарвозаи `platform.audit_view`. */
export const PLATFORM_AUDIT_ACTIONS = `${PLATFORM_ROOT}audit/actions/`;

/** `GET|POST /api/v1/platform/support-sessions/…` — `platform.impersonate`. */
export const PLATFORM_SUPPORT_SESSIONS_ROOT = `${PLATFORM_ROOT}support-sessions/`;

/**
 * `GET|POST|PATCH /api/v1/platform/plans/…` — каталоги планҳо (11.18).
 *
 * *** ХОНИШ ДУ КОДРО ҚАБУЛ МЕКУНАД ***
 * `_PlanBaseView.get_required_platform_permission` барои `GET` ё
 * `platform.plan_manage`, ё `platform.company_view`-ро мепазирад (оператори
 * дастгирӣ бояд бифаҳмад, ки плани муштарӣ чӣ дар бар мегирад), вале ҳар
 * навиштан `platform.plan_manage`-и қатъӣ мехоҳад. Ин ягона истиснои апп
 * аст ва меню маҳз ҳамин фарқро такрор мекунад.
 */
export const PLATFORM_PLANS_ROOT = `${PLATFORM_ROOT}plans/`;

/**
 * `GET|POST /api/v1/platform/subscriptions/…` — `platform.billing_manage`.
 *
 * Аз Phase 17.2 се амали навишт дорад: `change-plan/`, `cancel/`,
 * `reactivate/`. Ҳар се `services_billing_ops`-ро даъват мекунанд, ки худаш
 * ба `apps/subscriptions/services_subscription` меравад — мантиқи молиявӣ ЯК
 * ҷо мемонад.
 */
export const PLATFORM_SUBSCRIPTIONS_ROOT = `${PLATFORM_ROOT}subscriptions/`;

/** `GET|POST /api/v1/platform/invoices/…` — `platform.billing_manage`. */
export const PLATFORM_INVOICES_ROOT = `${PLATFORM_ROOT}invoices/`;

/** `GET|POST /api/v1/platform/payments/` — `platform.billing_manage`. */
export const PLATFORM_PAYMENTS_ROOT = `${PLATFORM_ROOT}payments/`;

/**
 * `/api/v1/platform/operations/…` — ХОНИШ бо `platform.operations_view`
 * (Phase 17.6), вале `task-failures/{id}/resolve/` бо коди ҶУДОи
 * `platform.operations_manage` (`billing` онро НАДОРАД).
 *
 * Реша, на роҳи пурра: панҷ зерроҳ дорад (`""`, `attention/`, `health/`,
 * `webhook-deliveries/`, `notification-deliveries/`, `task-failures/`) ва
 * ҳамаашон дар як дарвоза мезиянд.
 *
 * ДИҚҚАТ: худи `PLATFORM_OPERATIONS_ROOT` роҳи КОРӢ аст —
 * `GET /platform/operations/` ҷамъбастро медиҳад.
 */
export const PLATFORM_OPERATIONS_ROOT = `${PLATFORM_ROOT}operations/`;

/**
 * `GET /api/v1/platform/analytics/` — `platform.usage_view`.
 *
 * Роҳи ПУРРА, на реша: `analytics/` дар backend ҳеҷ зерроҳ надорад ва эълони
 * реша ба даъваткунанда ваъдаи зерроҳҳои набуда медод.
 */
export const PLATFORM_ANALYTICS_ROOT = `${PLATFORM_ROOT}analytics/`;

/**
 * `GET /api/v1/platform/billing/summary/` — §21, `platform.billing_manage`.
 *
 * Роҳи ПУРРА аст, на реша: дар backend `billing/summary/` ягона роҳи зери
 * префикси `billing/` мебошад ва ҳеҷ `billing/<...>`-и дигар вуҷуд надорад.
 * Эълони решаи `billing/` ба даъваткунанда ваъдаи зерроҳҳои набуда медод.
 */
export const PLATFORM_BILLING_SUMMARY_ROOT = `${PLATFORM_ROOT}billing/summary/`;

/**
 * Сегментҳои амали `POST` дар ин домен.
 *
 * Рӯйхат ОШКОР аст, то тести қарордод онро бо `actionSegments`-и худи
 * `urls.py` муқоиса кунад: сегменти нави backend, ки мизоҷ намедонад, дар
 * гейт намоён мешавад.
 *
 * `archive` ягона роҳи ХОРИҶКУНИИ план аст (`DELETE` дар router умуман вуҷуд
 * надорад — 405 меояд, на 404), `reorder` тартиби намоиши каталогро иваз
 * мекунад ва дар `urls.py` ҲАТМАН пеш аз `plans/<uuid:plan_id>/` меистад,
 * вагарна сатри `reorder` ҳамчун ID хонда мешуд.
 *
 * *** ПАНҶ АМАЛИ НАВИ Phase 17 ***
 * `change-plan`, `cancel`, `issue`, `void` (биллинг, 17.2) ва `resolve`
 * (нокомии вазифа, 17.6). `reactivate` дар рӯйхат аллакай буд — ҳоло ДУ
 * захира онро доранд (ширкат ва обуна) ва ин бархӯрд нест: сегмент ҳамон
 * маъноро дорад ва роҳҳо префикси гуногун доранд.
 *
 * `mark-paid` ҚАСДАН НЕСТ: ҳисобнома тавассути сабти ПАРДОХТ пардохта
 * мешавад, на бо байрақи дастӣ.
 *
 * *** СЕ АМАЛИ P0-2 ***
 * `confirm`, `reject`, `refund` — қарори ОПЕРАТОР дар бораи эъломияи
 * пардохти муштарӣ. `services_billing` ҳар се сервисро аз аввал дошт ва
 * docstring-и он ошкоро менавишт, ки сарҳади онҳо ба `platform_admin`
 * тааллуқ дорад — вале он ҷо сохта нашуда буд ва `confirm` 404 медод. Дар
 * якҷоягӣ бо занҷири dunning ин маънои онро дошт, ки муштарӣ метавонист
 * БОЗДОШТА шавад, гарчанде пулаш ба бонк расида буд.
 *
 * ДИҚҚАТ: ҳеҷ шарҳи ДОХИЛӢ дар литерали массив набошад — `tsConstArray`-и
 * тести қарордод бо `split(",")` кор мекунад ва матни шарҳро ҳамчун унсур
 * мехонад.
 */
export const PLATFORM_ACTIONS = [
  "suspend",
  "reactivate",
  "end",
  "archive",
  "reorder",
  "change-plan",
  "cancel",
  "issue",
  "void",
  "resolve",
  "confirm",
  "reject",
  "refund",
] as const;

export type PlatformAction = (typeof PLATFORM_ACTIONS)[number];

// --- КОНВЕНСИЯИ ФАЙЛҲОИ ИН ДОМЕН -------------------------------------------
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар
//   `packages/types/src/platform/*` ҳастанд;
// * ҳар роҳ бо `/` тамом мешавад (Django `APPEND_SLASH`) — тести contract
//   инро месанҷад;
// * ҳеҷ метод-и ин домен `X-Company-ID` намефиристад: консол tenant надорад
//   ва `ApiClient`-и он бе `companyId` сохта мешавад (ниг.
//   `apps/super-admin/app/auth.tsx`).

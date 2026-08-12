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
 * *** ЧАРО ИН СЕАМ АЗ ҲАМАИ СЕАМҲОИ ДИГАР КӮТОҲТАР АСТ ***
 * Дар ин домен `patch`, `put` ва `withVersion` УМУМАН нестанд:
 *
 * * ҳеҷ view-и `apps/platform_admin/urls.py` метод-и `PATCH`/`PUT` надорад —
 *   ҳамаи роҳҳо ҳамагӣ `GET`, `POST` ва як `DELETE` доранд;
 * * ҳеҷ модели домен `row_version` надорад (`PlatformMembership`,
 *   `SupportSession` ва `CompanySuspension` аз `UUIDModel + TimeStampedModel`
 *   мерос мегиранд), бинобар ин `expected_version` дар ҳеҷ бадан лозим нест.
 *   Гузоштани `withVersion` ба ҳар даъват майдони бегона илова мекард ва
 *   serializer-и DRF онро хомӯшона мепартофт — дурӯғи қарордод.
 *
 * `del` бадани ИХТИЁРӢ мегирад: `PlatformMemberDetailView.delete`
 * `request.data.get("reason", …)`-ро мехонад, яъне сабаб дар БАДАН меравад,
 * на дар query.
 */
export interface PlatformHttp {
  /** `GET`-и ҷавоби ғайрисаҳифабандӣ (танҳо `dashboard/` ва тафсилоти ширкат). */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `GET`-и рӯйхати саҳифабандишуда — `DefaultPageNumberPagination`. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  post<T>(path: string, body?: unknown): Promise<T>;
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

/** `GET|POST /api/v1/platform/support-sessions/…` — `platform.impersonate`. */
export const PLATFORM_SUPPORT_SESSIONS_ROOT = `${PLATFORM_ROOT}support-sessions/`;

/**
 * Сегментҳои амали `POST` дар ин домен.
 *
 * Рӯйхат ОШКОР аст, то тести қарордод онро бо `actionSegments`-и худи
 * `urls.py` муқоиса кунад: сегменти нави backend, ки мизоҷ намедонад, дар
 * гейт намоён мешавад.
 */
export const PLATFORM_ACTIONS = ["suspend", "reactivate", "end"] as const;

export type PlatformAction = (typeof PLATFORM_ACTIONS)[number];

// --- КОНВЕНСИЯИ ФАЙЛҲОИ ИН ДОМЕН -------------------------------------------
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар
//   `packages/types/src/platform/*` ҳастанд;
// * ҳар роҳ бо `/` тамом мешавад (Django `APPEND_SLASH`) — тести contract
//   инро месанҷад;
// * ҳеҷ метод-и ин домен `X-Company-ID` намефиристад: консол tenant надорад
//   ва `ApiClient`-и он бе `companyId` сохта мешавад (ниг.
//   `apps/super-admin/app/auth.tsx`).

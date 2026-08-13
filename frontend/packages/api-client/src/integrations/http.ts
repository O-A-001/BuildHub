// Дарзи (seam) HTTP-и МАРКАЗИ ИНТЕГРАТСИЯ — ҳамон нақшаи `saas/http.ts`.
//
// Домен ба класси `ApiClient` вобаста НЕСТ: он танҳо ҳамин interface-и тангро
// мебинад. `ApiClient` дар constructor adapter-и сабук месозад (arrow-ҳо
// `this`-ро нигоҳ медоранд) ва онро ба `createIntegrationsApi` медиҳад.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки маркази интегратсия лозим дорад.
 *
 * *** ЧАРО ҲАМ `get` ВА ҲАМ `getList` ***
 * Ду каталог (`scopes/`, `events/`) массиви ОДДӢ бармегардонанд —
 * `ApiScopeCatalogView`/`WebhookEventCatalogView` `APIView`-и соданд ва
 * пагинатсия надоранд. Даъвати `getList` дар ҷои онҳо `data.results`-и ҳамеша
 * `undefined` медод ва каталог ХОЛӢ менамуд. Боқӣ (`api-keys/`, `webhooks/`,
 * `deliveries/`) аз `DefaultRouter` мегузаранд ва пагинатсияи стандартии DRF
 * доранд.
 *
 * *** ЧАРО `post` КАЛИДИ ИДЕМПОТЕНТӢ МЕГИРАД ***
 * `POST /api-keys/` ва `POST /webhooks/` бо `@idempotent(...)` пӯшидаанд ва
 * дар онҳо `required=True` аст — яъне БЕ сарлавҳа дархост `400
 * idempotency_key_missing` мегирад. Ин на ороиш аст: такрори шабакавии
 * дархости сохтан як эътимодномаи ДУЮМи доимӣ месохт, ки касе онро надидааст
 * ва ҳеҷ гоҳ бекор намекунад.
 *
 * *** ЧАРО `del` БЕ БАДАН АСТ ***
 * `WebhookEndpointViewSet.destroy` `expected_version`-ро НАМЕХОНАД: ҳазф
 * soft-delete аст ва навбати нотамомро мепартояд (`services.delete_endpoint`).
 * Гузоштани бадан ба он майдони бегона илова мекард.
 */
export interface IntegrationsHttp {
  /** `GET`-и ҷавоби ғайрисаҳифабандӣ — танҳо ду каталог. */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `GET`-и рӯйхати саҳифабандишуда. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `POST` бо сарлавҳаи `Idempotency-Key` (барои ду роҳи сохтан ҲАТМӢ). */
  post<T>(path: string, body?: unknown, idempotencyKey?: string): Promise<T>;
  patch<T>(path: string, body: unknown): Promise<T>;
  del(path: string): Promise<void>;
}

/**
 * Решаи ЯГОНАи домен — `apps/common/api/urls_v1.py` ҳамаи роҳҳои Phase 12-ро
 * зери як префикс мегузорад (`apps.integrations.urls`).
 *
 * Ин аз Phase 11 фарқ мекунад, ки чор решаи пароканда дошт: он ҷо ҳеҷ апп-и
 * ягона набуд, ин ҷо як апп ҳаст.
 */
export const INTEGRATIONS_ROOT = "/integrations/";

/**
 * `GET /api/v1/integrations/overview/` — ҷамъбасти саҳифаи асосӣ.
 *
 * Иҷозати он `integration.view`-и ПАСТ аст (на `manage_*`): ҷавоб танҳо
 * РАҚАМҲО ва номи объектҳо дорад, ҳеҷ сирр ва ҳеҷ суроға. Ҳамаи 8 пурсиш дар
 * backend `aggregate`-анд, бинобар ин шумораи онҳо аз шумораи endpoint вобаста
 * нест.
 */
export const INTEGRATIONS_OVERVIEW_ROOT = `${INTEGRATIONS_ROOT}overview/`;

/**
 * `GET /api/v1/integrations/providers/` — каталоги provider-ҳо.
 *
 * Каталог СОБИТ аст (ҳеҷ пурсиши база) ва сирр надорад, вале ҳамоно auth
 * талаб мекунад — ҳамон қарори `scopes/` ва `events/`.
 */
export const INTEGRATIONS_PROVIDERS_ROOT = `${INTEGRATIONS_ROOT}providers/`;

/**
 * `/api/v1/integrations/connections/` — пайвандҳои ширкат.
 *
 * ХОНИШ `integration.view` мегирад, НАВИШТАН `integration.manage`: дидани
 * «чанд интегратсия ҳаст ва оё онҳо зиндаанд» ҳеҷ дари навро намекушояд, вале
 * сохтан/тағйир додани пайванд қарори танзимотист.
 */
export const INTEGRATIONS_CONNECTIONS_ROOT = `${INTEGRATIONS_ROOT}connections/`;

/** `GET /api/v1/integrations/scopes/` — каталоги доираҳо (`integration.view`). */
export const INTEGRATIONS_SCOPES_ROOT = `${INTEGRATIONS_ROOT}scopes/`;

/** `GET /api/v1/integrations/events/` — каталоги 136 рӯйдод (`integration.view`). */
export const INTEGRATIONS_EVENTS_ROOT = `${INTEGRATIONS_ROOT}events/`;

/** `/api/v1/integrations/api-keys/` — `integration.manage_api_keys`. */
export const INTEGRATIONS_API_KEYS_ROOT = `${INTEGRATIONS_ROOT}api-keys/`;

/** `/api/v1/integrations/webhooks/` — `integration.manage_webhooks`. */
export const INTEGRATIONS_WEBHOOKS_ROOT = `${INTEGRATIONS_ROOT}webhooks/`;

/**
 * `/api/v1/integrations/deliveries/` — ҳозир танҳо `replay`.
 *
 * ViewSet-и ҶУДО аз endpoint қасдан: такрор аз рӯи ID-и ТАҲВИЛ иҷро мешавад ва
 * даъваткунанда метавонад ID-и endpoint-ро надонад.
 */
export const INTEGRATIONS_DELIVERIES_ROOT = `${INTEGRATIONS_ROOT}deliveries/`;

/** Сарлавҳаи идемпотентӣ — ҳамон номе, ки `apps/common/idempotency.py` мехонад. */
export const INTEGRATIONS_IDEMPOTENCY_HEADER = "Idempotency-Key";

// --- КОНВЕНСИЯИ ФАЙЛҲОИ ИН ДОМЕН -------------------------------------------
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар
//   `packages/types/src/integrations/*` ҳастанд;
// * ҳар роҳ бо `/` тамом мешавад (Django `APPEND_SLASH`) — тести contract
//   инро месанҷад;
// * ЯГОНА mutation-и домен, ки `expected_version` мегирад, `PATCH /webhooks/{id}/`
//   аст: танҳо `WebhookEndpoint` модели versioned мебошад (`InventoryModel`).
//   `ApiKey` таҳрир НАМЕШАВАД ва `WebhookDelivery` журнал аст — ҳарду
//   `row_version` надоранд.

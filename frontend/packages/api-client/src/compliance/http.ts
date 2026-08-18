// Дарзи (seam) HTTP-и МАРКАЗИ РИОЯИ ҚОНУН — ҳамон нақшаи `notifications/http.ts`.
//
// Домен ба класси `ApiClient` вобаста НЕСТ: он танҳо ҳамин interface-и тангро
// мебинад. `ApiClient` дар constructor adapter-и сабук месозад (arrow-ҳо `this`
// -ро нигоҳ медоранд) ва онро ба `createComplianceApi` медиҳад.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки маркази риояи қонун лозим дорад.
 *
 * *** ЧАРО НА `patch` ВА НА `del` ИН ҶО НЕСТ ***
 * `apps/compliance/views.py` ошкоро эълон мекунад:
 * `http_method_names = ["get", "post", "head", "options"]` ва docstring-и он
 * қоидаи 3-ро мегӯяд — «таҳрир вуҷуд надорад; давраи ҳаётро worker ва task-и
 * даврӣ пеш мебаранд». Дар `notifications/http.ts` имзои `del` барои сарҳади
 * ОЯНДА қасдан гузошта шуда буд, вале ин ҷо ҳолат баръакс аст: набудани
 * `PATCH`/`DELETE` қарори САБТШУДАи меъморист, на камбудии муваққатӣ. Имзои
 * иловагӣ ба ҳар даъватгоҳ мегуфт «мумкин аст», ҳол он ки ҷавоб ҳамеша
 * `405` мешуд.
 *
 * *** ЧАРО ҲАМ `get` ВА ҲАМ `getList` ***
 * `GET .../deletion-requests/disclosure/` объекти ҲАМВОР медиҳад
 * (`@action(detail=False)` бе пагинатсия), ҳол он ки ду рӯйхат `Paginated<T>`
 * медиҳанд. Даъвати `getList` дар ҷои ошкорнома `data.results`-и ҳамеша
 * `undefined` медод ва диалоги тасдиқ БЕ МАТН мемонд — маҳз ҳамон ҷое, ки
 * матни холӣ хатарноктарин аст.
 */
export interface ComplianceHttp {
  /** `GET`-и ҷавоби ғайрисаҳифабандӣ — ошкорнома ва як сатри тафсилот. */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `GET`-и рӯйхати саҳифабандишуда. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `POST` бо сарлавҳаи ИХТИЁРИИ `Idempotency-Key`. */
  post<T>(path: string, body?: unknown, idempotencyKey?: string): Promise<T>;
}

/**
 * Решаи содирот — `apps/compliance/urls.py` онро тавассути `DefaultRouter`
 * ҳамчун `exports` сабт мекунад ва `apps/common/api/urls_v1.py` тамоми
 * router-ро зери префикси `compliance/` васл мекунад.
 */
export const COMPLIANCE_EXPORTS_ROOT = "/compliance/exports/";

/** Решаи дархостҳои несткунӣ. */
export const COMPLIANCE_DELETIONS_ROOT = "/compliance/deletion-requests/";

/** `GET /api/v1/compliance/exports/{id}/`. */
export function complianceExportPath(id: string): string {
  return `${COMPLIANCE_EXPORTS_ROOT}${id}/`;
}

/**
 * `POST /api/v1/compliance/exports/{id}/download-url/`.
 *
 * `POST`, на `GET` — қасдан: содор кардани URL-и имзошуда амали БАҚАЙДГИРИФТА
 * аст (`services_export.issue_export_download_url` онро ба журнали audit
 * менависад) ва `GET`-и бетараф онро ба ҳар prefetch-и браузер мекушод.
 */
export function complianceExportDownloadUrlPath(id: string): string {
  return `${COMPLIANCE_EXPORTS_ROOT}${id}/download-url/`;
}

/** `GET /api/v1/compliance/deletion-requests/{id}/`. */
export function complianceDeletionPath(id: string): string {
  return `${COMPLIANCE_DELETIONS_ROOT}${id}/`;
}

/** `POST /api/v1/compliance/deletion-requests/{id}/cancel/`. */
export function complianceDeletionCancelPath(id: string): string {
  return `${COMPLIANCE_DELETIONS_ROOT}${id}/cancel/`;
}

/**
 * `GET /api/v1/compliance/deletion-requests/disclosure/`.
 *
 * *** ЧАРО ИН БО НАМУНАИ `retrieve` БАРХӮРД НАМЕКУНАД ***
 * `DefaultRouter` роҳҳои `@action(detail=False)`-ро ПЕШ аз намунаи
 * `retrieve` (`[^/.]+`) сабт мекунад, бинобар ин `disclosure` ҳеҷ гоҳ ҳамчун
 * ID-и сатр хонда намешавад. Ҳамин тартиб дар `notifications` бо роҳи
 * дефисдор ҳал шуда буд; ин ҷо худи router онро кафолат медиҳад.
 */
export const COMPLIANCE_DISCLOSURE_PATH = `${COMPLIANCE_DELETIONS_ROOT}disclosure/`;

/** Сарлавҳаи идемпотентӣ — ҳамон номе, ки `apps/common/idempotency.py` мехонад. */
export const COMPLIANCE_IDEMPOTENCY_HEADER = "Idempotency-Key";

// --- КОНВЕНСИЯИ ФАЙЛҲОИ ИН ДОМЕН -------------------------------------------
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар
//   `packages/types/src/compliance/*` ҳастанд;
// * ҳар роҳ бо `/` тамом мешавад (Django `APPEND_SLASH`);
// * ҳеҷ даъвати ин домен `expected_version` НАМЕГИРАД: ҳарду модел
//   `VersionedModel` мебошанд, вале ягон сарҳади ТАҲРИР вуҷуд надорад —
//   `create` ва `cancel` гузаришҳои давраи ҳаётанд, на навсозии сатр.

// Каталоги планҳо дар консоли платформа — `/platform/plans/…` (11.18).
//
// *** ЧАРО `remove` ДАР ИН ФАЙЛ НЕСТ ***
// `apps/platform_admin/urls.py` барои план `DELETE` УМУМАН эълон намекунад:
// ҳатто хатои роҳ ба сатри «плани нест шуда» намебарад (405 меояд, на 404).
// Ягона роҳи хориҷкунӣ `POST plans/{id}/archive/` мебошад ва
// `Plan.delete()`-и модел `ValidationError` мепартояд — се қулф дар се қабат.
// Методи `remove` ин ҷо ба саҳифа ваъдаи тугмае медод, ки ҳатман меафтад.
//
// *** ЧАРО `update` ҲАМЕША `code`-РО ХОРИҶ МЕКУНАД ***
// `services_plans.update_plan` коди дигарро бо 400 (`{field: "code",
// code: "immutable"}`) рад мекунад, зеро `Subscription.plan_code` ва
// `BillingInvoice.plan_code` нусхаи МУНҶАМИДи ҳамин сатранд. Мизоҷ метавонад
// тамоми объектро баргардонад (шакли оддии «форма -> бадан»), бинобар ин
// тозакунӣ маҳз ин ҷо меистад — як ҷо, на дар ҳар саҳифа.

import type {
  Paginated,
  PlatformPlan,
  PlatformPlanArchiveBody,
  PlatformPlanFilters,
  PlatformPlanReorderItem,
  PlatformPlanWriteBody,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { PLATFORM_PLANS_ROOT, type PlatformHttp } from "./http";

/**
 * Филтрҳо -> query.
 *
 * `archived`, `is_public` ва `is_active` ошкоро `boolean` мемонанд:
 * `buildQuery` онҳоро ба `"true"`/`"false"` табдил медиҳад ва ҲЕҶ КАДОМРО
 * намепартояд (танҳо `undefined`/`null`/`""` партофта мешаванд). Ин муҳим
 * аст, зеро `services_plans._as_bool` се ҳолати ҶУДО дорад ва `archived=false`
 * маънои «танҳо фаъол»-ро дорад, на «ҳама».
 */
function toQuery(filters: PlatformPlanFilters = {}): QueryParams {
  return {
    archived: filters.archived,
    is_public: filters.is_public,
    is_active: filters.is_active,
    billing_period: filters.billing_period,
    // Backend `params.get("q") or params.get("search")` мехонад — ҳамон
    // қоидаи домени ширкатҳо.
    search: filters.search,
    q: filters.q,
    page: filters.page,
    page_size: filters.page_size,
  };
}

/** Бадани навиштан бе `code` — барои `PATCH`. */
function withoutCode(body: PlatformPlanWriteBody): PlatformPlanWriteBody {
  const { code: _ignored, ...rest } = body;
  void _ignored;
  return rest;
}

export function createPlatformPlansApi(http: PlatformHttp) {
  return {
    /**
     * `GET /platform/plans/` — каталоги ПУРРА (архившуда ҳам).
     *
     * Фарқи ҳалкунанда аз `PlanCatalogView`-и оммавӣ: он ҷо ду филтри собит
     * (`is_public`/`archived_at`) ҳаст ва плани дохилӣ ҳеҷ гоҳ дида
     * намешавад. Ин ҷо оператор бояд ҲАМАРО бинад, вагарна плани архившударо
     * барқарор карда наметавонист.
     */
    list(filters: PlatformPlanFilters = {}): Promise<Paginated<PlatformPlan>> {
      return http.getList<PlatformPlan>(PLATFORM_PLANS_ROOT, toQuery(filters));
    },

    /** `GET /platform/plans/{id}/` — план ёфт нашуд -> 404 `plan_not_found`. */
    get(planId: UUID): Promise<PlatformPlan> {
      return http.get<PlatformPlan>(`${PLATFORM_PLANS_ROOT}${planId}/`);
    },

    /**
     * `POST /platform/plans/` — 201.
     *
     * Коди такрорӣ 400-и `validation_error` бо `{field: "code", code:
     * "unique"}` мегирад (санҷиши ошкор пеш аз `create` меистад), калиди
     * ношиноси `entitlements`/`limits` — 422-и `plan_feature_unknown` бо
     * рӯйхати ПУРРАИ калидҳои эътирофшуда дар `details.known`.
     */
    create(body: PlatformPlanWriteBody): Promise<PlatformPlan> {
      return http.post<PlatformPlan>(PLATFORM_PLANS_ROOT, body);
    },

    /**
     * `PATCH /platform/plans/{id}/` — тағйири қисмӣ.
     *
     * `code` ҳатман хориҷ мешавад (ниг. docstring-и модул). Бадани холӣ
     * бехатар аст: `update_plan` дар он ҳолат худи планро бетағйир
     * бармегардонад.
     */
    update(planId: UUID, body: PlatformPlanWriteBody): Promise<PlatformPlan> {
      return http.patch<PlatformPlan>(`${PLATFORM_PLANS_ROOT}${planId}/`, withoutCode(body));
    },

    /**
     * `POST /platform/plans/{id}/archive/` — ягона роҳи хориҷкунӣ.
     *
     * Ҷавоб ҳамон сатри план аст, вале бо `is_archived: true` ва
     * `active_subscriptions` — маҳз он рақаме, ки оператор пеш аз тасдиқ
     * дидааст. Обунаҳои мавҷуда бетағйир мемонанд: архив каталогро тоза
     * мекунад, на шартномаро.
     */
    archive(planId: UUID, body: PlatformPlanArchiveBody = {}): Promise<PlatformPlan> {
      return http.post<PlatformPlan>(`${PLATFORM_PLANS_ROOT}${planId}/archive/`, body);
    },

    /**
     * `POST /platform/plans/reorder/` — тартиби нави каталог.
     *
     * Ҷавоб рӯйхати ПУРРАИ планҳои навсозишуда аст (на саҳифабандӣ), пас
     * саҳифа метавонад ҳолати худро бе дархости дуюм нав кунад.
     *
     * Роҳ ҲАТМАН `plans/reorder/` аст ва дар `urls.py` ПЕШ аз
     * `plans/<uuid:plan_id>/` меистад — вагарна `reorder` ҳамчун ID хонда
     * мешуд ва 404 меомад.
     */
    reorder(items: readonly PlatformPlanReorderItem[]): Promise<PlatformPlan[]> {
      return http.post<PlatformPlan[]>(`${PLATFORM_PLANS_ROOT}reorder/`, { items });
    },
  };
}

export type PlatformPlansApi = ReturnType<typeof createPlatformPlansApi>;

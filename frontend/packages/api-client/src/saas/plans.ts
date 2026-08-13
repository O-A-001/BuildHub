// Каталоги ОММАВИИ планҳо (Phase 11 W0) — `apps/subscriptions/urls.py`.
//
// Ҳарду роҳ `authentication_classes = []` + `AllowAny` доранд: саҳифаи
// `/signup` онҳоро пеш аз ҳар логин мехонад. Аз ин рӯ ҳарду `getPublic`-ро
// истифода мебаранд, на `get`-и оддӣ — бе ин ҷудокунӣ токени кӯҳнаи браузер
// ба сарлавҳа меафтод ва саҳифаи бақайдгирӣ барои корбари дорои сессияи
// гузашта хомӯшона мешикаст (маҳз ҳамон доме, ки docstring-и
// `PlanCatalogView` тавсиф мекунад).
//
// ТАРТИБИ РОҲҲО: дар backend `plans/features/` ҲАТМАН пеш аз ҳар роҳи
// эҳтимолии `plans/<...>` меистад. Мизоҷ ҳамеша роҳи ПУРРАро мефиристад ва ба
// он тартиб вобаста нест, вале ҳамон тартиб ин ҷо низ нигоҳ дошта мешавад.

import type { PlanCatalog, PlanFeatureCatalog } from "@buildhub/types";
import { SAAS_PLANS_ROOT, type SaasHttp } from "./http";

export function createSaasPlansApi(http: SaasHttp) {
  return {
    /**
     * `GET /api/v1/plans/features/` — реестри имконият ва ҳудуд.
     *
     * Ҷавоб объекти ДУ калида аст (`{features, limits}`), на рӯйхат. Ҷадвали
     * муқоисаи планҳо ҳарду рӯйхатро якбора лозим дорад.
     */
    features: () => http.getPublic<PlanFeatureCatalog>(`${SAAS_PLANS_ROOT}features/`),

    /**
     * `GET /api/v1/plans/` — планҳои ОММАВӢ (`is_public=True`,
     * `archived_at IS NULL`), бо тартиби `sort_order`, `code`.
     *
     * Ҷавоб МАССИВ аст, на `Paginated`: `PlanCatalogView.get`
     * `Response(PlanSerializer(plans, many=True).data)` бармегардонад.
     * Ҳамин сабаб seam-и домен `getList` умуман надорад (ниг. `./http`).
     *
     * `trial` ва `enterprise` дар ин рӯйхат НЕСТАНД (`is_public=False`) —
     * саҳифаи бақайдгирӣ маҳз ҳамин рӯйхатро нишон медиҳад ва ҳеҷ планро
     * дастӣ илова намекунад.
     */
    list: () => http.getPublic<PlanCatalog>(SAAS_PLANS_ROOT),
  };
}

export type SaasPlansApi = ReturnType<typeof createSaasPlansApi>;

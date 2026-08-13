// Обунаи ширкати ҶОРӢ (Phase 11 W0) — `apps/subscriptions/urls.py`.
//
// Ҳарду роҳ сарҳади ДОХИЛӢ мебошанд ва иҷозати `subscription.view`-ро талаб
// мекунанд (ҳарду — ҳатто `entitlements/`, ки рақами истифодаро ҳам
// мебарорад: ҷавоб пеш аз ҳама дар бораи ПЛАН аст).
//
// *** ЧАРО ДУ ДАРХОСТИ ҶУДО ***
// `subscriptions/current/` ҷавоби ПУРРА медиҳад (план, давра, trial,
// entitlement, limit, usage), вале барои ширкати БЕ обуна 404
// `subscription_not_found` мепартояд. `subscriptions/entitlements/` ҳеҷ гоҳ
// намепартояд — барои ширкати бе обуна снапшоти ХОЛӢ (`plan_code: ""`,
// ҳамаи `features: false`) медиҳад. Аз ин рӯ дарвозаҳои UI ҳамеша аз
// снапшот кор мекунанд, ва саҳифаи «Обуна» аз `current`.

import type {
  EntitlementSnapshot,
  SaasCancelBody,
  SaasPlanChangeBody,
  SaasPlanChangePreview,
  Subscription,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { SAAS_SUBSCRIPTIONS_ROOT, type SaasHttp } from "./http";

export function createSaasSubscriptionApi(http: SaasHttp) {
  return {
    /**
     * `GET /api/v1/subscriptions/current/`.
     *
     * 404 `subscription_not_found` барои ширкати бе обуна ҳолати НОРМАЛӢ аст
     * (масалан ширкати мероси то Phase 11) — саҳифа онро бо матни
     * `saas.subscription.none` нишон медиҳад, на бо «хатои сервер».
     */
    current: () => http.get<Subscription>(`${SAAS_SUBSCRIPTIONS_ROOT}current/`),

    /**
     * `GET /api/v1/subscriptions/entitlements/` — снапшоти дарвозаҳо.
     *
     * Сохт ҳамеша ПУРРА аст: ҳар коди реестр ҳозир аст, ҳатто агар план онро
     * надошта бошад. `limits[code] === null` = БЕМАҲДУДИЯТ ва он аз `0`
     * («тамоман манъ») ҶУДОСТ.
     */
    entitlements: () =>
      http.get<EntitlementSnapshot>(`${SAAS_SUBSCRIPTIONS_ROOT}entitlements/`),

    // --- давраи ҳаёт (Phase 11.10) -------------------------------------------

    /**
     * `GET /api/v1/subscriptions/plan-change-preview/?plan_code=` — БЕ тағйир.
     *
     * Иҷозати он `subscription.view` аст, на `subscription.change`: ин ҷавоб
     * танҳо маълумот аст ва маҳз он ба корбар мегӯяд, ЧАРО тугма хомӯш аст.
     * Талаби иҷозати навиштан барои нишон додани САБАБ корбарро ба дархости
     * кӯр мебурд.
     */
    planChangePreview: (planCode: string) =>
      http.get<SaasPlanChangePreview>(`${SAAS_SUBSCRIPTIONS_ROOT}plan-change-preview/`, {
        plan_code: planCode,
      } as QueryParams),

    /**
     * `POST /api/v1/subscriptions/change-plan/` — `subscription.change`.
     *
     * `expected_version` ҲАТМИСТ ва аз `Subscription.row_version`-и ҳамон
     * ҷавоби `current/` меояд (§32). Бе он ду дархости ҳамзамон ҳарду
     * мегузаштанд — яъне ширкат ду бор ҳисоб мегирифт.
     *
     * `idempotencyKey` ихтиёрист, вале ТАВСИЯ мешавад: view
     * `@idempotent(scope="saas_change_plan")` дорад ва такрори шабакавии
     * дархости пул бе калид ду амали молиявӣ месохт.
     */
    changePlan: (body: SaasPlanChangeBody, idempotencyKey?: string) =>
      http.post<Subscription>(
        `${SAAS_SUBSCRIPTIONS_ROOT}change-plan/`,
        body,
        idempotencyKey
      ),

    /**
     * `POST /api/v1/subscriptions/cancel/` — `subscription.change`.
     *
     * Пешфарзи backend `at_period_end: true`: обуна то охири давраи
     * пардохтшуда КОР МЕКУНАД. `false` бекоркунии фаврист ва он аз
     * `cancel_at_period_end`-и ҷавоб фарқ мекунад — ду чизи гуногун.
     */
    cancel: (body: SaasCancelBody = {}) =>
      http.post<Subscription>(`${SAAS_SUBSCRIPTIONS_ROOT}cancel/`, body),

    /** `POST /api/v1/subscriptions/reactivate/` — `subscription.change`. */
    reactivate: () => http.post<Subscription>(`${SAAS_SUBSCRIPTIONS_ROOT}reactivate/`),
  };
}

export type SaasSubscriptionApi = ReturnType<typeof createSaasSubscriptionApi>;

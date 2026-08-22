// Биллинги ПЛАТФОРМА ва давраи ҳаёти обуна (Phase 11.7–11.10).
//
// *** ТАЪРИХИ ИН ФАЙЛ — ва чаро он ин ҷо навишта мешавад ***
// Дар оғози ин мавҷ ҳеҷ endpoint-и пардохт вуҷуд надошт ва файл ҚАСДАН холӣ
// буд: ба ҷои методҳои ихтироъшуда рӯйхати ошкори `PENDING_SAAS_ENDPOINTS`
// меистод, ва тести қарордод талаб мекард, ки `apps/subscriptions/urls.py`
// МАҲЗ чор роҳ дошта бошад. Вақте мавҷи биллинг фаромад, ҳамон тест сурх шуд
// — маҳз он чи аз он интизор буд. Ҳоло методҳо аз худи `urls.py`-и ВОҚЕӢ
// гирифта шудаанд.
//
// *** ДУ ГУРӮҲИ ҶУДО ДАР ЯК ФАЙЛ ***
//   billing      — профил, ҳисобнома, пардохт (`billing/…`);
//   subscription lifecycle — preview/change-plan/cancel/reactivate
//                  (`subscriptions/…`), ки дар `./subscription.ts` мемонанд.
// Ҳарду ба ҳамон домени пул тааллуқ доранд, вале решаи URL-и ҷудо доранд.

import type {
  BillingCheckout,
  BillingCheckoutBody,
  BillingInvoice,
  BillingInvoiceDetail,
  BillingPayment,
  BillingPaymentDeclareBody,
  BillingProfile,
  BillingProfileWriteBody,
  BillingProviderInfo,
  SaasBillingSummary,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { SAAS_BILLING_ROOT, type SaasHttp } from "./http";

export function createSaasBillingApi(http: SaasHttp) {
  return {
    /**
     * `GET /api/v1/billing/summary/` — иҷозати `billing.view` (Phase 11.32).
     *
     * *** ЧАРО ИН ЯК ДАРХОСТ АСТ, НА СЕ ***
     * Ҷамъбаст обуна + ҷамъҳо + чанд ҳисобномаи охиринро дар ЯК ҷавоб медиҳад
     * ва ҳар рақами он дар `services_analytics.billing_summary` як маротиба
     * таъриф шудааст. Ҷамъи `outstanding` дар мизоҷ аз рӯи саҳифаи ҷории
     * `invoices/` ҳисоб мешуд — ва он ҳамеша НОДУРУСТ мебуд, зеро саҳифа
     * танҳо як порчаи таърих аст.
     */
    summary: () => http.get<SaasBillingSummary>(`${SAAS_BILLING_ROOT}summary/`),

    /** `GET /api/v1/billing/profile/` — иҷозати `billing.view`. */
    profile: () => http.get<BillingProfile>(`${SAAS_BILLING_ROOT}profile/`),

    /**
     * `PUT /api/v1/billing/profile/` — иҷозати `billing.manage`.
     *
     * `PUT`, на `PATCH`: сатр ЯГОНАИ ширкат аст ва `upsert_profile` онро ҳам
     * месозад ва ҳам навсозӣ мекунад. Дархости `PATCH` 405 мегирад.
     */
    updateProfile: (body: BillingProfileWriteBody) =>
      http.put<BillingProfile>(`${SAAS_BILLING_ROOT}profile/`, body),

    /** `GET /api/v1/billing/invoices/` — саҳифабандишуда (`DefaultRouter`). */
    invoices: (params?: QueryParams) =>
      http.getList<BillingInvoice>(`${SAAS_BILLING_ROOT}invoices/`, params),

    /**
     * `GET /api/v1/billing/invoices/{id}/` — ҳисобномаи ПУРРА.
     *
     * Сатрҳо ва пардохтҳо дар ҲАМОН ҷавоб меоянд (`BillingInvoiceDetailSerializer`)
     * — се дархост ҳолати ним-боршуда месохт.
     */
    invoice: (id: UUID) => http.get<BillingInvoiceDetail>(`${SAAS_BILLING_ROOT}invoices/${id}/`),

    /**
     * `GET /api/v1/billing/invoices/{id}/download/`.
     *
     * Ҷавоб `unknown` тип мешавад ва ин ҚАСДАН аст: шакли он аз имплементатсияи
     * backend вобаста аст (URL-и имзошуда ё худи файл) ва тахмини нодуруст дар
     * тип аз набудани тип бадтар мебуд. Даъваткунанда ҷавобро ошкоро тафсир
     * мекунад.
     */
    downloadInvoice: (id: UUID) =>
      http.get<unknown>(`${SAAS_BILLING_ROOT}invoices/${id}/download/`),

    /**
     * `POST /api/v1/billing/invoices/{id}/checkout/` — иҷозати `billing.manage`.
     *
     * *** ЧАРО ИН МЕТОД ТО ҲОЛ НАБУД ВА ЧАРО ИН МУҲИМ БУД ***
     * `checkout` ва `declare-payment` ду ЯГОНА сарҳади пули муштарӣ мебошанд.
     * Ҳарду дар backend кор мекарданд, вале ҳеҷ методи мизоҷ ва ҳеҷ тугма
     * надоштанд — яъне муштарӣ ҳисобномаи SaaS-и худро пардохт карда
     * НАМЕТАВОНИСТ. Дар як вақт занҷири dunning ҳамон муштариро ба
     * `past_due → grace_period → suspended` мебурд.
     *
     * *** ЧАРО ҶАВОБ `checkout_url: null` ДОШТА МЕТАВОНАД ***
     * Provider-и дастӣ (боҷи бонкӣ) саҳифаи пардохт НАДОРАД. `null` ба UI
     * мегӯяд «ба ҷои тугмаи гузариш матни `instructions`-ро нишон деҳ» —
     * даъваткунанда бояд ҳарду роҳро дастгирӣ кунад.
     */
    checkout: (id: UUID, body: BillingCheckoutBody = {}) =>
      http.post<BillingCheckout>(`${SAAS_BILLING_ROOT}invoices/${id}/checkout/`, body),

    /**
     * `POST /api/v1/billing/invoices/{id}/declare-payment/` — иҷозати `billing.manage`.
     *
     * ЭЪЛОМИЯ аст, на тасдиқ: ҷавоб ҳамеша `status: "pending"` дорад ва
     * ҳисобнома КУШОДА мемонад. Пӯшидани онро танҳо оператори платформа
     * мекунад — маҳз ин сарҳад хидмати ройгонро бо ду зеркунӣ пешгирӣ мекунад.
     *
     * `Idempotency-Key` ҲАТМИСТ (backend `@idempotent` дорад): зеркунии
     * дукаратаи тугма набояд ду эъломияи ҳамон боҷро созад. Қабати ДУЮМ дар
     * база аст — `external_id` детерминистӣ мебошад, яъне такрор ҳатто бо
     * калиди дигар `409 billing_payment_already_processed` мегирад.
     */
    declarePayment: (id: UUID, body: BillingPaymentDeclareBody, idempotencyKey: string) =>
      http.post<BillingPayment>(
        `${SAAS_BILLING_ROOT}invoices/${id}/declare-payment/`,
        body,
        idempotencyKey
      ),

    /** `GET /api/v1/billing/payments/` — саҳифабандишуда. */
    payments: (params?: QueryParams) =>
      http.getList<BillingPayment>(`${SAAS_BILLING_ROOT}payments/`, params),

    /**
     * `GET /api/v1/billing/payments/providers/` — каталоги provider-ҳо.
     *
     * `is_demo` ҲАМЕША дар ҷавоб аст (§11.9): UI бояд сандуқи НАМОИШИРО
     * ошкоро нишон диҳад, вагарна муштарӣ фикр мекард, ки пули ҳақиқӣ гузашт.
     * Ҷавоб МАССИВ аст (`@action(detail=False)` бе саҳифабандӣ).
     */
    providers: () => http.get<BillingProviderInfo[]>(`${SAAS_BILLING_ROOT}payments/providers/`),
  };
}

export type SaasBillingApi = ReturnType<typeof createSaasBillingApi>;

/**
 * Он чи UI ваъда медиҳад, вале backend ҳанӯз надорад.
 *
 * Ҳоло рӯйхат ХОЛӢ аст — тамоми қарзи мавҷи пешин пӯшида шуд. Он ҳамчун
 * ҷои МУАЙЯН нигоҳ дошта мешавад: қарзи оянда ба ҳамин ҷо навишта шавад, на
 * ба шарҳи пароканда, ва тести қарордод онро месанҷад.
 */
export const PENDING_SAAS_ENDPOINTS: readonly string[] = [];

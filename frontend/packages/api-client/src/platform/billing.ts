// Биллинги ПЛАТФОРМА — обунаҳо, ҳисобномаҳо, пардохтҳо ва ҷамъбаст
// (11.19 + мутатсияҳои 17.2).
//
// *** ЭЗОҲИ КӮҲНАИ «ҲАР ЧОР ЭНДПОИНТ ТАНҲО ХОНИШ АСТ» БАРТАРАФ ШУД ***
// То Phase 17.2 ин ҷо навишта шуда буд, ки дар сарҳади платформа ҳеҷ
// `change-plan`, `cancel`, `reactivate` ё `void` вуҷуд НАДОРАД ва саҳифаҳо
// ба ҷои тугма истиноди «Кушодани ширкат» медиҳанд. Он эзоҳ ҳақиқати ҳамон
// вақт буд, вале ду мушкили АМАЛИРО пинҳон мекард:
//
//   1. пардохти ДАСТӢ (боҷи бонкӣ) ягона модели пардохти воқеии система аст
//      ва оператор ҳеҷ роҳи сабти он надошт — пул ба ҳисоб меомад ва
//      ҳисобномаи муштарӣ то абад `open` мемонад;
//   2. «Кушодани ширкат» ҳеҷ ҷо намебурд: сарҳади tenant-ӣ `request.company`
//      мехоҳад ва оператори платформа узви ҳеҷ ширкат нест.
//
// *** ЧИ ТАҒЙИР НАЁФТ ***
// Панҷ инварианти молиявӣ (рақамгузорӣ, замми `amount_paid`,
// `draft → open → paid`, ҳимояи такрори пардохт дар сатҳи база, огоҳинома)
// ҳамоно дар ЯК ҷо мемонанд: `apps/subscriptions/services_billing.py`.
// `services_billing_ops`-и платформа онҳоро ДАЪВАТ мекунад ва танҳо сатри
// аудити платформа илова менамояд. Ҳеҷ рақами пул дар ин файл ҳисоб
// намешавад.
//
// `billing/summary/` ҲАНӮЗ ҲАМ танҳо хониш аст (`_BillingReadView`) ва
// `mark-paid` дар сарҳади платформа УМУМАН вуҷуд надорад — ҳисобнома
// тавассути сабти ПАРДОХТ пардохта мешавад.
//
// *** ЧАРО ЧОР ЗАХИРА ДАР ЯК ФАЙЛ ***
// Онҳо ЯК дарвоза доранд (`platform.billing_manage`) ва ҳамеша якҷоя дида
// мешаванд: оператори биллинг аз ҷамъбаст ба рӯйхат ва баръакс мегузарад.

import type {
  Paginated,
  PlatformBillingSummary,
  PlatformCancelSubscriptionBody,
  PlatformChangePlanBody,
  PlatformInvoiceCreateBody,
  PlatformInvoiceFilters,
  PlatformInvoiceRow,
  PlatformPaymentCreateBody,
  PlatformPaymentFilters,
  PlatformPaymentReasonBody,
  PlatformPaymentRow,
  PlatformReactivateSubscriptionBody,
  PlatformSubscriptionFilters,
  PlatformSubscriptionRow,
  PlatformVoidInvoiceBody,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import {
  PLATFORM_BILLING_SUMMARY_ROOT,
  PLATFORM_INVOICES_ROOT,
  PLATFORM_PAYMENTS_ROOT,
  PLATFORM_SUBSCRIPTIONS_ROOT,
  type PlatformHttp,
} from "./http";

function subscriptionQuery(filters: PlatformSubscriptionFilters = {}): QueryParams {
  return {
    status: filters.status,
    plan_code: filters.plan_code,
    // `trial` ва `past_due` се ҳолата мебошанд (`_as_bool`): набуда,
    // `true` ва `false`. `false` дар backend маънои «БЕ trial»-ро дорад ва
    // `buildQuery` онро намепартояд — пас ҳар се ҳолат бехатар мегузаранд.
    trial: filters.trial,
    past_due: filters.past_due,
    company: filters.company,
    search: filters.search,
    q: filters.q,
    page: filters.page,
    page_size: filters.page_size,
  };
}

function invoiceQuery(filters: PlatformInvoiceFilters = {}): QueryParams {
  return {
    status: filters.status,
    currency: filters.currency,
    company: filters.company,
    issued_from: filters.issued_from,
    issued_to: filters.issued_to,
    overdue: filters.overdue,
    search: filters.search,
    q: filters.q,
    page: filters.page,
    page_size: filters.page_size,
  };
}

function paymentQuery(filters: PlatformPaymentFilters = {}): QueryParams {
  return {
    status: filters.status,
    provider: filters.provider,
    company: filters.company,
    currency: filters.currency,
    received_from: filters.received_from,
    received_to: filters.received_to,
    page: filters.page,
    page_size: filters.page_size,
    // `q` ҚАСДАН НЕСТ: `payment_queryset` ҳеҷ ҷустуҷӯи матнӣ намехонад ва
    // параметри фиристодашуда хомӯшона партофта мешуд.
  };
}

export function createPlatformBillingApi(http: PlatformHttp) {
  return {
    /**
     * `GET /platform/subscriptions/` — рӯйхати cross-tenant.
     *
     * `past_due=true` ҳолати `grace_period`-ро ҲАМ мегирад: ҳарду «пул
     * наомад»-ро мегӯянд ва оператор ҳардуро дар як рӯйхат мехоҳад —
     * вагарна ширкати дар давраи имтиёзӣ буда аз назар мемонд.
     */
    subscriptions(
      filters: PlatformSubscriptionFilters = {}
    ): Promise<Paginated<PlatformSubscriptionRow>> {
      return http.getList<PlatformSubscriptionRow>(
        PLATFORM_SUBSCRIPTIONS_ROOT,
        subscriptionQuery(filters)
      );
    },

    /**
     * `GET /platform/invoices/` — ҳисобномаҳои BuildHub → ширкат.
     *
     * `overdue` таърифи ЯГОНАИ backend-ро истифода мебарад
     * (`overdue_invoice_condition`) ва мизоҷ онро такрор НАМЕКУНАД: ҳисоби
     * маҳаллии «мӯҳлат гузашт» то иҷрои задачаи шабона рақами дигар медод.
     */
    invoices(filters: PlatformInvoiceFilters = {}): Promise<Paginated<PlatformInvoiceRow>> {
      return http.getList<PlatformInvoiceRow>(PLATFORM_INVOICES_ROOT, invoiceQuery(filters));
    },

    /** `GET /platform/payments/` — дафтари пардохтҳо бо `external_id`. */
    payments(filters: PlatformPaymentFilters = {}): Promise<Paginated<PlatformPaymentRow>> {
      return http.getList<PlatformPaymentRow>(PLATFORM_PAYMENTS_ROOT, paymentQuery(filters));
    },

    /**
     * `GET /platform/billing/summary/` — §21.
     *
     * `get`, на `getList`: view як объекти оддӣ бармегардонад ва ҳеҷ
     * `DefaultPageNumberPagination` надорад — `getList` `data.results`-и
     * ҳамеша `undefined` медод.
     */
    summary(): Promise<PlatformBillingSummary> {
      return http.get<PlatformBillingSummary>(PLATFORM_BILLING_SUMMARY_ROOT);
    },

    // =========================================================================
    // Мутатсияҳо (Phase 17.2)
    // =========================================================================

    /**
     * `POST /platform/subscriptions/{id}/change-plan/`.
     *
     * *** ЧАРО ҲЕҶ ПЕШФАРЗИ `expected_version` ИН ҶО НЕСТ ***
     * Гузоштани қимати «охирин» дар мизоҷ маънои хомӯш кардани optimistic
     * locking-и серверро медошт. Даъваткунанда `row_version`-и ҲАМОН сатрро
     * медиҳад ва 409 `saas_stale_version` ба саҳифа мегӯяд, ки сатр аз
     * ҷониби каси дигар тағйир ёфт.
     *
     * `force` ТАНҲО пас аз дидани `details.over_limits`-и 409
     * `downgrade_usage_exceeded` фиристода мешавад — қарори ОШКОРи оператор.
     */
    changePlan(
      subscriptionId: UUID,
      body: PlatformChangePlanBody
    ): Promise<PlatformSubscriptionRow> {
      return http.post<PlatformSubscriptionRow>(
        `${PLATFORM_SUBSCRIPTIONS_ROOT}${subscriptionId}/change-plan/`,
        body
      );
    },

    /**
     * `POST /platform/subscriptions/{id}/cancel/`.
     *
     * `at_period_end` ҲАМЕША ошкоро фиристода мешавад, гарчанде сервер
     * пешфарзи `true` дорад: хомӯш кардани фаврии муштарӣ набояд ҳеҷ гоҳ
     * натиҷаи майдони фаромӯшшуда бошад.
     */
    cancelSubscription(
      subscriptionId: UUID,
      body: PlatformCancelSubscriptionBody
    ): Promise<PlatformSubscriptionRow> {
      return http.post<PlatformSubscriptionRow>(
        `${PLATFORM_SUBSCRIPTIONS_ROOT}${subscriptionId}/cancel/`,
        body
      );
    },

    /** `POST /platform/subscriptions/{id}/reactivate/`. */
    reactivateSubscription(
      subscriptionId: UUID,
      body: PlatformReactivateSubscriptionBody = {}
    ): Promise<PlatformSubscriptionRow> {
      return http.post<PlatformSubscriptionRow>(
        `${PLATFORM_SUBSCRIPTIONS_ROOT}${subscriptionId}/reactivate/`,
        body
      );
    },

    /**
     * `POST /platform/invoices/` — ҳисобномаи ДАСТӢ.
     *
     * `idempotencyKey` ихтиёрист дар сервер (`required=False`), вале
     * даъваткунанда онро ҳамеша медиҳад: такрори шабакавии як дархост ду
     * ҳуҷҷати молиявии ҷудо бо ду рақам месохт ва бекор кардани яке аз онҳо
     * сатри `void`-и абадӣ мемонад.
     */
    createInvoice(
      body: PlatformInvoiceCreateBody,
      idempotencyKey?: string
    ): Promise<PlatformInvoiceRow> {
      return http.post<PlatformInvoiceRow>(PLATFORM_INVOICES_ROOT, body, idempotencyKey);
    },

    /**
     * `POST /platform/invoices/{id}/issue/` — `draft` → `open`.
     *
     * Бадан НАДОРАД: `PlatformInvoiceIssueView` `request=None` эълон мекунад.
     * Идемпотентӣ аз худи сервис меояд — даъвати такрорӣ ҳамон сатрро
     * бетағйир бармегардонад.
     */
    issueInvoice(invoiceId: UUID): Promise<PlatformInvoiceRow> {
      return http.post<PlatformInvoiceRow>(`${PLATFORM_INVOICES_ROOT}${invoiceId}/issue/`, {});
    },

    /** `POST /platform/invoices/{id}/void/` — сабаб ҲАТМИСТ (400 бе он). */
    voidInvoice(invoiceId: UUID, body: PlatformVoidInvoiceBody): Promise<PlatformInvoiceRow> {
      return http.post<PlatformInvoiceRow>(`${PLATFORM_INVOICES_ROOT}${invoiceId}/void/`, body);
    },

    /**
     * `POST /platform/payments/` — сабти боҷи бонкии ВОҚЕӢ.
     *
     * ДУ қулфи такрор: ҷуфти `(provider, external_id)` дар БАЗА ягона аст
     * (409 `billing_payment_already_processed`) ва `Idempotency-Key` дар
     * HTTP. Якумӣ вақте кор мекунад, ки оператор рақами амалиёти бонкиро
     * донад; дуюмӣ ҳамеша.
     */
    recordPayment(
      body: PlatformPaymentCreateBody,
      idempotencyKey?: string
    ): Promise<PlatformPaymentRow> {
      return http.post<PlatformPaymentRow>(PLATFORM_PAYMENTS_ROOT, body, idempotencyKey);
    },

    /**
     * `POST /platform/payments/{id}/confirm/` — `pending` → `succeeded`.
     *
     * *** ЧАРО БЕ `Idempotency-Key`, ДАР ҲОЛЕ КИ `recordPayment` БО ОН АСТ ***
     * Ин ду амал ду хатари ГУНОГУН доранд. `recordPayment` ҳуҷҷати НАВ
     * месозад ва такрори он ду пардохти ҷудо медиҳад — он ҷо калид ягона
     * ҳимоя аст. `confirm` бошад сатри МАВҶУДАРО пеш мебарад ва
     * `services_billing.confirm_payment` онро бо `select_for_update` мегирад
     * ва пардохти аллакай `succeeded`-ро БЕТАҒЙИР бармегардонад. Яъне ду
     * ҷадвали браузер, зеркунии дукарата ва такрори шабакавӣ ҳама ҳамон як
     * натиҷа медиҳанд. Калиди ҳатмӣ ин ҷо ба саволи ДИГАР ҷавоб медод
     * (такрори ДАРХОСТ, на такрори АМАЛ) ва фоидаи нав намеовард.
     *
     * Бадан НАДОРАД: view `request=None` эълон мекунад — ҳамон қолиби
     * `issueInvoice`.
     */
    confirmPayment(paymentId: UUID): Promise<PlatformPaymentRow> {
      return http.post<PlatformPaymentRow>(`${PLATFORM_PAYMENTS_ROOT}${paymentId}/confirm/`, {});
    },

    /**
     * `POST /platform/payments/{id}/reject/` — `pending` → `failed`.
     *
     * Сабаб ҲАТМИСТ (400 бе он) ва пардохти радшуда ҲАЗФ намешавад: ҳазф
     * калиди такрорро озод мекард ва ҳамон эъломияи бардурӯғ метавонист
     * беохир такрор шавад, бе ҳеҷ из.
     */
    rejectPayment(paymentId: UUID, body: PlatformPaymentReasonBody): Promise<PlatformPaymentRow> {
      return http.post<PlatformPaymentRow>(
        `${PLATFORM_PAYMENTS_ROOT}${paymentId}/reject/`,
        body
      );
    },

    /**
     * `POST /platform/payments/{id}/refund/` — `succeeded` → `refunded`.
     *
     * Танҳо баргардонидани ПУРРА: гранулярияи `refund_payment` худи пардохт
     * аст, на маблағ — аз ин рӯ бадан ҳеҷ `amount` надорад ва мизоҷ онро
     * ихтироъ намекунад.
     */
    refundPayment(paymentId: UUID, body: PlatformPaymentReasonBody): Promise<PlatformPaymentRow> {
      return http.post<PlatformPaymentRow>(
        `${PLATFORM_PAYMENTS_ROOT}${paymentId}/refund/`,
        body
      );
    },
  };
}

export type PlatformBillingApi = ReturnType<typeof createPlatformBillingApi>;

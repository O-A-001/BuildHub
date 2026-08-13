// Биллинги ПЛАТФОРМА — обунаҳо, ҳисобномаҳо, пардохтҳо ва ҷамъбаст (11.19).
//
// *** ⚠ ҲАР ЧОР ЭНДПОИНТ ТАНҲО ХОНИШ АСТ ⚠ ***
// `views_platform_billing._BillingReadView` аз `ReadOnlyPlatformPermission`
// мерос мегирад: ҳар методи ғайри-SAFE фавран рад мешавад, ҳатто агар рӯзе
// касе `post()` илова кунад. Тағйири ҳисобнома ва пардохт аз
// `apps/subscriptions/services_billing` мегузарад — панҷ инварианти молиявӣ
// дар ЯК ҷо — ва сарҳади он TENANT-ӣ аст (`/api/v1/subscriptions/**`,
// `/api/v1/billing/**`).
//
// Аз ин рӯ дар ин файл ҲЕҶ методи `post`/`patch` НЕСТ ва ин набудани ошкор
// аст: `change-plan`, `cancel`, `reactivate`, `mark-paid`, `void` дар
// сарҳади платформа УМУМАН вуҷуд надоранд. Саҳифаҳо ба ҷои тугмаи мутатсия
// истиноди «Кушодани ширкат» медиҳанд.
//
// *** ЧАРО ЧОР МЕТОД ДАР ЯК ФАЙЛ ***
// Онҳо ЯК дарвоза доранд (`platform.billing_manage`) ва ҳамеша якҷоя дида
// мешаванд: оператори биллинг аз ҷамъбаст ба рӯйхат ва баръакс мегузарад.
// Тақсим ба чор файл чор docstring-и «ин ҷо мутатсия нест»-ро талаб мекард.

import type {
  Paginated,
  PlatformBillingSummary,
  PlatformInvoiceFilters,
  PlatformInvoiceRow,
  PlatformPaymentFilters,
  PlatformPaymentRow,
  PlatformSubscriptionFilters,
  PlatformSubscriptionRow,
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
  };
}

export type PlatformBillingApi = ReturnType<typeof createPlatformBillingApi>;

// Типҳои analytics-и модули таъминот (Phase 6.9).
//
// САРЧАШМА: `backend/apps/procurement/views_analytics.py` (serializer-ҳои
// ҳуҷҷатии OpenAPI) + `services_analytics.py` (шакли ВОҚЕИИ ҷавоб — dict-и
// қабати service). Роҳҳо: `ANALYTICS_URLPATTERNS` — `analytics/summary/`,
// `analytics/suppliers/`, `analytics/purchase-orders/`.
//
// *** ЧАРО РАҚАМҲОИ ҲИСОБШУДА САТРАНД ***
// Ҳамон қарордоди Phase 5: пул ва фоиз дар қабати service `Decimal` мебошанд
// ва ҳамчун САТРи квантизатсияшуда меоянд (`_money` → 0.01, `_rate` → 0.0001,
// `_days` → 0.01). Шумораҳои оддӣ `IntegerField` мемонанд.
//
// *** ЧАРО ДАВРАИ ПЕШФАРЗ НЕСТ ***
// `date_from`/`date_to` ихтиёрианд ва пешфарз НАДОРАНД: фармоиши кушодаи соли
// гузашта маҳз ҳамон рақамест, ки dashboard бояд нишон диҳад (docstring-и
// `services_analytics`).

import type { DecimalString, ISODate, ISODateTime, UUID } from "./common";
import type { PurchaseOrderStatus } from "./orders";

// =============================================================================
// Филтрҳо
// =============================================================================
/**
 * `views_analytics.ProcurementAnalyticsQuerySerializer` — query-string.
 *
 * `type` аст, на `interface` — ҳамон дарси `ProcurementListParams`:
 * `ApiClient.buildQuery` танҳо alias-и типи объектро мепазирад.
 */
export type ProcurementAnalyticsQuery = {
  date_from?: ISODate;
  date_to?: ISODate;
  project?: UUID;
  supplier?: UUID;
};

/**
 * `views_analytics.ProcurementAnalyticsFiltersSerializer` — ЭХОи филтрҳои
 * ТАТБИҚШУДА (на вариантҳои интихоб — дарси Phase 4.5).
 */
export interface ProcurementAnalyticsAppliedFilters {
  project: string | null;
  supplier: string | null;
}

/** Печонаи ҳар се ҷавоб (`services_analytics._envelope`). */
export interface ProcurementAnalyticsEnvelope {
  date_from: ISODate | null;
  date_to: ISODate | null;
  generated_at: ISODateTime;
  filters: ProcurementAnalyticsAppliedFilters;
}

// =============================================================================
// SUMMARY — `GET /procurement/analytics/summary/`
// =============================================================================
/**
 * `views_analytics.ProcurementSummarySerializer`.
 *
 * ЯГОНА endpoint-и КЭШШАВАНДА; `cached` ошкоро мегӯяд, ки рақамҳо аз кэш
 * омадаанд (кӯҳнагии ҳадди аксар = TTL).
 */
export interface ProcurementSummary extends ProcurementAnalyticsEnvelope {
  cached: boolean;
  open_purchase_requests: number;
  /** PR-и `in_review` + PO-и `submitted` — ҳарду навбати тасдиқ. */
  pending_approvals: number;
  active_rfqs: number;
  quotations_awaiting: number;
  /** Ҷамъи PO-ҳои ғайрибекоршуда — Decimal ҳамчун сатр. */
  purchase_order_total: DecimalString;
  overdue_purchase_orders: number;
  partial_deliveries: number;
  rejected_receipts: number;
}

// =============================================================================
// SUPPLIERS — `GET /procurement/analytics/suppliers/`
// =============================================================================
/**
 * `views_analytics.ProcurementSupplierRowSerializer` — сифати як
 * таъминкунанда, ҲАМААШ деривативӣ аз GRN/PO (на баҳои дастӣ).
 */
export interface ProcurementSupplierRow {
  supplier_id: string;
  name: string;
  receipts: number;
  /** Ҳиссаи GRN-ҳои саривақтӣ — сатри 0…1 (квант 0.0001). */
  on_time_rate: DecimalString;
  acceptance_rate: DecimalString;
  rejection_rate: DecimalString;
  /** `null`, агар ягон фармоиши issued-дор набошад — миёна бе сатр дурӯғ мебуд. */
  average_lead_time_days: DecimalString | null;
  active_contracts: number;
  expiring_contracts: number;
  next_contract_expiry: ISODate | null;
}

/** `views_analytics.ProcurementSupplierAnalyticsSerializer`. */
export interface ProcurementSupplierAnalytics extends ProcurementAnalyticsEnvelope {
  suppliers: ProcurementSupplierRow[];
}

// =============================================================================
// PURCHASE ORDERS — `GET /procurement/analytics/purchase-orders/`
// =============================================================================
/** `views_analytics.ProcurementOrderMonthSerializer` — сатри як моҳ. */
export interface ProcurementOrderMonthRow {
  /** Рӯзи аввали моҳ (`TruncMonth`); `null` барои сабтҳои бе сана. */
  month: ISODate | null;
  orders: number;
  amount: DecimalString;
}

/**
 * `views_analytics.ProcurementOrderAnalyticsSerializer`.
 *
 * `by_status` ҲАМАИ ҳолатҳои `PurchaseOrder.Status`-ро дорад (сифрҳо ҳам) —
 * service онро аз `Status.values` месозад, бинобар ин Record пурра аст.
 */
export interface ProcurementOrderAnalytics extends ProcurementAnalyticsEnvelope {
  total: number;
  /** Танҳо ҳолатҳои ғайрибекоршуда ба ҷамъ дохил мешаванд. */
  total_amount: DecimalString;
  by_status: Record<PurchaseOrderStatus, number>;
  by_month: ProcurementOrderMonthRow[];
}

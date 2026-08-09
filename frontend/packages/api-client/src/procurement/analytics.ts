// API-и analytics-и таъминот — `/procurement/analytics/*` (Phase 6.9).
//
// *** РОҲҲО АЗ КУҶО МЕОЯНД ***
// `apps/procurement/views_analytics.ANALYTICS_URLPATTERNS` онҳоро эълон
// мекунад ва `urls.py` ҳамон рӯйхатро ПЕШ аз `router.urls` дохил мекунад
// (ҳамон намунаи construction Phase 5) — вагарна `DefaultRouter` сегменти
// собити `analytics`-ро ҳамчун `pk` мегирифт ва саҳифа 404 мешуд.
//
// Query params аз `ProcurementAnalyticsQuerySerializer`/`build_query`:
// date_from, date_to, project, supplier — ҳамаашон ихтиёрӣ, давраи пешфарз
// НЕСТ. ID-и бегона ё нобуда 404 медиҳад (қарордоди errors.md §14), на
// натиҷаи холии гумроҳкунанда.

import type {
  ProcurementAnalyticsQuery,
  ProcurementOrderAnalytics,
  ProcurementSummary,
  ProcurementSupplierAnalytics,
} from "@buildhub/types";
import { PROCUREMENT_ROOT, type ProcurementHttp } from "./http";

const ANALYTICS = `${PROCUREMENT_ROOT}analytics/`;

export function createProcurementAnalyticsApi(http: ProcurementHttp) {
  return {
    /**
     * Сарлавҳаи dashboard — ЯГОНА endpoint-и КЭШШАВАНДА.
     *
     * `response.cached` ошкоро мегӯяд, ки рақамҳо аз кэш омадаанд
     * (кӯҳнагии ҳадди аксар = TTL-и муштараки Phase 5).
     */
    summary(params?: ProcurementAnalyticsQuery): Promise<ProcurementSummary> {
      return http.get<ProcurementSummary>(`${ANALYTICS}summary/`, { ...params });
    },

    /** Сифати таъминкунандагон — ҳамааш деривативӣ аз GRN/PO, на баҳои дастӣ. */
    suppliers(params?: ProcurementAnalyticsQuery): Promise<ProcurementSupplierAnalytics> {
      return http.get<ProcurementSupplierAnalytics>(`${ANALYTICS}suppliers/`, { ...params });
    },

    /** PO аз рӯи ҳолат ва моҳ — тиреза аз рӯи санаи САБТ (`created_at`). */
    purchaseOrders(params?: ProcurementAnalyticsQuery): Promise<ProcurementOrderAnalytics> {
      return http.get<ProcurementOrderAnalytics>(`${ANALYTICS}purchase-orders/`, { ...params });
    },
  };
}

export type ProcurementAnalyticsApi = ReturnType<typeof createProcurementAnalyticsApi>;

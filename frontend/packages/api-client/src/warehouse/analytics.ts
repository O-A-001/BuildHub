// API-и analytics-и анбор — `/warehouse/analytics/*` (Phase 6.9).
//
// *** РОҲҲО АЗ КУҶО МЕОЯНД ***
// `apps/warehouse/views_analytics.ANALYTICS_URLPATTERNS` онҳоро эълон мекунад
// ва `urls.py` ҳамон рӯйхатро ПЕШ аз `router.urls` дохил мекунад (сегменти
// собити `analytics` набояд ба `DefaultRouter` ҳамчун `pk` афтад).
//
// Query params аз `WarehouseAnalyticsQuerySerializer`/`build_query`:
// date_from, date_to, warehouse, project, material — ҳамаашон ихтиёрӣ.
// ID-и бегона ё нобуда 404 медиҳад (қарордоди errors.md §14).

import type {
  WarehouseAnalyticsQuery,
  WarehouseConsumptionAnalytics,
  WarehouseMovementAnalytics,
  WarehouseStockAnalytics,
} from "@buildhub/types";
import { WAREHOUSE_ROOT, type WarehouseHttp } from "./http";

const ANALYTICS = `${WAREHOUSE_ROOT}analytics/`;

export function createWarehouseAnalyticsApi(http: WarehouseHttp) {
  return {
    /**
     * Сарлавҳаи dashboard-и анбор — ЯГОНА endpoint-и КЭШШАВАНДА.
     *
     * «Кам»/«тамом» дар сатҳи МАВОД ҳисоб мешавад, на slot; `cached` кӯҳнагии
     * эҳтимолиро ошкоро нишон медиҳад.
     */
    stock(params?: WarehouseAnalyticsQuery): Promise<WarehouseStockAnalytics> {
      return http.get<WarehouseStockAnalytics>(`${ANALYTICS}stock/`, { ...params });
    },

    /** Истеъмол аз рӯи лоиҳа/мавод/моҳ — танҳо ҳисоботҳои submitted/approved. */
    consumption(params?: WarehouseAnalyticsQuery): Promise<WarehouseConsumptionAnalytics> {
      return http.get<WarehouseConsumptionAnalytics>(`${ANALYTICS}consumption/`, { ...params });
    },

    /**
     * Ҳаракатҳои ПОСТШУДА аз рӯи навъ/рӯз.
     *
     * Бе давра тирезаи 30-рӯза гирифта мешавад; марзҳои воқеӣ дар
     * `window_from`/`window_to` эхо мешаванд.
     */
    movements(params?: WarehouseAnalyticsQuery): Promise<WarehouseMovementAnalytics> {
      return http.get<WarehouseMovementAnalytics>(`${ANALYTICS}movements/`, { ...params });
    },
  };
}

export type WarehouseAnalyticsApi = ReturnType<typeof createWarehouseAnalyticsApi>;

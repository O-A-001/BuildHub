// API-и analytics-и таҷҳизот — `/equipment/analytics/` (Phase 6.9).
//
// *** ЧАРО ЯК МЕТОД ***
// Backend қасдан ЯК endpoint дорад (`views_analytics.ANALYTICS_URLPATTERNS`):
// парки таҷҳизот аз ҳашт домени сохтмон хурдтар аст ва тақсим ба чанд роҳ
// танҳо чанд бор permission ва serializer медод. Роҳ, мисли construction,
// ПЕШ аз `router.urls` сабт мешавад, то `DefaultRouter` сегменти `analytics`-ро
// ҳамчун `pk` нагирад.
//
// Query params аз `EquipmentAnalyticsQuerySerializer`: project, category —
// давра НЕСТ, overview ҳолати ҲОЗИРА аст. ID-и бегона ё нобуда 404 медиҳад.

import type { EquipmentAnalytics, EquipmentAnalyticsQuery } from "@buildhub/types";
import { EQUIPMENT_ROOT, type EquipmentHttp } from "./http";

export function createEquipmentAnalyticsApi(http: EquipmentHttp) {
  return {
    /**
     * Utilization, корношоямӣ, хизматрасонии дермонда ва таъинҳо — ҳамааш дар
     * ЯК ҷавоби кэшдор; `cached` кӯҳнагии эҳтимолиро ошкоро нишон медиҳад.
     */
    overview(params?: EquipmentAnalyticsQuery): Promise<EquipmentAnalytics> {
      return http.get<EquipmentAnalytics>(`${EQUIPMENT_ROOT}analytics/`, { ...params });
    },
  };
}

export type EquipmentAnalyticsApi = ReturnType<typeof createEquipmentAnalyticsApi>;

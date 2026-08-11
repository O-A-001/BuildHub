// Тренди ченакҳо (Phase 10.9 — §82, §136).
//
// Роҳҳо аз `views_trends.EXECUTIVE_TREND_URLPATTERNS`:
// `trends/metrics/` ва `trends/`.
//
// *** ЧАРО РӮЙХАТИ ЧЕНАКҲО АЗ СЕРВЕР МЕОЯД ***
// `ExecutiveTrendMetricsView` ченаки домени МАНЪШУДАро аз рӯйхат мебарорад.
// Агар UI рӯйхати собити худро месохт, роҳбар тугмаеро мебинад, ки ҳамеша
// 403 медиҳад — ҳамон қоидаи `report_catalog`.

import type {
  ExecutiveQueryParams,
  ExecutiveTrend,
  ExecutiveTrendMetricList,
  ExecutiveTrendParams,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { EXECUTIVE_ROOT, type ExecutiveHttp } from "./http";

export function createExecutiveTrendsApi(http: ExecutiveHttp) {
  return {
    /**
     * `GET /executive/trends/metrics/` — реестри ченакҳои ДАСТРАС.
     *
     * Ҷавоб `windows` низ мебарад: тирезаҳо низ дар backend эълон мешаванд ва
     * такрори `["7d","30d","90d","12m"]` дар UI ду манбаи ҳақиқат месохт.
     */
    metrics: (params?: ExecutiveQueryParams) =>
      http.get<ExecutiveTrendMetricList>(
        `${EXECUTIVE_ROOT}trends/metrics/`,
        params as QueryParams | undefined
      ),

    /**
     * `GET /executive/trends/?metric=&window=` — §82.
     *
     * `metric` ҲАТМИСТ ва аз реестр меояд. Ченаки ношинос 400, тирезаи
     * ношинос 422 ва ченаки МАНЪШУДА 403 мегирад — ҳар се дар сервер.
     */
    trend: (params: ExecutiveTrendParams & ExecutiveQueryParams) =>
      http.get<ExecutiveTrend>(`${EXECUTIVE_ROOT}trends/`, params as unknown as QueryParams),
  };
}

export type ExecutiveTrendsApi = ReturnType<typeof createExecutiveTrendsApi>;

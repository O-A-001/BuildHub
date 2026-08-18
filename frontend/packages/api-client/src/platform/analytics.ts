// Аналитикаи ПЛАТФОРМА — `GET /platform/analytics/` (Phase 11.32).
//
// *** ЧАРО ИН ФАЙЛ ТО ҲОЛО НАБУД ***
// Сарҳад дар backend пурра навишта, тестшуда ва дар `openapi.yaml` буд, вале
// ҳеҷ файли мизоҷ онро намедонист — `grep analytics` дар `apps/super-admin`
// сифр медод. Тести қарордоди ин домен ҳамон қарзро ОШКОРО сабт карда буд
// («роҳи ягонаи backend, ки консол ҳанӯз намепӯшонад, `analytics/` мебошад»).
// Phase 17 онро мебандад ва он эзоҳ низ нав шуд.
//
// *** ЯК МЕТОД, ЯК ДАРХОСТ ***
// Backend ҳамаи ҳашт метрикаро дар ЯК ҷавоб мефиристад (`platform_analytics`)
// ва ин қасдан: қаторҳо, conversion ва churn ба ҳамон тирезаи `months` такя
// мекунанд ва ду дархости ҷудо метавонистанд ду тирезаи гуногун диҳанд.

import type { PlatformAnalytics, PlatformAnalyticsFilters } from "@buildhub/types";
import { PLATFORM_ANALYTICS_ROOT, type PlatformHttp } from "./http";

export function createPlatformAnalyticsApi(http: PlatformHttp) {
  return {
    /**
     * `GET /platform/analytics/?months=` — 1..36, пешфарз 12.
     *
     * `get`, на `getList`: view объекти оддӣ бармегардонад ва ҳеҷ
     * `DefaultPageNumberPagination` надорад.
     *
     * Қимати берун аз ҳудуд 400 (`out_of_range`) мегирад — даъваткунанда
     * танҳо қиматҳои тайёрро пешниҳод мекунад ва ҳисоби маҳаллиро такрор
     * НАМЕКУНАД.
     */
    get(filters: PlatformAnalyticsFilters = {}): Promise<PlatformAnalytics> {
      return http.get<PlatformAnalytics>(PLATFORM_ANALYTICS_ROOT, { months: filters.months });
    },
  };
}

export type PlatformAnalyticsApi = ReturnType<typeof createPlatformAnalyticsApi>;

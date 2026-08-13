// `GET /api/v1/platform/dashboard/` — метрикаҳои §16.

import type { PlatformDashboard } from "@buildhub/types";
import { PLATFORM_DASHBOARD_ROOT, type PlatformHttp } from "./http";

export function createPlatformDashboardApi(http: PlatformHttp) {
  return {
    /**
     * Снапшоти платформа.
     *
     * `get`, на `getList`: `PlatformDashboardView` як объекти оддӣ
     * бармегардонад ва ҳеҷ `DefaultPageNumberPagination` надорад. Даъвати
     * `getList` дар ҷои он `data.results`-и ҳамеша `undefined` медод ва
     * саҳифаи асосӣ ХОЛӢ менамуд.
     *
     * *** ИН ENDPOINT ДАРВОЗАИ УМУМИИ КОНСОЛ АСТ ***
     * Он ягона роҳест, ки танҳо `platform.access` талаб мекунад — яъне ҳар
     * се нақш онро мебинанд. Аз ин рӯ маҳз он барои санҷиши «оё ин корбар
     * умуман ба консол ҳақ дорад» истифода мешавад: 404 -> ҳақ нест,
     * 403 `platform_mfa_required` -> 2FA лозим.
     */
    get(): Promise<PlatformDashboard> {
      return http.get<PlatformDashboard>(PLATFORM_DASHBOARD_ROOT);
    },
  };
}

export type PlatformDashboardApi = ReturnType<typeof createPlatformDashboardApi>;

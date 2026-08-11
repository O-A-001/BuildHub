// Мизи корӣ, рӯйхати лоиҳаҳо, тафсилот ва муқоиса (Phase 10.3).
//
// Роҳҳо АЙНАН аз `views_dashboard.EXECUTIVE_DASHBOARD_URLPATTERNS` ва
// `urls.py` гирифта шудаанд.

import type {
  ExecutiveActionRequired,
  ExecutiveCompareResponse,
  ExecutiveDashboard,
  ExecutiveHealthOverrideEnvelope,
  ExecutiveHealthOverrideWriteBody,
  ExecutiveProjectDetail,
  ExecutiveProjectListResponse,
  ExecutiveQueryParams,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { EXECUTIVE_ROOT, type ExecutiveHttp } from "./http";

/** `ExecutiveQueryParams` ҳамчун `QueryParams`-и мизоҷ. */
function query(params?: ExecutiveQueryParams): QueryParams | undefined {
  return params as QueryParams | undefined;
}

export function createExecutiveDashboardApi(http: ExecutiveHttp) {
  return {
    /**
     * `GET /executive/dashboard/` — ҷамъбасти САБУК (§24, §95).
     *
     * Ин endpoint ҚАСДАН рӯйхати лоиҳаҳоро НАМЕДИҲАД: ҳар бахши мизи корӣ
     * дархости худро дорад, то саҳифа то тайёр шудани сангинтарин бахш
     * интизор нашавад.
     */
    summary: (params?: ExecutiveQueryParams) =>
      http.get<ExecutiveDashboard>(`${EXECUTIVE_ROOT}dashboard/`, query(params)),

    /** `GET /executive/dashboard/action-required/` — §26, §27. */
    actionRequired: (params?: ExecutiveQueryParams) =>
      http.get<ExecutiveActionRequired>(
        `${EXECUTIVE_ROOT}dashboard/action-required/`,
        query(params)
      ),
  };
}

export type ExecutiveDashboardApi = ReturnType<typeof createExecutiveDashboardApi>;

export function createExecutiveProjectsApi(http: ExecutiveHttp) {
  return {
    /** `GET /executive/projects/` — лоиҳаҳо бо саломатӣ ва KPI-и асосӣ (§91). */
    list: (params?: ExecutiveQueryParams) =>
      http.get<ExecutiveProjectListResponse>(`${EXECUTIVE_ROOT}projects/`, query(params)),

    /**
     * `GET /executive/projects/compare/?ids=a,b,c` — §22.
     *
     * `ids` ҳамчун МАССИВ гирифта мешавад ва ин ҷо бо вергул ҷамъ мешавад:
     * сохтани сатр дар ҳар саҳифа роҳи мустақими хатои «вергули изофӣ» буд.
     * Ҳудуди 2..10 дар СЕРВЕР санҷида мешавад (422), на ин ҷо.
     */
    compare: (ids: readonly string[], params?: ExecutiveQueryParams) =>
      http.get<ExecutiveCompareResponse>(`${EXECUTIVE_ROOT}projects/compare/`, {
        ...query(params),
        ids: ids.join(","),
      }),

    /** `GET /executive/projects/{id}/` — §129, §130. */
    detail: (projectId: UUID, params?: ExecutiveQueryParams) =>
      http.get<ExecutiveProjectDetail>(
        `${EXECUTIVE_ROOT}projects/${projectId}/`,
        query(params)
      ),

    /** `GET /executive/projects/{id}/health-override/` — ҳамеша лифофа. */
    healthOverride: (projectId: UUID) =>
      http.get<ExecutiveHealthOverrideEnvelope>(
        `${EXECUTIVE_ROOT}projects/${projectId}/health-override/`
      ),

    /**
     * `PUT /executive/projects/{id}/health-override/` — сохтан ё навсозӣ.
     *
     * `expectedVersion` ихтиёрист, зеро сатр метавонад ҲАНӮЗ вуҷуд надошта
     * бошад (аввалин бекоркунӣ). Ҳангоми навсозии сатри мавҷуда онро
     * ҲАТМАН диҳед — вагарна навиштани ҳамзамони ду роҳбар хомӯшона гум
     * мешавад (`_check_version` танҳо ҳангоми `expected is not None` кор
     * мекунад).
     */
    setHealthOverride: (
      projectId: UUID,
      body: ExecutiveHealthOverrideWriteBody,
      expectedVersion?: number
    ) =>
      http.put<ExecutiveHealthOverrideEnvelope>(
        `${EXECUTIVE_ROOT}projects/${projectId}/health-override/`,
        expectedVersion === undefined ? body : http.withVersion(body, expectedVersion)
      ),

    /** `DELETE /executive/projects/{id}/health-override/` — 204. */
    clearHealthOverride: (projectId: UUID) =>
      http.del(`${EXECUTIVE_ROOT}projects/${projectId}/health-override/`),
  };
}

export type ExecutiveProjectsApi = ReturnType<typeof createExecutiveProjectsApi>;

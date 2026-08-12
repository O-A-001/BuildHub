// Портфели лоиҳаҳо (Phase 10.2) — CRUD + идоракунии таркиб.
//
// Роҳҳо: `router.register("portfolios", ExecutivePortfolioViewSet)` +
// ду action-и `url_path`: `projects` (POST) ва
// `projects/(?P<project_id>[^/.]+)` (DELETE).
//
// Хониш `executive.view_portfolio`, навиштан `executive.manage_portfolio` —
// ду коди ҶУДО (ниг. docstring-и `views_portfolio.py`).

import type {
  ExecutivePortfolio,
  ExecutivePortfolioFilters,
  ExecutivePortfolioProjectBody,
  ExecutivePortfolioWriteBody,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { EXECUTIVE_ROOT, type ExecutiveHttp } from "./http";

const ROOT = `${EXECUTIVE_ROOT}portfolios/`;

export function createExecutivePortfoliosApi(http: ExecutiveHttp) {
  return {
    list: (params?: ExecutivePortfolioFilters) =>
      http.getList<ExecutivePortfolio>(ROOT, params as QueryParams | undefined),

    retrieve: (id: UUID) => http.get<ExecutivePortfolio>(`${ROOT}${id}/`),

    create: (body: ExecutivePortfolioWriteBody) => http.post<ExecutivePortfolio>(ROOT, body),

    /**
     * `PATCH /executive/portfolios/{id}/`.
     *
     * `expectedVersion` ҲАТМИСТ: `_check_version` версияро аз БАДАН мехонад
     * ва бе он ду роҳбар портфелро ҳамзамон таҳрир карда, тағйири
     * якдигарро хомӯшона гум мекарданд.
     */
    update: (id: UUID, body: Partial<ExecutivePortfolioWriteBody>, expectedVersion: number) =>
      http.patch<ExecutivePortfolio>(`${ROOT}${id}/`, http.withVersion(body, expectedVersion)),

    /**
     * `DELETE /executive/portfolios/{id}/` — ҳазфи НАРМ (204).
     *
     * `destroy`-и backend версияро НАМЕХОНАД, вале бадан ҳамон тавр
     * фиристода мешавад: агар рӯзе санҷиш илова шавад, мизоҷ аллакай тайёр
     * аст ва ҳеҷ саҳифа тағйир намеёбад.
     */
    remove: (id: UUID, expectedVersion: number) =>
      http.del(`${ROOT}${id}/`, { expected_version: expectedVersion }),

    /** `POST /executive/portfolios/{id}/projects/` — портфели НАВСОЗИШУДА бармегардад. */
    addProject: (id: UUID, body: ExecutivePortfolioProjectBody) =>
      http.post<ExecutivePortfolio>(`${ROOT}${id}/projects/`, body),

    /** `DELETE /executive/portfolios/{id}/projects/{projectId}/` — 204. */
    removeProject: (id: UUID, projectId: UUID) =>
      http.del(`${ROOT}${id}/projects/${projectId}/`),
  };
}

export type ExecutivePortfoliosApi = ReturnType<typeof createExecutivePortfoliosApi>;

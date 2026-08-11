// API-и Маркази назорати роҳбарият (Phase 10.2–10.4).
//
// Ҳамаи роҳҳо аз `EXECUTIVE_ROOT` сар мешаванд ва тести
// `__tests__/contract.test.ts` онҳоро бо `backend/apps/executive/urls.py` ва
// `views_*.py` дуҷониба муқоиса мекунад.
//
// Гурӯҳбандӣ ба ЧОР зерсоҳа меравад, ҳамон тавре ки backend endpoint-ҳоро
// тақсим кардааст (§95 — ҳеҷ endpoint-и вазнини «ҳама чиз дар як ҷавоб»):
//   dashboard  — ҷамъбаст ва «талаби амал»;
//   projects   — рӯйхат, тафсилот, муқоиса, бекоркунии саломатӣ;
//   kpis       — реестр ва қиматҳо;
//   portfolios — портфел ва таркиби он;
//   targets/preferences/savedViews — танзимот.

import {
  createExecutiveDashboardApi,
  createExecutiveProjectsApi,
} from "./dashboard";
import { type ExecutiveHttp } from "./http";
import { createExecutiveKpisApi } from "./kpis";
import { createExecutivePortfoliosApi } from "./portfolios";
import {
  createExecutivePreferencesApi,
  createExecutiveSavedViewsApi,
  createExecutiveTargetsApi,
} from "./settings";

export function createExecutiveApi(http: ExecutiveHttp) {
  return {
    /** `GET /executive/dashboard/` ва `…/action-required/`. */
    dashboard: createExecutiveDashboardApi(http),

    /** `/executive/projects/…` — рӯйхат, муқоиса, тафсилот, health-override. */
    projects: createExecutiveProjectsApi(http),

    /** `/executive/kpis/…` — реестр ва қиматҳо (ширкат/лоиҳа/портфел). */
    kpis: createExecutiveKpisApi(http),

    /** `/executive/portfolios/…` — CRUD + илова/хориҷи лоиҳа. */
    portfolios: createExecutivePortfoliosApi(http),

    /** `/executive/targets/…` — ҳадафҳои KPI. */
    targets: createExecutiveTargetsApi(http),

    /** `GET/PUT /executive/preferences/` — танзимоти ШАХСӢ. */
    preferences: createExecutivePreferencesApi(http),

    /** `/executive/saved-views/…` — филтрҳои нигоҳдошташуда. */
    savedViews: createExecutiveSavedViewsApi(http),
  };
}

export type ExecutiveApi = ReturnType<typeof createExecutiveApi>;

export type { ExecutiveHttp } from "./http";
export { EXECUTIVE_ROOT } from "./http";
export {
  createExecutiveDashboardApi,
  createExecutiveProjectsApi,
  type ExecutiveDashboardApi,
  type ExecutiveProjectsApi,
} from "./dashboard";
export { createExecutiveKpisApi, type ExecutiveKpisApi } from "./kpis";
export {
  createExecutivePortfoliosApi,
  type ExecutivePortfoliosApi,
} from "./portfolios";
export {
  createExecutivePreferencesApi,
  createExecutiveSavedViewsApi,
  createExecutiveTargetsApi,
  type ExecutivePreferencesApi,
  type ExecutiveSavedViewsApi,
  type ExecutiveTargetsApi,
} from "./settings";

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

import { createExecutiveAlertRulesApi, createExecutiveAlertsApi } from "./alerts";
import {
  createExecutiveDashboardApi,
  createExecutiveProjectsApi,
} from "./dashboard";
import { type ExecutiveHttp } from "./http";
import { createExecutiveInboxApi } from "./inbox";
import { createExecutiveKpisApi } from "./kpis";
import { createExecutivePortfoliosApi } from "./portfolios";
import { createExecutiveReportsApi } from "./reports";
import { createExecutiveRiskCategoriesApi, createExecutiveRisksApi } from "./risks";
import { createExecutiveSearchApi } from "./search";
import { createExecutiveSectionsApi } from "./sections";
import {
  createExecutivePreferencesApi,
  createExecutiveSavedViewsApi,
  createExecutiveTargetsApi,
} from "./settings";
import { createExecutiveTrendsApi } from "./trends";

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

    /** `/executive/risk-categories/…` — луғати категорияи хавф (§48). */
    riskCategories: createExecutiveRiskCategoriesApi(http),

    /** `/executive/risks/…` + `risk-matrix/` — феҳристи хавф (Phase 10.5). */
    risks: createExecutiveRisksApi(http),

    /** `/executive/alert-rules/…` + `alert-metrics/` — конструктори қоида (§111). */
    alertRules: createExecutiveAlertRulesApi(http),

    /** `/executive/alerts/…` — огоҳиҳо ва амалҳои ҳаёти онҳо (Phase 10.6). */
    alerts: createExecutiveAlertsApi(http),

    /** `GET /executive/inbox/` — Management Inbox (§66). */
    inbox: createExecutiveInboxApi(http),

    /** `/executive/dashboard/{sales|finance|…}/` — ҳашт бахши аналитикӣ. */
    sections: createExecutiveSectionsApi(http),

    /** `/executive/trends/…` — реестри ченакҳо ва худи тренд (§82, §136). */
    trends: createExecutiveTrendsApi(http),

    /** `GET /executive/search/` — ҷустуҷӯи умумӣ (§87, §135). */
    search: createExecutiveSearchApi(http),

    /** `/executive/reports/…` + `review/` — содирот ва бастаи чоп (§83, §84). */
    reports: createExecutiveReportsApi(http),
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
export {
  createExecutiveRiskCategoriesApi,
  createExecutiveRisksApi,
  type ExecutiveRiskCategoriesApi,
  type ExecutiveRisksApi,
} from "./risks";
export {
  createExecutiveAlertRulesApi,
  createExecutiveAlertsApi,
  type ExecutiveAlertRulesApi,
  type ExecutiveAlertsApi,
} from "./alerts";
export { createExecutiveInboxApi, type ExecutiveInboxApi } from "./inbox";
export { createExecutiveSectionsApi, type ExecutiveSectionsApi } from "./sections";
export { createExecutiveTrendsApi, type ExecutiveTrendsApi } from "./trends";
export { createExecutiveSearchApi, type ExecutiveSearchApi } from "./search";
export { createExecutiveReportsApi, type ExecutiveReportsApi } from "./reports";

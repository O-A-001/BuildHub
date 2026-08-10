// API-и analytics ва ҳисоботҳои содиротии молия (Phase 7.9) —
// `finance/analytics/*` ва `finance/reports/*`.
//
// *** РОҲҲО АЗ КУҶО МЕОЯНД ***
// `apps/finance/views_analytics.ANALYTICS_URLPATTERNS` ва
// `apps/finance/views_reports.REPORT_URLPATTERNS` онҳоро эълон мекунанд ва
// `urls.py` ҳамон ду рӯйхатро ПЕШ аз `router.urls` дохил мекунад (ҳамон
// намунаи construction/procurement) — вагарна `DefaultRouter` сегментҳои
// собити `analytics`/`reports`-ро ҳамчун `pk` мегирифт ва саҳифа 404 мешуд.
//
// Query params аз `FinanceAnalyticsQuerySerializer`: `date_from`, `date_to`,
// `project`, `cost_code` — ҳамаашон ихтиёрӣ (ғайр аз `project` дар
// `analytics/project/`). ID-и бегона ё нобуда 404 медиҳад (қарордоди
// errors.md §14), на натиҷаи холии гумроҳкунанда.

import type {
  FinanceActualsAnalytics,
  FinanceAlertsResponse,
  FinanceAnalyticsQuery,
  FinanceBudgetAnalytics,
  FinanceCashFlowAnalytics,
  FinanceChangeOrderAnalytics,
  FinanceCommitmentAnalytics,
  FinanceInvoiceAnalytics,
  FinancePortfolioAnalytics,
  FinanceProjectAnalytics,
  FinanceReportCatalog,
  FinanceReportQuery,
  FinanceReportSlug,
  FinanceVarianceAnalytics,
  UUID,
} from "@buildhub/types";
import { FINANCE_ROOT, type FinanceHttp } from "./http";

const ANALYTICS = `${FINANCE_ROOT}analytics/`;
const REPORTS = `${FINANCE_ROOT}reports/`;

/** `analytics/project/` -ро `project` ҲАТМӢ аст — 400 бе он. */
export type FinanceProjectAnalyticsQuery = FinanceAnalyticsQuery & { project: UUID };

export function createFinanceAnalyticsApi(http: FinanceHttp) {
  return {
    /**
     * Сарлавҳаи dashboard — ЯГОНА endpoint-и КЭШШАВАНДА.
     *
     * `response.cached` ошкоро мегӯяд, ки рақамҳо аз кэш омадаанд (кӯҳнагии
     * ҳадди аксар = TTL-и муштараки Phase 5/6).
     */
    portfolio(params?: FinanceAnalyticsQuery): Promise<FinancePortfolioAnalytics> {
      return http.get<FinancePortfolioAnalytics>(`${ANALYTICS}portfolio/`, { ...params });
    },

    /** Як лоиҳа + буриши кодҳо. Бе `project` ҷавоб маънои «портфел» медод. */
    project(params: FinanceProjectAnalyticsQuery): Promise<FinanceProjectAnalytics> {
      return http.get<FinanceProjectAnalytics>(`${ANALYTICS}project/`, { ...params });
    },

    /** Танҳо версияи `approved` — сатри draft план НЕСТ. */
    budget(params?: FinanceAnalyticsQuery): Promise<FinanceBudgetAnalytics> {
      return http.get<FinanceBudgetAnalytics>(`${ANALYTICS}budget/`, { ...params });
    },

    /** `cancelled` ҳисоб намешавад — ваъдаи бекоршуда пул нест. */
    commitments(params?: FinanceAnalyticsQuery): Promise<FinanceCommitmentAnalytics> {
      return http.get<FinanceCommitmentAnalytics>(`${ANALYTICS}commitments/`, { ...params });
    },

    /** ТАНҲО ченаки `actual` — омехтани `accrual`/`cash` ҳисоби дукарата аст. */
    actuals(params?: FinanceAnalyticsQuery): Promise<FinanceActualsAnalytics> {
      return http.get<FinanceActualsAnalytics>(`${ANALYTICS}actuals/`, { ...params });
    },

    /** `overdue` аз `today`-и дархост ҳисоб мешавад, на аз кэш. */
    invoices(params?: FinanceAnalyticsQuery): Promise<FinanceInvoiceAnalytics> {
      return http.get<FinanceInvoiceAnalytics>(`${ANALYTICS}invoices/`, { ...params });
    },

    /**
     * Ҷараёни пули ПОРТФЕЛ (моҳона).
     *
     * ЭЗОҲ: ин бо `forecast.cashFlow(projectId)` як чиз НЕСТ — он ҷадвали
     * ЯК лоиҳа бо `planned/actual/forecast` аст, ин ҷо се рақами дигар
     * (`invoiced/due/paid`) дар сатҳи ҳамаи лоиҳаҳо.
     */
    cashFlow(params?: FinanceAnalyticsQuery): Promise<FinanceCashFlowAnalytics> {
      return http.get<FinanceCashFlowAnalytics>(`${ANALYTICS}cash-flow/`, { ...params });
    },

    /** Бадтарин (VAC-и хурдтарин) аввал — рӯйхати кории роҳбар. */
    variance(params?: FinanceAnalyticsQuery): Promise<FinanceVarianceAnalytics> {
      return http.get<FinanceVarianceAnalytics>(`${ANALYTICS}variance/`, { ...params });
    },

    /** `applied_*` танҳо `implemented`-ро мешуморад — ваъда не, ФАКТ. */
    changeOrders(params?: FinanceAnalyticsQuery): Promise<FinanceChangeOrderAnalytics> {
      return http.get<FinanceChangeOrderAnalytics>(`${ANALYTICS}change-orders/`, { ...params });
    },

    /** Ҳамаи нӯҳ навъи огоҳӣ — ҳамон таърифҳое, ки Celery мехонад. */
    alerts(params?: FinanceAnalyticsQuery): Promise<FinanceAlertsResponse> {
      return http.get<FinanceAlertsResponse>(`${ANALYTICS}alerts/`, { ...params });
    },
  };
}

export function createFinanceReportsApi(http: FinanceHttp) {
  return {
    /** Каталог: кадом ҳисоботҳо ҳастанд ва кадом сутунҳо доранд. */
    catalog(): Promise<FinanceReportCatalog> {
      return http.get<FinanceReportCatalog>(REPORTS);
    },

    /**
     * URL-и боркашии файл.
     *
     * 【ЧАРО МЕТОДИ ХОНДАН НЕСТ】 ҷавоб `text/csv`/`xlsx` бо
     * `Content-Disposition: attachment` аст, на JSON — `FinanceHttp` онро
     * таҳлил карда наметавонад ва `JSON.parse` фавран мешикаст. Роҳ
     * бармегардонем, то UI онро ба `<a download>` ё `window.open` диҳад.
     * Иҷозат ҷудост: `finance.export`, на `finance.view`.
     */
    downloadPath(slug: FinanceReportSlug, params?: FinanceReportQuery): string {
      const search = new URLSearchParams();
      for (const [key, value] of Object.entries({ ...params })) {
        if (value !== undefined && value !== null && value !== "") {
          search.set(key, String(value));
        }
      }
      const query = search.toString();
      const suffix = query.length > 0 ? "?" + query : "";
      return `${REPORTS}${slug}/` + suffix;
    },
  };
}

export type FinanceAnalyticsApi = ReturnType<typeof createFinanceAnalyticsApi>;
export type FinanceReportsApi = ReturnType<typeof createFinanceReportsApi>;

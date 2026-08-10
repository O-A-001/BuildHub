// API-и analytics ва ҳисоботҳои содиротии workforce (Phase 8.9) —
// `workforce/analytics/*` ва `workforce/reports/*`.
//
// *** РОҲҲО АЗ КУҶО МЕОЯНД ***
// `apps/workforce/views_analytics.ANALYTICS_URLPATTERNS` ва
// `views_reports.REPORT_URLPATTERNS` онҳоро эълон мекунанд ва `urls.py`
// ҳамон ду рӯйхатро ПЕШ аз `router.urls` дохил мекунад — вагарна
// `DefaultRouter` сегменти `analytics`/`reports`-ро ҳамчун `pk` мегирифт.
//
// Query params аз `WorkforceAnalyticsQuerySerializer`: `date_from`,
// `date_to`, `project`, `date` (танҳо барои attendance) — ҳамаашон ихтиёрӣ.
// ID-и бегона ё нобуда 404 медиҳад, на натиҷаи холии гумроҳкунанда.

import type {
  WorkforceAnalyticsQuery,
  WorkforceAttendanceAnalytics,
  WorkforceComplianceAnalytics,
  WorkforceContractorsAnalytics,
  WorkforceHoursAnalytics,
  WorkforceLeaveAnalytics,
  WorkforceProductivityAnalytics,
  WorkforceProjectsAnalytics,
  WorkforceReportCatalog,
  WorkforceReportQuery,
  WorkforceReportSlug,
  WorkforceSummaryAnalytics,
  WorkforceTradesAnalytics,
} from "@buildhub/types";
import { WORKFORCE_ROOT, type WorkforceHttp } from "./http";

const ANALYTICS = `${WORKFORCE_ROOT}analytics/`;
const REPORTS = `${WORKFORCE_ROOT}reports/`;

export function createWorkforceAnalyticsApi(http: WorkforceHttp) {
  return {
    /**
     * Тасвири умумӣ — ЯГОНА endpoint-и КЭШШАВАНДА.
     *
     * `response.cached` ошкоро мегӯяд, ки рақамҳо аз кэш омадаанд.
     */
    summary(params?: WorkforceAnalyticsQuery): Promise<WorkforceSummaryAnalytics> {
      return http.get<WorkforceSummaryAnalytics>(`${ANALYTICS}summary/`, { ...params });
    },

    /** Тасвири ЯК рӯз; бе `?date=` рӯзи ҷории маҳаллӣ. */
    attendance(params?: WorkforceAnalyticsQuery): Promise<WorkforceAttendanceAnalytics> {
      return http.get<WorkforceAttendanceAnalytics>(`${ANALYTICS}attendance/`, { ...params });
    },

    /** Attendance ва timesheets ду манбаи ҶУДОянд — ҷамъ намешаванд. */
    hours(params?: WorkforceAnalyticsQuery): Promise<WorkforceHoursAnalytics> {
      return http.get<WorkforceHoursAnalytics>(`${ANALYTICS}hours/`, { ...params });
    },

    /** `roster` = таъиноти фаъол — манбаи ҳақиқати 8.4. */
    projects(params?: WorkforceAnalyticsQuery): Promise<WorkforceProjectsAnalytics> {
      return http.get<WorkforceProjectsAnalytics>(`${ANALYTICS}projects/`, { ...params });
    },

    /** Сатри `trade_id=null` кормандони бе касби асосианд. */
    trades(params?: WorkforceAnalyticsQuery): Promise<WorkforceTradesAnalytics> {
      return http.get<WorkforceTradesAnalytics>(`${ANALYTICS}trades/`, { ...params });
    },

    /** Танҳо пайвандҳои фаъол (ended_at NULL) ҳисоб мешаванд. */
    contractors(params?: WorkforceAnalyticsQuery): Promise<WorkforceContractorsAnalytics> {
      return http.get<WorkforceContractorsAnalytics>(`${ANALYTICS}contractors/`, { ...params });
    },

    /** Сертификат ва ҳуҷҷат: valid/expiring/expired. */
    compliance(params?: WorkforceAnalyticsQuery): Promise<WorkforceComplianceAnalytics> {
      return http.get<WorkforceComplianceAnalytics>(`${ANALYTICS}compliance/`, { ...params });
    },

    /** ҲЕҶ рейтинги фардӣ — танҳо сатҳи лоиҳа (қарори §80). */
    productivity(params?: WorkforceAnalyticsQuery): Promise<WorkforceProductivityAnalytics> {
      return http.get<WorkforceProductivityAnalytics>(`${ANALYTICS}productivity/`, {
        ...params,
      });
    },

    /** `pending` рӯйхати кории тасдиқкунанда аст. */
    leave(params?: WorkforceAnalyticsQuery): Promise<WorkforceLeaveAnalytics> {
      return http.get<WorkforceLeaveAnalytics>(`${ANALYTICS}leave/`, { ...params });
    },
  };
}

export function createWorkforceReportsApi(http: WorkforceHttp) {
  return {
    /** Каталог: кадом ҳисоботҳо ҳастанд ва кадом сутунҳо доранд. */
    catalog(): Promise<WorkforceReportCatalog> {
      return http.get<WorkforceReportCatalog>(REPORTS);
    },

    /**
     * URL-и боркашии файл.
     *
     * 【ЧАРО МЕТОДИ ХОНДАН НЕСТ】 ҷавоб `text/csv`/`xlsx` бо
     * `Content-Disposition: attachment` аст, на JSON — `WorkforceHttp` онро
     * таҳлил карда наметавонад. Роҳ бармегардонем, то UI онро ба
     * `<a download>` диҳад. Иҷозат ҷудост: `workforce.export`; PII дар файл
     * танҳо бо `workforce.view_sensitive`.
     */
    downloadPath(slug: WorkforceReportSlug, params?: WorkforceReportQuery): string {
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

export type WorkforceAnalyticsApi = ReturnType<typeof createWorkforceAnalyticsApi>;
export type WorkforceReportsApi = ReturnType<typeof createWorkforceReportsApi>;

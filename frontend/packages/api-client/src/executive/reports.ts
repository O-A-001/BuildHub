// Ҳисоботҳо ва бастаи баррасӣ (Phase 10.9 — §83, §84, §134).
//
// Роҳҳо аз `views_reports.EXECUTIVE_REPORT_URLPATTERNS`:
// `reports/`, `reports/{slug}/` ва `review/`.
//
// *** ЧАРО БОРКАШӢ МЕТОДИ ХОНДАН НАДОРАД ***
// Ҷавоби `reports/{slug}/` файли `text/csv`/`xlsx` бо
// `Content-Disposition: attachment` аст, на JSON — `ExecutiveHttp.get` онро
// `JSON.parse` мекард ва фавран мешикаст. Аз ин рӯ ҳамон қарори
// `finance.reports.downloadPath` такрор мешавад: клиент ТАНҲО РОҲ месозад ва
// UI онро ба `<a download>` медиҳад.
//
// *** ЧАРО `review/` ИҶОЗАТИ `export`-РО ТАЛАБ НАМЕКУНАД ***
// Он ҳеҷ файл намедиҳад ва ҳеҷ чиз аз система берун намебарорад — ҳамон
// маълумоти мизи корӣ, вале дар як ҷои сохторӣ. Ҳар бахши дохили он иҷозати
// ХУДРО дорад ва бахши манъшуда `null` мешавад.

import type {
  ExecutiveQueryParams,
  ExecutiveReportCatalog,
  ExecutiveReportDownloadParams,
  ExecutiveReportSlug,
  ExecutiveReview,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { EXECUTIVE_ROOT, type ExecutiveHttp } from "./http";

/**
 * Query-и роҳи боркашӣ: қиматҳои холӣ УМУМАН намераванд.
 *
 * `?project=` (холӣ) дар DRF ба `UUIDField` мерасид ва 400 медод — ҳамон
 * қоидаи `toExecutiveParams`-и саҳифаҳо, вале ин ҷо такрор мешавад, зеро роҳ
 * сатр аст ва аз `QueryParams`-и мизоҷ намегузарад.
 */
function searchSuffix(params?: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...params })) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query.length > 0 ? `?${query}` : "";
}

export function createExecutiveReportsApi(http: ExecutiveHttp) {
  return {
    /**
     * `GET /executive/reports/` — каталог бо сутунҳои НАМОЁН (§134).
     *
     * Иҷозат `executive.export` аст, на `executive.view`: худи каталог низ
     * ҳамонро талаб мекунад (`ExecutiveReportCatalogView`).
     */
    catalog: (params?: ExecutiveQueryParams) =>
      http.get<ExecutiveReportCatalog>(
        `${EXECUTIVE_ROOT}reports/`,
        params as QueryParams | undefined
      ),

    /** Роҳи НИСБИИ боркашӣ — ниг. docstring-и модул. */
    downloadPath: (
      slug: ExecutiveReportSlug | (string & {}),
      params?: ExecutiveQueryParams & ExecutiveReportDownloadParams
    ): string =>
      `${EXECUTIVE_ROOT}reports/${slug}/${searchSuffix(params as Record<string, unknown>)}`,

    /** `GET /executive/review/` — бастаи баррасӣ барои ЧОП (§84). */
    review: (params?: ExecutiveQueryParams) =>
      http.get<ExecutiveReview>(`${EXECUTIVE_ROOT}review/`, params as QueryParams | undefined),
  };
}

export type ExecutiveReportsApi = ReturnType<typeof createExecutiveReportsApi>;

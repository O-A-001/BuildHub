"use client";

// `/workforce/reports` — каталоги даҳ ҳисоботи содиротӣ (8.9).
//
// *** ЧАРО ГЕЙТИ САҲИФА `workforce.export` АСТ ***
// Худи КАТАЛОГ низ ҳамон иҷозатро талаб мекунад
// (`views_reports.EXPORT_PERMISSION`), на танҳо боркашӣ — бе он ҳатто
// дархост намефиристем ва сабабро ошкоро мегӯем.
//
// *** ЧАРО БОРКАШӢ ИСТИНОД АСТ, НА ДАРХОСТ ***
// Ҷавоб `text/csv`/`xlsx` бо `Content-Disposition: attachment` аст, на JSON —
// api-client танҳо РОҲ бармегардонад (`reports.downloadPath`) ва UI онро ба
// `<a download>` медиҳад. PII дар файл танҳо бо `workforce.view_sensitive`,
// вагарна маскшуда меояд — ин дар сарлавҳаи саҳифа ошкоро навишта шудааст.

import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { WORKFORCE_REPORT_FORMATS } from "@buildhub/types";
import type { WorkforceReportFormat } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WORKFORCE_NAMESPACES,
  WORKFORCE_PERMISSIONS,
  WorkforceEmptyState,
  WorkforceErrorState,
  WorkforceFilterField,
  WorkforceFilters,
  WorkforceGuard,
  WorkforceLoadingState,
  WorkforcePageHeader,
  panelStyle,
  useAnalyticsFilters,
  useReportCatalog,
  useWorkforceError,
  workforceColors,
  workforceDownloadHref,
  workforceRoutes,
} from "../../../features/workforce/insights";

function ReportsContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWorkforceError();

  const canExport = hasPermission(WORKFORCE_PERMISSIONS.export);
  const catalog = useReportCatalog(canExport);
  const { filters, setFilters, clear, activeCount, query } = useAnalyticsFilters();

  const [format, setFormat] = useState<WorkforceReportFormat>("csv");

  const formats = useMemo(
    () => (catalog.data?.formats.length ? catalog.data.formats : [...WORKFORCE_REPORT_FORMATS]),
    [catalog.data]
  );

  return (
    <div className="stack" style={{ gap: 20 }}>
      <WorkforcePageHeader
        title={t("workforce.reports.title")}
        backHref={workforceRoutes.home}
        backLabel={t("workforce.common.moduleName")}
        meta={
          <>
            <span>{t("workforce.reports.exportPermission")}</span>
            {/* PII: файл бе view_sensitive маскшуда меояд — корбар инро
                ПЕШ аз боркашӣ мебинад. */}
            <span>{t("workforce.reports.piiMasked")}</span>
          </>
        }
      />

      <WorkforceFilters activeCount={activeCount} onClear={clear}>
        <WorkforceFilterField label={t("workforce.common.field.startDate")}>
          <input
            type="date"
            value={filters.date_from}
            onChange={(event) => setFilters({ date_from: event.target.value })}
          />
        </WorkforceFilterField>
        <WorkforceFilterField label={t("workforce.common.field.endDate")}>
          <input
            type="date"
            value={filters.date_to}
            onChange={(event) => setFilters({ date_to: event.target.value })}
          />
        </WorkforceFilterField>
        <WorkforceFilterField label={t("workforce.common.field.project")}>
          <input
            type="text"
            value={filters.project}
            onChange={(event) => setFilters({ project: event.target.value })}
          />
        </WorkforceFilterField>
      </WorkforceFilters>

      <div className="row" style={{ gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
        <label className="stack" style={{ gap: 4, minWidth: 200 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("workforce.reports.format")}</span>
          <select
            id="report-format"
            value={format}
            onChange={(event) => setFormat(event.target.value as WorkforceReportFormat)}
          >
            {formats.map((item) => (
              <option key={item} value={item}>
                {t(`${WORKFORCE_NAMESPACES.reportFormat}.${item}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {catalog.error !== null && catalog.error !== undefined ? (
        <WorkforceErrorState
          message={errors.message(catalog.error)}
          requestId={errors.requestId(catalog.error)}
          requiredPermission={errors.requiredPermission(catalog.error)}
          onRetry={catalog.reload}
        />
      ) : catalog.loading || catalog.data === null ? (
        <WorkforceLoadingState rows={4} variant="panel" />
      ) : catalog.data.reports.length === 0 ? (
        <WorkforceEmptyState />
      ) : (
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
            gap: 12,
          }}
        >
          {catalog.data.reports.map((report) => {
            // Роҳ ҳамеша аз api-client меояд — филтрҳо ва формат ҳамон
            // калидҳое мешаванд, ки сервер интизор аст.
            const href = workforceDownloadHref(
              client.workforce.reports.downloadPath(report.slug, { ...query, format })
            );
            return (
              <li key={report.slug} style={{ ...panelStyle, display: "grid", gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 16 }}>
                  {t(`${WORKFORCE_NAMESPACES.reportSlug}.${report.slug}`)}
                </h2>

                <div className="stack" style={{ gap: 2 }}>
                  <span style={{ fontSize: 11, color: workforceColors.textMuted }}>
                    {t("workforce.reports.columns")}
                  </span>
                  <span style={{ fontSize: 12, color: workforceColors.textMuted }}>
                    {report.columns.join(", ")}
                  </span>
                </div>

                <a
                  className="bh-btn"
                  data-variant="secondary"
                  href={href}
                  download
                  data-slug={report.slug}
                  style={{ fontWeight: 600 }}
                >
                  {`${t("workforce.common.action.download")} · ${t(`${WORKFORCE_NAMESPACES.reportFormat}.${format}`)}`}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function WorkforceReportsPage() {
  return (
    <WorkforceGuard code={WORKFORCE_PERMISSIONS.export}>
      <ReportsContent />
    </WorkforceGuard>
  );
}

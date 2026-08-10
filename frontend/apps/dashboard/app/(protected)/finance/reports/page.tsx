"use client";

// `/finance/reports` — каталоги даҳ ҳисоботи содиротӣ (Phase 7.9).
//
// *** ЧАРО ГЕЙТИ САҲИФА `finance.export` АСТ, НА `finance.view` ***
// Худи КАТАЛОГ низ ҳамон иҷозатро талаб мекунад
// (`FinanceReportCatalogView.required_permission = EXPORT_PERMISSION`), на
// танҳо боркашӣ. Бо `finance.view` танҳо дархост 403 мегирифт ва корбар
// саҳифаи холии номафҳумро медид — бинобар ин мо ҳатто дархост
// намефиристем ва сабабро ошкоро мегӯем.
//
// *** ЧАРО БОРКАШӢ ИСТИНОД АСТ, НА ДАРХОСТ ***
// Ҷавоб `text/csv`/`xlsx` бо `Content-Disposition: attachment` мебошад, на
// JSON — `FinanceHttp` онро таҳлил карда наметавонад ва маҳз барои ҳамин
// api-client методи хондан НАДОРАД ва танҳо РОҲ бармегардонад
// (`reports.downloadPath`). UI онро ба `<a download>` медиҳад.

import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { FINANCE_REPORT_FORMATS } from "@buildhub/types/src/finance";
import type { FinanceReportFormat } from "@buildhub/types/src/finance";
import { useLocale } from "../../../locale";
import {
  FINANCE_NAMESPACES,
  FINANCE_PERMISSIONS,
  FinanceEmptyState,
  FinanceErrorState,
  FinanceFilters,
  FinanceGuard,
  FinanceLoadingState,
  FinancePageHeader,
  financeColors,
  financeDownloadHref,
  financeRoutes,
  panelStyle,
  useAnalyticsFilters,
  useFinanceError,
  useReportCatalog,
} from "../../../features/finance/insights";

function ReportsContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFinanceError();

  const canExport = hasPermission(FINANCE_PERMISSIONS.export);
  const catalog = useReportCatalog(canExport);
  const { filters, setFilters, clear, activeCount, query } = useAnalyticsFilters();

  const [format, setFormat] = useState<FinanceReportFormat>("csv");

  const formats = useMemo(
    () => (catalog.data?.formats.length ? catalog.data.formats : [...FINANCE_REPORT_FORMATS]),
    [catalog.data]
  );

  return (
    <div className="stack" style={{ gap: 20 }}>
      <FinancePageHeader
        title={t("finance.reports.title")}
        subtitle={t("finance.reports.subtitle")}
        backHref={financeRoutes.home}
        backLabel={t("finance.common.moduleName")}
        meta={
          <>
            <span>{t("finance.reports.permissionHint")}</span>
            <span>{t("finance.reports.auditHint")}</span>
          </>
        }
      />

      <FinanceFilters activeCount={activeCount} onClear={clear} summary={t("common.filter")}>
        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("finance.analytics.dateFrom")}</span>
          <input
            type="date"
            value={filters.date_from}
            onChange={(event) => setFilters({ date_from: event.target.value })}
          />
        </label>
        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("finance.analytics.dateTo")}</span>
          <input
            type="date"
            value={filters.date_to}
            onChange={(event) => setFilters({ date_to: event.target.value })}
          />
        </label>
        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("finance.common.field.project")}</span>
          <input
            type="text"
            value={filters.project}
            onChange={(event) => setFilters({ project: event.target.value })}
          />
        </label>
      </FinanceFilters>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("finance.reports.filtersHint")}
      </p>

      <div className="row" style={{ gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
        <label className="stack" style={{ gap: 4, minWidth: 200 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("finance.reports.format")}</span>
          <select
            id="report-format"
            value={format}
            onChange={(event) => setFormat(event.target.value as FinanceReportFormat)}
          >
            {formats.map((item) => (
              <option key={item} value={item}>
                {t(`${FINANCE_NAMESPACES.reportFormat}.${item}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {catalog.error !== null && catalog.error !== undefined ? (
        <FinanceErrorState
          message={errors.message(catalog.error)}
          requestId={errors.requestId(catalog.error)}
          requiredPermission={errors.requiredPermission(catalog.error)}
          onRetry={catalog.reload}
        />
      ) : catalog.loading || catalog.data === null ? (
        <FinanceLoadingState rows={4} variant="panel" />
      ) : catalog.data.reports.length === 0 ? (
        <FinanceEmptyState
          title={t("finance.reports.emptyTitle")}
          hint={t("finance.reports.emptyHint")}
        />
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
            const href = financeDownloadHref(
              client.finance.reports.downloadPath(report.slug, { ...query, format })
            );
            return (
              <li key={report.slug} style={{ ...panelStyle, display: "grid", gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 16 }}>
                  {t(`${FINANCE_NAMESPACES.reportSlug}.${report.slug}`)}
                </h2>

                <div className="stack" style={{ gap: 2 }}>
                  <span style={{ fontSize: 11, color: financeColors.textMuted }}>
                    {t("finance.reports.columns")}
                  </span>
                  <span style={{ fontSize: 12, color: financeColors.textMuted }}>
                    {report.columns.join(", ")}
                  </span>
                </div>

                <a
                  className="bhfi-focusable"
                  href={href}
                  download
                  data-slug={report.slug}
                  style={{ fontWeight: 600 }}
                >
                  {`${t("common.download")} · ${t(`${FINANCE_NAMESPACES.reportFormat}.${format}`)}`}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function FinanceReportsPage() {
  return (
    <FinanceGuard code={FINANCE_PERMISSIONS.export}>
      <ReportsContent />
    </FinanceGuard>
  );
}

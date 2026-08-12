"use client";

// `/executive/reports` — каталоги ҳисоботҳои содиротӣ (§83, §134).
//
// *** ЧАРО ГЕЙТИ САҲИФА `executive.export` АСТ, НА `executive.view` ***
// Худи КАТАЛОГ низ ҳамонро талаб мекунад
// (`ExecutiveReportCatalogView.get_required_permission`). Бо `executive.view`
// танҳо дархост 403 мегирифт ва корбар саҳифаи холии номафҳумро медид —
// бинобар ин мо ҳатто дархост намефиристем ва сабабро ошкоро мегӯем.
//
// *** ЧАРО БОРКАШӢ ИСТИНОД АСТ, НА ДАРХОСТ ***
// Ҷавоб `text/csv`/`xlsx` бо `Content-Disposition: attachment` мебошад, на
// JSON — `ExecutiveHttp` онро таҳлил карда наметавонад ва маҳз барои ҳамин
// api-client методи хондан НАДОРАД ва танҳо РОҲ бармегардонад.
//
// *** СУТУНҲОИ НАМОЁН (§134) ***
// `columns` маҳз он сутунҳоест, ки ҲАМИН дархосткунанда мегирад. Онҳо бо
// `executive.field.*` тарҷума мешаванд; сутуни бе тарҷума (масалан `kpi_code`)
// ҳамчун коди мошинӣ дар `<code>` мемонад — он айнан сарлавҳаи файли CSV аст.

import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  EXECUTIVE_REPORT_FORMATS,
  type ExecutiveReportCatalogItem,
  type ExecutiveReportFormat,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_PERMISSIONS,
  ExecutiveFilterField,
  ExecutiveGuard,
  ExecutivePageHeader,
  ExecutiveSectionState,
  controlStyle,
  executiveColors,
  panelStyle,
  useExecutiveError,
  useExecutiveQuery,
  withSignal,
} from "../shared";
import { ExecutiveFiltersBar, ExecutiveSubnav, useExecutiveFilters } from "../overview";
import { executiveDownloadHref } from "./routes";

/** Номи ҳисобот; slug-и ношинос номи серверии худро нигоҳ медорад. */
function reportTitle(t: (key: string) => string, item: ExecutiveReportCatalogItem): string {
  const key = `executive.reports.slug.${item.slug}`;
  const text = t(key);
  return text === key ? item.title : text;
}

/** Номи сутун; майдони бе тарҷума ҳамчун коди мошинӣ мемонад. */
function columnLabel(t: (key: string) => string, column: string): string {
  const key = `executive.field.${column}`;
  const text = t(key);
  return text === key ? column : text;
}

function ReportsContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useExecutiveError();

  const { filters, setFilters, params, key } = useExecutiveFilters();
  const [format, setFormat] = useState<ExecutiveReportFormat>("csv");

  const catalog = useExecutiveQuery(
    (signal) => withSignal(signal, () => client.executive.reports.catalog(params)),
    { deps: [key], keepPreviousData: true }
  );

  const formats = useMemo<readonly ExecutiveReportFormat[]>(
    () =>
      catalog.data !== null && catalog.data.formats.length > 0
        ? catalog.data.formats
        : EXECUTIVE_REPORT_FORMATS,
    [catalog.data]
  );

  const reports = catalog.data?.reports ?? [];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutiveSubnav />

      <ExecutivePageHeader
        title={t("executive.reports.title")}
        subtitle={t("executive.reports.subtitle")}
        meta={
          <>
            <span>{t("executive.reports.permissionHint")}</span>
            <span>{t("executive.reports.auditHint")}</span>
          </>
        }
      />

      <ExecutiveFiltersBar filters={filters} onChange={setFilters} disabled={catalog.loading} />

      <div className="row" style={{ gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
        <ExecutiveFilterField
          label={t("executive.reports.format")}
          htmlFor="executive-report-format"
        >
          {() => (
            <select
              id="executive-report-format"
              value={format}
              onChange={(event) => setFormat(event.target.value as ExecutiveReportFormat)}
              style={{ ...controlStyle(false), maxWidth: 220 }}
            >
              {formats.map((item) => (
                <option key={item} value={item}>
                  {t(`executive.reports.format.${item}`)}
                </option>
              ))}
            </select>
          )}
        </ExecutiveFilterField>
      </div>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("executive.reports.filtersHint")}
      </p>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("executive.reports.noPdf")}
      </p>

      <ExecutiveSectionState
        loading={catalog.loading && catalog.data === null}
        error={catalog.error}
        errorMessage={errors.message(catalog.error)}
        requestId={errors.requestId(catalog.error)}
        requiredPermission={errors.requiredPermission(catalog.error)}
        forbidden={errors.isForbidden(catalog.error)}
        onRetry={catalog.reload}
        empty={catalog.data !== null && reports.length === 0}
        emptyTitle={t("executive.reports.empty")}
        emptyHint={t("executive.reports.emptyHint")}
        loadingRows={4}
      >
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
          {reports.map((report) => {
            // Роҳ ҳамеша аз api-client меояд — филтрҳо ва формат ҳамон
            // калидҳое мешаванд, ки сервер интизор аст.
            const href = executiveDownloadHref(
              client.executive.reports.downloadPath(report.slug, { ...params, format })
            );
            return (
              <li key={report.slug} style={{ ...panelStyle, display: "grid", gap: 8, padding: 14 }}>
                <h2 style={{ margin: 0, fontSize: 15 }}>{reportTitle(t, report)}</h2>

                <div className="stack" style={{ gap: 2 }}>
                  <span style={{ fontSize: 11, color: executiveColors.textMuted }}>
                    {t("executive.reports.columns")}
                  </span>
                  <span style={{ fontSize: 12, color: executiveColors.textMuted }}>
                    {report.columns.map((column) => columnLabel(t, column)).join(", ")}
                  </span>
                </div>

                <a
                  className="bhx-focusable"
                  href={href}
                  download
                  data-slug={report.slug}
                  style={{ fontWeight: 600 }}
                >
                  {`${t("executive.reports.download")} · ${t(
                    `executive.reports.format.${format}`
                  )}`}
                </a>
              </li>
            );
          })}
        </ul>
      </ExecutiveSectionState>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("executive.reports.columnsHint")}
      </p>
    </div>
  );
}

/**
 * Гейти саҳифа: `executive.view` (дари модул) + `executive.export`.
 *
 * Ҳарду лозим аст — ҳамон ду зинаи `_BaseExecutiveView`: якум ба Марказ роҳ
 * медиҳад, дуюм ба СОДИРОТ.
 */
export function ExecutiveReportsView() {
  return (
    <ExecutiveGuard sectionCode={EXECUTIVE_PERMISSIONS.export}>
      <ReportsContent />
    </ExecutiveGuard>
  );
}

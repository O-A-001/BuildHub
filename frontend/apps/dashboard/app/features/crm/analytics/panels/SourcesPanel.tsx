"use client";

// Панели «Манбаъҳо» — `GET /crm/analytics/sources/`.
//
// *** САТРИ «НОМАЪЛУМ» ***
// Backend lead-ҳои бе манбаъро дар сатри `source: null, code: "unknown"` ҷамъ
// мекунад ва номи онро ба ТОҶИКӢ мефиристад («Номаълум»). Корбари ru/en он
// матнро мефаҳмид, вале дар байни матни забони худ. Барои ҳамин маҳз ин сатр аз
// i18n ном мегирад; сатрҳои дигар номи ШИРКАТро нигоҳ медоранд — он матни озод
// аст ва тарҷума кардан мумкин нест ва набояд.
//
// *** ТАРТИБ ***
// Сервер сатрҳоро бо тартиби реестр медиҳад (аз ҷумла манбаъҳои ғайрифаъол бо
// сифр). Барои хониш сатрҳо аз рӯи шумораи lead ба поён тартиб дода мешаванд —
// ин НАМОИШ аст, на тағйири маълумот: ҳеҷ сатр пинҳон намешавад, вагарна корбар
// намедонист, ки манбаи ӯ умуман дар рӯйхат ҳаст.
//
// Ҳамаи ҳиссаҳо ва миёнаҳо аз СЕРВЕР меоянд. Клиент танҳо таносуби геометрии
// сутунро ҳисоб мекунад.

import type { CrmAnalyticsSources, CrmSourceRow } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { ChartBars, type AnalyticsChartRow } from "../AnalyticsChart";
import { AnalyticsTable, type AnalyticsTableColumn } from "../AnalyticsTable";
import { EnvelopeNotice } from "../EnvelopeNotice";
import { AnalyticsPanel } from "../PanelState";
import { countRatio, maxCount } from "../math";
import type { AnalyticsFiltersState } from "../useAnalyticsFilters";
import { usePanelData } from "../usePanelData";
import { CountValue, MoneyValue, RateValue } from "../values";

/** Коди сатри «lead-ҳои бе манбаъ» — қарордоди `analytics_crm.sources`. */
const UNKNOWN_SOURCE_CODE = "unknown";

/** Оё ин ҳамон сатри ҷамъбастии «бе манбаъ» аст? */
export function isUnknownSource(row: CrmSourceRow): boolean {
  return row.source === null && row.code === UNKNOWN_SOURCE_CODE;
}

export function SourcesPanel({ filters }: { filters: AnalyticsFiltersState }) {
  const { t } = useLocale();
  const query = usePanelData<CrmAnalyticsSources>(filters, (api, params) => api.sources(params));

  const data = query.data;
  // Нусхабардорӣ ҳатмист: `sort` массиви аслиро тағйир медиҳад, ва он массиви
  // ҳамон объекти state-и `useCrmQuery` аст.
  const rows = (data?.sources ?? []).slice().sort((a, b) => b.lead_count - a.lead_count);
  const empty = rows.length === 0 || rows.every((row) => row.lead_count === 0);
  const maxLeads = maxCount(rows.map((row) => row.lead_count));

  /** Номи намоиш: сатри «номаълум» аз i18n, боқӣ — номи ширкат. */
  const sourceLabel = (row: CrmSourceRow): string => {
    if (isUnknownSource(row)) return t("crm.analytics.sources.unknown");
    return row.name === "" ? row.code : row.name;
  };

  const bars: AnalyticsChartRow[] = rows.map((row) => ({
    key: row.source ?? row.code,
    label: sourceLabel(row),
    value: <CountValue value={row.lead_count} />,
    ratio: countRatio(row.lead_count, maxLeads),
  }));

  const columns: ReadonlyArray<AnalyticsTableColumn<CrmSourceRow>> = [
    {
      key: "source",
      header: t("crm.analytics.sources.source"),
      rowHeader: true,
      render: (row) => (
        <span title={isUnknownSource(row) ? t("crm.analytics.sources.unknown.hint") : undefined}>
          {sourceLabel(row)}
        </span>
      ),
    },
    {
      key: "leadCount",
      header: t("crm.analytics.sources.leadCount"),
      hint: t("crm.analytics.sources.leadCount.hint"),
      align: "end",
      render: (row) => <CountValue value={row.lead_count} />,
    },
    {
      key: "qualifiedCount",
      header: t("crm.analytics.sources.qualifiedCount"),
      hint: t("crm.analytics.sources.qualifiedCount.hint"),
      align: "end",
      render: (row) => <CountValue value={row.qualified_count} />,
    },
    {
      key: "opportunityCount",
      header: t("crm.analytics.sources.opportunityCount"),
      hint: t("crm.analytics.sources.opportunityCount.hint"),
      align: "end",
      render: (row) => <CountValue value={row.opportunity_count} />,
    },
    {
      key: "reservationCount",
      header: t("crm.analytics.sources.reservationCount"),
      hint: t("crm.analytics.sources.reservationCount.hint"),
      align: "end",
      render: (row) => <CountValue value={row.reservation_count} />,
    },
    {
      key: "wonCount",
      header: t("crm.analytics.sources.wonCount"),
      hint: t("crm.analytics.sources.wonCount.hint"),
      align: "end",
      render: (row) => <CountValue value={row.won_count} />,
    },
    {
      key: "conversionRate",
      header: t("crm.analytics.sources.conversionRate"),
      hint: t("crm.analytics.sources.conversionRate.hint"),
      align: "end",
      render: (row) => <RateValue value={row.conversion_rate} />,
    },
    {
      key: "pipelineValue",
      header: t("crm.analytics.sources.pipelineValue"),
      hint: t("crm.analytics.sources.pipelineValue.hint"),
      align: "end",
      render: (row) => <MoneyValue value={row.pipeline_value} />,
    },
    {
      key: "averageDealValue",
      header: t("crm.analytics.sources.averageDealValue"),
      hint: t("crm.analytics.sources.averageDealValue.hint"),
      align: "end",
      render: (row) => <MoneyValue value={row.average_deal_value} />,
    },
  ];

  return (
    <AnalyticsPanel
      title={t("crm.analytics.sources.title")}
      description={t("crm.analytics.sources.cohortNotice")}
      loading={query.loading}
      error={query.error}
      onRetry={query.reload}
      empty={empty}
      emptyTitle={t("crm.analytics.sources.emptyTitle")}
      emptyHint={t("crm.analytics.sources.emptyHint")}
      meta={<EnvelopeNotice envelope={data} showTimezone={false} />}
    >
      <div className="stack" style={{ gap: 14 }}>
        <ChartBars rows={bars} />
        <AnalyticsTable
          caption={t("crm.analytics.sources.caption")}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.source ?? row.code}
        />
      </div>
    </AnalyticsPanel>
  );
}

export default SourcesPanel;

"use client";

// Панели «Қубур» — `GET /crm/analytics/pipeline/`.
//
// *** ТАЪРИФИ «СТАТСИОНАРӢ» АЗ СЕРВЕР МЕОЯД ***
// Ҳадди кӯҳнашавӣ танзимшаванда аст (`CRM_STALE_DEAL_DAYS`), бинобар ин ду
// ширкат ду таърифи гуногун доранд. Агар frontend матни «14 рӯз»-ро сахткод
// мекард, он барои ширкати дигар ДУРӮҒ мебуд. Ҷавоб ҳам рақам (`stale_days`) ва
// ҳам матни таъриф (`stale_definition`) дорад — ҳарду ошкоро нишон дода мешаванд.
//
// *** ЧАРО САТРИ ҶАМЪБАСТ НЕСТ ***
// Ҷамъи маблағҳо дар клиент ҳисоб намешавад: он рақами ҷамъбастӣ аллакай дар
// `summary.pipeline_value` бо ҳамон филтрҳо ҳисоб шудааст, ва ду манбаи ҳақиқат
// зуд ё дер аз ҳам мемонанд (масалан ҳангоми саҳифабандӣ ё табдили Decimal).
// Рақами сервер ҳақиқат аст.
//
// Дарозии сутун аз `total_value` меояд ва тавассути `decimalRatio` (BigInt)
// ҳисоб мешавад — маблағи калон дақиқиро гум намекунад ва тақсим ба сифр ба 0
// меафтад, на ба `NaN`.

import type { CrmAnalyticsPipeline, CrmPipelineStage } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { ChartBars, type AnalyticsChartRow } from "../AnalyticsChart";
import { AnalyticsTable, type AnalyticsTableColumn } from "../AnalyticsTable";
import { EnvelopeNotice } from "../EnvelopeNotice";
import { AnalyticsPanel } from "../PanelState";
import { crmColors } from "../../shared";
import { decimalRatio, maxDecimal } from "../math";
import type { AnalyticsFiltersState } from "../useAnalyticsFilters";
import { usePanelData } from "../usePanelData";
import { CountValue, DurationValue, MoneyValue } from "../values";

export function PipelinePanel({ filters }: { filters: AnalyticsFiltersState }) {
  const { t } = useLocale();
  const query = usePanelData<CrmAnalyticsPipeline>(filters, (api, params) => api.pipeline(params));

  const data = query.data;
  const stages = data?.stages ?? [];
  const empty = stages.length === 0 || stages.every((stage) => stage.deal_count === 0);
  const maxValue = maxDecimal(stages.map((stage) => stage.total_value));

  const bars: AnalyticsChartRow[] = stages.map((stage) => ({
    key: stage.stage.id,
    label: stage.stage.name,
    value: <MoneyValue value={stage.total_value} />,
    ratio: decimalRatio(stage.total_value, maxValue),
  }));

  const columns: ReadonlyArray<AnalyticsTableColumn<CrmPipelineStage>> = [
    {
      key: "stage",
      header: t("crm.analytics.pipeline.stage"),
      rowHeader: true,
      // `name` матни озоди ШИРКАТ аст — он тарҷума намешавад ва набояд шавад.
      render: (row) => row.stage.name,
    },
    {
      key: "dealCount",
      header: t("crm.analytics.pipeline.dealCount"),
      hint: t("crm.analytics.pipeline.dealCount.hint"),
      align: "end",
      render: (row) => <CountValue value={row.deal_count} />,
    },
    {
      key: "totalValue",
      header: t("crm.analytics.pipeline.totalValue"),
      hint: t("crm.analytics.pipeline.totalValue.hint"),
      align: "end",
      render: (row) => <MoneyValue value={row.total_value} />,
    },
    {
      key: "weightedValue",
      header: t("crm.analytics.pipeline.weightedValue"),
      hint: t("crm.analytics.pipeline.weightedValue.hint"),
      align: "end",
      render: (row) => <MoneyValue value={row.weighted_value} />,
    },
    {
      key: "averageValue",
      header: t("crm.analytics.pipeline.averageValue"),
      hint: t("crm.analytics.pipeline.averageValue.hint"),
      align: "end",
      render: (row) => <MoneyValue value={row.average_value} />,
    },
    {
      key: "averageAge",
      header: t("crm.analytics.pipeline.averageAgeDays"),
      hint: t("crm.analytics.pipeline.averageAgeDays.hint"),
      align: "end",
      render: (row) => <DurationValue value={row.average_age_days} unit="days" />,
    },
    {
      key: "staleCount",
      header: t("crm.analytics.pipeline.staleCount"),
      hint: t("crm.analytics.pipeline.staleCount.hint"),
      align: "end",
      render: (row) => <CountValue value={row.stale_count} />,
    },
    {
      key: "expectedClose",
      header: t("crm.analytics.pipeline.expectedCloseValue"),
      hint: t("crm.analytics.pipeline.expectedCloseValue.hint"),
      align: "end",
      render: (row) => <MoneyValue value={row.expected_close_value} />,
    },
  ];

  return (
    <AnalyticsPanel
      title={t("crm.analytics.pipeline.title")}
      loading={query.loading}
      error={query.error}
      onRetry={query.reload}
      empty={empty}
      emptyTitle={t("crm.analytics.pipeline.emptyTitle")}
      emptyHint={t("crm.analytics.pipeline.emptyHint")}
      meta={<EnvelopeNotice envelope={data} showTimezone={false} />}
    >
      <div className="stack" style={{ gap: 14 }}>
        <ChartBars rows={bars} />
        <AnalyticsTable
          caption={t("crm.analytics.pipeline.caption")}
          columns={columns}
          rows={stages}
          rowKey={(row) => row.stage.id}
        />
        {data === null ? null : (
          <p className="muted" style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
            {t("crm.analytics.pipeline.staleDays")}: {data.stale_days}
            {". "}
            <span title={t("crm.analytics.pipeline.staleCount.hint")}>
              {t("crm.analytics.pipeline.staleDefinition")}: {data.stale_definition}
            </span>
          </p>
        )}
      </div>
    </AnalyticsPanel>
  );
}

export default PipelinePanel;

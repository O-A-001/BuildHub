"use client";

// Панели «Ҷамъбаст» — дувоздаҳ рақами асосии `GET /crm/analytics/summary/`.
//
// *** ЧАРО ҲАР КОРТ АЛОМАТИ «ДАВРА» Ё «ҲОЗИРА» ДОРАД ***
// Ҷавоби `summary` ду навъи рақамро дар ЯК объект меорад: чор рақами давра
// (`new_leads`, `won_this_period`, `conversion_rate`) ва ҳашт snapshot-и лаҳзаи
// ҳозира. Бе аломат корбар давраро иваз мекунад, мебинад, ки танҳо се рақам
// ҳаракат кард, ва хулоса мебарорад, ки саҳифа вайрон аст. Аломат ин саволро
// пеш аз пайдо шуданаш мебандад.
//
// Рӯйхати метрикаҳо ҳамчун МАЪЛУМОТ эълон шудааст, на ҳамчун дувоздаҳ блоки
// такрории JSX: ҳамин тавр тартиб, калиди i18n ва навъи рақам дар як ҷо дида
// мешаванд ва фаромӯш кардани `hint`-и як метрика ғайриимкон аст.

import type { ReactNode } from "react";
import type { CrmAnalyticsSummary } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { EnvelopeNotice } from "../EnvelopeNotice";
import { MetricCard, MetricGrid, type MetricKind } from "../MetricCard";
import { AnalyticsPanel } from "../PanelState";
import type { AnalyticsFiltersState } from "../useAnalyticsFilters";
import { usePanelData } from "../usePanelData";
import { CountValue, MoneyValue, RateValue } from "../values";

interface SummaryMetric {
  /** Қисми охири калиди i18n: `crm.analytics.summary.<key>` ва `.hint`. */
  key: string;
  kind: MetricKind;
  render: (data: CrmAnalyticsSummary) => ReactNode;
}

/**
 * Тартиби намоиш маънои корӣ дорад: аввал он чизе, ки имрӯз амал талаб мекунад
 * (lead-ҳои нав, бе масъул, гарм, пайгирии гузашта), баъд ҷадвали рӯз, баъд
 * бандҳо, ва дар охир пул ва натиҷа.
 */
const SUMMARY_METRICS: readonly SummaryMetric[] = [
  { key: "newLeads", kind: "period", render: (d) => <CountValue value={d.new_leads} /> },
  {
    key: "unassignedLeads",
    kind: "snapshot",
    render: (d) => <CountValue value={d.unassigned_leads} />,
  },
  { key: "hotLeads", kind: "snapshot", render: (d) => <CountValue value={d.hot_leads} /> },
  {
    key: "overdueFollowups",
    kind: "snapshot",
    render: (d) => <CountValue value={d.overdue_followups} />,
  },
  {
    key: "todayActivities",
    kind: "snapshot",
    render: (d) => <CountValue value={d.today_activities} />,
  },
  { key: "todayShowings", kind: "snapshot", render: (d) => <CountValue value={d.today_showings} /> },
  { key: "activeHolds", kind: "snapshot", render: (d) => <CountValue value={d.active_holds} /> },
  {
    key: "expiringHolds",
    kind: "snapshot",
    render: (d) => <CountValue value={d.expiring_holds} />,
  },
  { key: "pipelineValue", kind: "snapshot", render: (d) => <MoneyValue value={d.pipeline_value} /> },
  {
    key: "weightedPipelineValue",
    kind: "snapshot",
    render: (d) => <MoneyValue value={d.weighted_pipeline_value} />,
  },
  { key: "wonThisPeriod", kind: "period", render: (d) => <CountValue value={d.won_this_period} /> },
  { key: "conversionRate", kind: "period", render: (d) => <RateValue value={d.conversion_rate} /> },
];

export function SummaryPanel({ filters }: { filters: AnalyticsFiltersState }) {
  const { t } = useLocale();
  const query = usePanelData<CrmAnalyticsSummary>(filters, (api, params) => api.summary(params));
  const data = query.data;

  return (
    <AnalyticsPanel
      title={t("crm.analytics.summary.title")}
      loading={query.loading}
      error={query.error}
      onRetry={query.reload}
      meta={<EnvelopeNotice envelope={data} />}
    >
      {data === null ? null : (
        <MetricGrid>
          {SUMMARY_METRICS.map((metric) => (
            <MetricCard
              key={metric.key}
              label={t(`crm.analytics.summary.${metric.key}`)}
              hint={t(`crm.analytics.summary.${metric.key}.hint`)}
              kind={metric.kind}
              value={metric.render(data)}
            />
          ))}
        </MetricGrid>
      )}
    </AnalyticsPanel>
  );
}

export default SummaryPanel;

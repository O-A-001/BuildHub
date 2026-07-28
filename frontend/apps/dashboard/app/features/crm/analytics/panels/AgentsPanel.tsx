"use client";

// Панели «Агентҳо» — `GET /crm/analytics/agents/`.
//
// *** РӮЙХАТ МАҲЗ ДОИРАИ ИҶОЗАТИ КОРБАР АСТ ***
// Дар доираи `own` он ЯК сатр дорад — худи корбар. Ин на камбудӣ ва на «маълумот
// гум шуд»: сервер ба корбар маҳз ҳамон қадарро медиҳад, ки ӯ ҳақ дорад бубинад.
// Барои ҳамин ҳолати холӣ маҳз ҳаминро мегӯяд ва ба иҷозат ишора мекунад, на ба
// филтрҳо.
//
// `display_name` дар сервер ҳисоб мешавад («ном насаб», ё email агар ном холӣ
// бошад) — клиент ҳеҷ гоҳ ном намесозад ва ҳеҷ гоҳ email-ро худаш намебурад.
//
// Ҷадвал чордаҳ сутун дорад ва дар экрани танг ба КОРТ табдил меёбад (қоидаи
// умумии `.crm-table`), бинобар ин ҳеҷ сутун бурида намешавад.

import type { CrmAgentRow, CrmAnalyticsAgents } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { ChartBars, type AnalyticsChartRow } from "../AnalyticsChart";
import { AnalyticsTable, type AnalyticsTableColumn } from "../AnalyticsTable";
import { EnvelopeNotice } from "../EnvelopeNotice";
import { AnalyticsPanel } from "../PanelState";
import { decimalRatio, maxDecimal } from "../math";
import type { AnalyticsFiltersState } from "../useAnalyticsFilters";
import { usePanelData } from "../usePanelData";
import { CountValue, DurationValue, MoneyValue, RateValue } from "../values";

export function AgentsPanel({ filters }: { filters: AnalyticsFiltersState }) {
  const { t } = useLocale();
  const query = usePanelData<CrmAnalyticsAgents>(filters, (api, params) => api.agents(params));

  const data = query.data;
  const rows = data?.agents ?? [];
  const empty = rows.length === 0;
  const maxPipeline = maxDecimal(rows.map((row) => row.pipeline_value));

  const bars: AnalyticsChartRow[] = rows.map((row) => ({
    key: row.agent.id,
    label: row.agent.display_name,
    value: <MoneyValue value={row.pipeline_value} />,
    ratio: decimalRatio(row.pipeline_value, maxPipeline),
  }));

  const columns: ReadonlyArray<AnalyticsTableColumn<CrmAgentRow>> = [
    {
      key: "agent",
      header: t("crm.analytics.agents.agent"),
      rowHeader: true,
      render: (row) => row.agent.display_name,
    },
    {
      key: "assignedLeads",
      header: t("crm.analytics.agents.assignedLeads"),
      hint: t("crm.analytics.agents.assignedLeads.hint"),
      align: "end",
      render: (row) => <CountValue value={row.assigned_leads} />,
    },
    {
      key: "newLeads",
      header: t("crm.analytics.agents.newLeads"),
      hint: t("crm.analytics.agents.newLeads.hint"),
      align: "end",
      render: (row) => <CountValue value={row.new_leads} />,
    },
    {
      key: "qualifiedLeads",
      header: t("crm.analytics.agents.qualifiedLeads"),
      hint: t("crm.analytics.agents.qualifiedLeads.hint"),
      align: "end",
      render: (row) => <CountValue value={row.qualified_leads} />,
    },
    {
      key: "activeDeals",
      header: t("crm.analytics.agents.activeDeals"),
      hint: t("crm.analytics.agents.activeDeals.hint"),
      align: "end",
      render: (row) => <CountValue value={row.active_deals} />,
    },
    {
      key: "pipelineValue",
      header: t("crm.analytics.agents.pipelineValue"),
      hint: t("crm.analytics.agents.pipelineValue.hint"),
      align: "end",
      render: (row) => <MoneyValue value={row.pipeline_value} />,
    },
    {
      key: "weightedValue",
      header: t("crm.analytics.agents.weightedValue"),
      hint: t("crm.analytics.agents.weightedValue.hint"),
      align: "end",
      render: (row) => <MoneyValue value={row.weighted_value} />,
    },
    {
      key: "activitiesCompleted",
      header: t("crm.analytics.agents.activitiesCompleted"),
      hint: t("crm.analytics.agents.activitiesCompleted.hint"),
      align: "end",
      render: (row) => <CountValue value={row.activities_completed} />,
    },
    {
      key: "overdueActivities",
      header: t("crm.analytics.agents.overdueActivities"),
      hint: t("crm.analytics.agents.overdueActivities.hint"),
      align: "end",
      render: (row) => <CountValue value={row.overdue_activities} />,
    },
    {
      key: "showingsCompleted",
      header: t("crm.analytics.agents.showingsCompleted"),
      hint: t("crm.analytics.agents.showingsCompleted.hint"),
      align: "end",
      render: (row) => <CountValue value={row.showings_completed} />,
    },
    {
      key: "reservationsCreated",
      header: t("crm.analytics.agents.reservationsCreated"),
      hint: t("crm.analytics.agents.reservationsCreated.hint"),
      align: "end",
      render: (row) => <CountValue value={row.reservations_created} />,
    },
    {
      key: "reservationsConfirmed",
      header: t("crm.analytics.agents.reservationsConfirmed"),
      hint: t("crm.analytics.agents.reservationsConfirmed.hint"),
      align: "end",
      render: (row) => <CountValue value={row.reservations_confirmed} />,
    },
    {
      key: "conversionRate",
      header: t("crm.analytics.agents.conversionRate"),
      hint: t("crm.analytics.agents.conversionRate.hint"),
      align: "end",
      render: (row) => <RateValue value={row.conversion_rate} />,
    },
    {
      key: "avgFirstResponse",
      header: t("crm.analytics.agents.avgFirstResponseHours"),
      hint: t("crm.analytics.agents.avgFirstResponseHours.hint"),
      align: "end",
      render: (row) => <DurationValue value={row.avg_first_response_hours} unit="hours" />,
    },
  ];

  return (
    <AnalyticsPanel
      title={t("crm.analytics.agents.title")}
      loading={query.loading}
      error={query.error}
      onRetry={query.reload}
      empty={empty}
      emptyTitle={t("crm.analytics.agents.emptyTitle")}
      emptyHint={t("crm.analytics.agents.emptyHint")}
      meta={<EnvelopeNotice envelope={data} showTimezone={false} />}
    >
      <div className="stack" style={{ gap: 14 }}>
        <ChartBars rows={bars} />
        <AnalyticsTable
          caption={t("crm.analytics.agents.caption")}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.agent.id}
        />
      </div>
    </AnalyticsPanel>
  );
}

export default AgentsPanel;

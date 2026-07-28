"use client";

// Панели «Воронка» — `GET /crm/analytics/funnel/`.
//
// *** ВОРОНКАИ ХОЛӢ КАМБУДӢ НЕСТ ***
// Backend воронкаро ПУРРА аз ҷадвалҳои таърихи ҳолат ҳисоб мекунад
// (`LeadStatusHistory`, `OpportunityStageHistory`, ...). Агар дар база ҳанӯз
// ягон гузариш сабт нашуда бошад — масалан дар маълумоти намоишии
// `seed_sales_crm --demo`, ки сатри history намесозад — ҳамаи қадамҳо 0
// мемонанд. Ин ҷавоби ДУРУСТи сервер аст, бинобар ин панел ҳолати холии
// ШАРҲДИҲАНДА нишон медиҳад ва на диаграммаи холӣ, на «хатои система».
//
// *** НОМИ ҚАДАМ ҲЕҶ ГОҲ ХОМ НАМЕМОНАД ***
// `step` калиди мошинист (`lead_created`). Агар backend қадами нав илова кунад,
// тарҷумаи он ҳанӯз нест — дар чунин ҳолат матни «қадами номаълум» нишон дода
// мешавад, на коди хом.
//
// ҲЕҶ ҲИСОБИ ТАКРОРӢ: конверсия, рехтан ва вақти гузариш ҳама аз сервер меоянд.
// Клиент танҳо ТАНОСУБИ ГЕОМЕТРИИ сутунро (нисбат ба қадами якум) ҳисоб мекунад
// — рақаме, ки ҳеҷ гоҳ ба корбар нишон дода намешавад.

import { hasTranslation } from "@buildhub/i18n";
import type { CrmAnalyticsFunnel, CrmFunnelStep } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { ChartBars, type AnalyticsChartRow } from "../AnalyticsChart";
import { AnalyticsTable, type AnalyticsTableColumn } from "../AnalyticsTable";
import { EnvelopeNotice } from "../EnvelopeNotice";
import { AnalyticsPanel } from "../PanelState";
import { countRatio } from "../math";
import type { AnalyticsFiltersState } from "../useAnalyticsFilters";
import { usePanelData } from "../usePanelData";
import { CountValue, DurationValue, RateValue } from "../values";

/** Номи қадам аз i18n; қадами ношинос -> матни «номаълум», на коди хом. */
export function funnelStepKey(step: string, locale: Parameters<typeof hasTranslation>[0]): string {
  const key = `crm.analytics.funnel.step.${step}`;
  return hasTranslation(locale, key) ? key : "crm.analytics.funnel.step.unknown";
}

export function FunnelPanel({ filters }: { filters: AnalyticsFiltersState }) {
  const { locale, t } = useLocale();
  const query = usePanelData<CrmAnalyticsFunnel>(filters, (api, params) => api.funnel(params));

  const data = query.data;
  const steps = data?.steps ?? [];
  // Қадами якум махраҷи табиии диаграмма аст: ҳар қадами дигар ҳиссаи он аст.
  const startCount = steps[0]?.count ?? 0;
  const empty = steps.length === 0 || steps.every((step) => step.count === 0);

  const bars: AnalyticsChartRow[] = steps.map((step) => ({
    key: step.step,
    label: t(funnelStepKey(step.step, locale)),
    value: <CountValue value={step.count} />,
    ratio: countRatio(step.count, startCount),
  }));

  const columns: ReadonlyArray<AnalyticsTableColumn<CrmFunnelStep>> = [
    {
      key: "step",
      header: t("crm.analytics.funnel.step"),
      rowHeader: true,
      render: (row) => t(funnelStepKey(row.step, locale)),
    },
    {
      key: "count",
      header: t("crm.analytics.funnel.count"),
      hint: t("crm.analytics.funnel.count.hint"),
      align: "end",
      render: (row) => <CountValue value={row.count} />,
    },
    {
      key: "fromPrevious",
      header: t("crm.analytics.funnel.conversionFromPrevious"),
      hint: t("crm.analytics.funnel.conversionFromPrevious.hint"),
      align: "end",
      render: (row) => <RateValue value={row.conversion_from_previous} />,
    },
    {
      key: "fromStart",
      header: t("crm.analytics.funnel.conversionFromStart"),
      hint: t("crm.analytics.funnel.conversionFromStart.hint"),
      align: "end",
      render: (row) => <RateValue value={row.conversion_from_start} />,
    },
    {
      key: "dropOff",
      header: t("crm.analytics.funnel.dropOff"),
      hint: t("crm.analytics.funnel.dropOff.hint"),
      align: "end",
      render: (row) => <CountValue value={row.drop_off} />,
    },
    {
      key: "avgTransition",
      header: t("crm.analytics.funnel.avgTransitionDays"),
      hint: t("crm.analytics.funnel.avgTransitionDays.hint"),
      align: "end",
      render: (row) => <DurationValue value={row.avg_transition_days} unit="days" />,
    },
  ];

  return (
    <AnalyticsPanel
      title={t("crm.analytics.funnel.title")}
      loading={query.loading}
      error={query.error}
      onRetry={query.reload}
      empty={empty}
      emptyTitle={t("crm.analytics.funnel.emptyTitle")}
      emptyHint={t("crm.analytics.funnel.emptyHint")}
      meta={<EnvelopeNotice envelope={data} showTimezone={false} />}
    >
      <div className="stack" style={{ gap: 14 }}>
        <ChartBars rows={bars} centered />
        <AnalyticsTable
          caption={t("crm.analytics.funnel.caption")}
          columns={columns}
          rows={steps}
          rowKey={(row) => row.step}
        />
      </div>
    </AnalyticsPanel>
  );
}

export default FunnelPanel;

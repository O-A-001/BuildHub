"use client";

// `/executive/sales` — фурӯш ва фонди объектҳо (§32, §33).
//
// *** ЧАРО `aging_days` ДАР URL МЕМОНАД ***
// Марзи пиршавӣ қарори ТИҶОРАТӢ аст, на танзими намоиш: барои як ширкат 90
// рӯз ва барои дигаре 180 рӯз. Роҳбар экранро ба ҳамкораш мефиристад ва
// ҳамон марзро интизор аст — `useState` инро номумкин мекард (§25).
//
// *** ВОРОНКАИ CRM МЕТАВОНАД ДАСТНОРАС БОШАД ***
// `analytics_crm` ЯК лоиҳаро ифода мекунад. Барои корбари дорои ду лоиҳаи
// маҳдуд рақами дурусти он вуҷуд надорад ва backend `available: false`
// мефиристад. UI сабабро мегӯяд — на рӯйхати холӣ.

import { useCallback, useMemo } from "react";
import type {
  ExecutiveCrmFunnelStep,
  ExecutiveCrmLeadSource,
  ExecutiveInventoryAgingBucket,
  ExecutiveSalesMonth,
} from "@buildhub/types";
import {
  EXECUTIVE_AGING_DAYS_DEFAULT,
  EXECUTIVE_AGING_DAYS_MAX,
  EXECUTIVE_AGING_DAYS_MIN,
} from "@buildhub/types";
import { useQueryState } from "../../../components/unit/useQueryState";
import { useLocale } from "../../../locale";
import {
  ChartBars,
  ChartWithTable,
  EXECUTIVE_PERMISSIONS,
  ExecutiveFilterField,
  ExecutiveGuard,
  chartValue,
  controlStyle,
  type ChartRow,
  type ExecutiveColumn,
} from "../shared";
import {
  AnalyticsBlock,
  AnalyticsSectionShell,
  BlockOrNotice,
  MetricCards,
  useAnalyticsSection,
} from "./chrome";
import {
  agingBucketLabel,
  amountText,
  funnelStepLabel,
  monthText,
  rateText,
  sectionCountText,
  sectionCurrency,
  sectionPercentText,
  quantityText,
} from "./format";
import { ByProjectTable } from "./table";

/** Майдонҳои `_SALES_ROW_FIELDS`-и backend бо ҳамон тартиб. */
const SALES_FIELDS = [
  "units_total",
  "units_available",
  "units_reserved",
  "units_sold",
  "sell_through_rate",
  "inventory_value_total",
  "inventory_value_sold",
] as const;

/** Танҳо `aging_days` — давра ва лоиҳа дар филтрҳои умумӣ мемонанд. */
const AGING_DEFAULTS = { aging_days: String(EXECUTIVE_AGING_DAYS_DEFAULT) };

/**
 * Марзи пиршавӣ аз URL.
 *
 * Қимати нодуруст ба ПЕШФАРЗ бармегардад ва ба сервер намеравад: 422-и
 * ҳатмӣ ба ҷои саҳифа хатои умумӣ медод, ҳол он ки корбар танҳо ҳарф
 * навишта буд. Ҳудуди воқеӣ ҳамоно дар сервер санҷида мешавад.
 */
function useAgingDays(): { days: number; setDays: (value: string) => void } {
  const [state, setState] = useQueryState<typeof AGING_DEFAULTS>(AGING_DEFAULTS);
  const parsed = Number.parseInt(state.aging_days, 10);
  const days =
    Number.isFinite(parsed) && parsed >= EXECUTIVE_AGING_DAYS_MIN && parsed <= EXECUTIVE_AGING_DAYS_MAX
      ? parsed
      : EXECUTIVE_AGING_DAYS_DEFAULT;
  const setDays = useCallback((value: string) => setState({ aging_days: value }), [setState]);
  return { days, setDays };
}

function SalesContent() {
  const { t, locale } = useLocale();
  const { days, setDays } = useAgingDays();
  const state = useAnalyticsSection("sales", { aging_days: days });

  const agingControl = (
    <div className="row" style={{ gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
      <ExecutiveFilterField
        label={t("executive.sections.sales.agingDays")}
        htmlFor="executive-aging-days"
        hint={t("executive.sections.sales.agingDaysHint")}
      >
        {({ describedBy }) => (
          <input
            id="executive-aging-days"
            type="number"
            inputMode="numeric"
            min={EXECUTIVE_AGING_DAYS_MIN}
            max={EXECUTIVE_AGING_DAYS_MAX}
            value={String(days)}
            aria-describedby={describedBy}
            onChange={(event) => setDays(event.target.value)}
            style={{ ...controlStyle(false), maxWidth: 160 }}
          />
        )}
      </ExecutiveFilterField>
    </div>
  );

  return (
    <AnalyticsSectionShell
      state={state}
      titleKey="executive.sections.sales.title"
      subtitleKey="executive.sections.sales.subtitle"
      filterExtras={agingControl}
    >
      {(data) => {
        const currency = sectionCurrency(data.by_project);
        return (
          <div className="stack" style={{ gap: 16 }}>
            <AnalyticsBlock title={t("executive.sections.sales.units")} testId="sales-units">
              <MetricCards
                items={[
                  {
                    key: "total",
                    label: t("executive.field.units_total"),
                    value: sectionCountText(locale, data.units.total),
                  },
                  {
                    key: "available",
                    label: t("executive.field.units_available"),
                    value: sectionCountText(locale, data.units.available),
                  },
                  {
                    key: "reserved",
                    label: t("executive.field.units_reserved"),
                    value: sectionCountText(locale, data.units.reserved),
                  },
                  {
                    key: "sold",
                    label: t("executive.field.units_sold"),
                    value: sectionCountText(locale, data.units.sold),
                  },
                  {
                    key: "sell_through",
                    label: t("executive.field.sell_through_rate"),
                    value: sectionPercentText(locale, data.units.sell_through_rate),
                  },
                ]}
              />
            </AnalyticsBlock>

            <AnalyticsBlock title={t("executive.sections.sales.inventoryValue")} testId="sales-value">
              <MetricCards
                items={[
                  {
                    key: "value_total",
                    label: t("executive.field.inventory_value_total"),
                    value: amountText(locale, data.inventory_value.total, currency),
                  },
                  {
                    key: "value_sold",
                    label: t("executive.field.inventory_value_sold"),
                    value: amountText(locale, data.inventory_value.sold, currency),
                  },
                  {
                    key: "value_unsold",
                    label: t("executive.sections.sales.valueUnsold"),
                    value: amountText(locale, data.inventory_value.unsold, currency),
                  },
                ]}
              />
            </AnalyticsBlock>

            <AnalyticsBlock title={t("executive.sections.sales.velocity")} testId="sales-velocity">
              <MetricCards
                items={[
                  {
                    key: "period_months",
                    label: t("executive.sections.sales.periodMonths"),
                    value: quantityText(locale, data.velocity.period_months),
                  },
                  {
                    key: "signed",
                    label: t("executive.sections.sales.contractsSigned"),
                    value: sectionCountText(locale, data.velocity.contracts_signed),
                  },
                  {
                    key: "per_month",
                    label: t("executive.sections.sales.unitsPerMonth"),
                    value: quantityText(locale, data.velocity.units_per_month),
                  },
                  {
                    key: "sell_out",
                    label: t("executive.sections.sales.monthsToSellOut"),
                    value: quantityText(locale, data.velocity.months_to_sell_out),
                    hint:
                      data.velocity.months_to_sell_out === null
                        ? t("executive.sections.sales.noVelocity")
                        : undefined,
                  },
                ]}
              />
            </AnalyticsBlock>

            <AgingBlock aging={data.aging} currency={currency} />

            <SalesByMonthBlock months={data.sales_by_month} currency={currency} />

            <BlockOrNotice
              title={t("executive.sections.sales.crm")}
              block={data.crm}
              testId="sales-crm"
            >
              {(crm) => (
                <div className="stack" style={{ gap: 16 }}>
                  <MetricCards
                    items={[
                      {
                        key: "new_leads",
                        label: t("executive.sections.sales.newLeads"),
                        value: sectionCountText(locale, crm.new_leads),
                      },
                      {
                        key: "won",
                        label: t("executive.sections.sales.wonThisPeriod"),
                        value: sectionCountText(locale, crm.won_this_period),
                      },
                      {
                        key: "conversion",
                        label: t("executive.sections.sales.conversionRate"),
                        value: rateText(locale, crm.conversion_rate),
                      },
                      {
                        key: "pipeline",
                        label: t("executive.sections.sales.pipelineValue"),
                        value: amountText(locale, crm.pipeline_value, currency),
                      },
                    ]}
                  />
                  <FunnelBlock steps={crm.funnel} />
                  <LeadSourcesBlock sources={crm.lead_sources} currency={currency} />
                </div>
              )}
            </BlockOrNotice>

            <AnalyticsBlock title={t("executive.sections.byProject")} testId="sales-by-project">
              <ByProjectTable
                rows={data.by_project}
                fields={SALES_FIELDS}
                currency={currency}
                chartField="units_sold"
              />
            </AnalyticsBlock>
          </div>
        );
      }}
    </AnalyticsSectionShell>
  );
}

// =============================================================================
// Блокҳои дохилӣ
// =============================================================================

function AgingBlock({
  aging,
  currency,
}: {
  aging: {
    threshold_days: number;
    available_units: number;
    aged_units: number;
    aged_value: string;
    aged_share: string;
    buckets: ExecutiveInventoryAgingBucket[];
  };
  currency: string;
}) {
  const { t, locale } = useLocale();

  const columns = useMemo<ExecutiveColumn<ExecutiveInventoryAgingBucket>[]>(
    () => [
      {
        key: "bucket",
        header: t("executive.sections.sales.bucket"),
        render: (row) => agingBucketLabel(t, row.from_days, row.to_days),
      },
      {
        key: "units",
        header: t("executive.field.units_available"),
        numeric: true,
        render: (row) => sectionCountText(locale, row.units),
      },
      {
        key: "value",
        header: t("executive.sections.value"),
        numeric: true,
        render: (row) => amountText(locale, row.value, currency),
      },
    ],
    [currency, locale, t]
  );

  const chartRows = useMemo<ChartRow[]>(() => {
    let max = 0;
    for (const bucket of aging.buckets) if (bucket.units > max) max = bucket.units;
    return aging.buckets.map((bucket) => ({
      key: bucket.code,
      label: agingBucketLabel(t, bucket.from_days, bucket.to_days),
      value: sectionCountText(locale, bucket.units),
      ratio: max === 0 ? 0 : bucket.units / max,
    }));
  }, [aging.buckets, locale, t]);

  return (
    <AnalyticsBlock title={t("executive.sections.sales.aging")} testId="sales-aging">
      <MetricCards
        items={[
          {
            key: "available",
            label: t("executive.sections.sales.availableUnits"),
            value: sectionCountText(locale, aging.available_units),
          },
          {
            key: "aged",
            label: t("executive.sections.sales.agedUnits"),
            value: sectionCountText(locale, aging.aged_units),
            tone: aging.aged_units > 0 ? "warning" : "neutral",
          },
          {
            key: "aged_value",
            label: t("executive.sections.sales.agedValue"),
            value: amountText(locale, aging.aged_value, currency),
          },
          {
            key: "aged_share",
            label: t("executive.sections.sales.agedShare"),
            value: rateText(locale, aging.aged_share),
          },
          {
            key: "threshold",
            label: t("executive.sections.sales.agingDays"),
            value: sectionCountText(locale, aging.threshold_days),
          },
        ]}
      />
      <ChartWithTable<ExecutiveInventoryAgingBucket>
        chart={<ChartBars rows={chartRows} />}
        columns={columns}
        rows={aging.buckets}
        rowKey={(row) => row.code}
        caption={t("executive.sections.sales.agingCaption")}
      />
    </AnalyticsBlock>
  );
}

function SalesByMonthBlock({
  months,
  currency,
}: {
  months: ExecutiveSalesMonth[];
  currency: string;
}) {
  const { t, locale } = useLocale();
  const noMonth = t("executive.sections.noMonth");

  const columns = useMemo<ExecutiveColumn<ExecutiveSalesMonth>[]>(
    () => [
      {
        key: "month",
        header: t("executive.sections.month"),
        render: (row) => monthText(locale, row.month, noMonth),
      },
      {
        key: "contracts",
        header: t("executive.sections.sales.contracts"),
        numeric: true,
        render: (row) => sectionCountText(locale, row.contracts),
      },
      {
        key: "value",
        header: t("executive.sections.value"),
        numeric: true,
        render: (row) => amountText(locale, row.value, currency),
      },
    ],
    [currency, locale, noMonth, t]
  );

  const chartRows = useMemo<ChartRow[]>(() => {
    let max = 0;
    for (const row of months) {
      const magnitude = Math.abs(chartValue(row.value));
      if (magnitude > max) max = magnitude;
    }
    return months.map((row) => ({
      key: row.month ?? "unknown",
      label: monthText(locale, row.month, noMonth),
      value: amountText(locale, row.value, currency),
      ratio: max === 0 ? 0 : Math.abs(chartValue(row.value)) / max,
    }));
  }, [currency, locale, months, noMonth]);

  return (
    <AnalyticsBlock title={t("executive.sections.sales.byMonth")} testId="sales-by-month">
      <ChartWithTable<ExecutiveSalesMonth>
        chart={months.length < 2 ? null : <ChartBars rows={chartRows} />}
        columns={columns}
        rows={months}
        rowKey={(row) => row.month ?? "unknown"}
        caption={t("executive.sections.sales.byMonthCaption")}
      />
    </AnalyticsBlock>
  );
}

function FunnelBlock({ steps }: { steps: ExecutiveCrmFunnelStep[] }) {
  const { t, locale } = useLocale();

  const columns = useMemo<ExecutiveColumn<ExecutiveCrmFunnelStep>[]>(
    () => [
      {
        key: "step",
        header: t("executive.sections.sales.step"),
        render: (row) => funnelStepLabel(t, row.step),
      },
      {
        key: "count",
        header: t("executive.sections.sales.count"),
        numeric: true,
        render: (row) => sectionCountText(locale, row.count),
      },
      {
        key: "from_previous",
        header: t("executive.sections.sales.conversionFromPrevious"),
        numeric: true,
        render: (row) => rateText(locale, row.conversion_from_previous),
      },
      {
        key: "from_start",
        header: t("executive.sections.sales.conversionFromStart"),
        numeric: true,
        hideOnMobile: true,
        render: (row) => rateText(locale, row.conversion_from_start),
      },
      {
        key: "drop_off",
        header: t("executive.sections.sales.dropOff"),
        numeric: true,
        hideOnMobile: true,
        render: (row) => sectionCountText(locale, row.drop_off),
      },
      {
        key: "transition",
        header: t("executive.sections.sales.avgTransitionDays"),
        numeric: true,
        hideOnMobile: true,
        render: (row) => quantityText(locale, row.avg_transition_days),
      },
    ],
    [locale, t]
  );

  const chartRows = useMemo<ChartRow[]>(() => {
    let max = 0;
    for (const step of steps) if (step.count > max) max = step.count;
    return steps.map((step) => ({
      key: step.step,
      label: funnelStepLabel(t, step.step),
      value: sectionCountText(locale, step.count),
      ratio: max === 0 ? 0 : step.count / max,
    }));
  }, [locale, steps, t]);

  return (
    <ChartWithTable<ExecutiveCrmFunnelStep>
      title={t("executive.sections.sales.funnel")}
      chart={<ChartBars rows={chartRows} centered />}
      columns={columns}
      rows={steps}
      rowKey={(row) => row.step}
      caption={t("executive.sections.sales.funnelCaption")}
    />
  );
}

function LeadSourcesBlock({
  sources,
  currency,
}: {
  sources: ExecutiveCrmLeadSource[];
  currency: string;
}) {
  const { t, locale } = useLocale();

  const columns = useMemo<ExecutiveColumn<ExecutiveCrmLeadSource>[]>(
    () => [
      {
        key: "name",
        header: t("executive.sections.sales.sourceName"),
        render: (row) => row.name,
      },
      {
        key: "leads",
        header: t("executive.sections.sales.leadCount"),
        numeric: true,
        render: (row) => sectionCountText(locale, row.lead_count),
      },
      {
        key: "won",
        header: t("executive.sections.sales.wonCount"),
        numeric: true,
        render: (row) => sectionCountText(locale, row.won_count),
      },
      {
        key: "conversion",
        header: t("executive.sections.sales.conversionRate"),
        numeric: true,
        render: (row) => rateText(locale, row.conversion_rate),
      },
      {
        key: "pipeline",
        header: t("executive.sections.sales.pipelineValue"),
        numeric: true,
        hideOnMobile: true,
        render: (row) => amountText(locale, row.pipeline_value, currency),
      },
    ],
    [currency, locale, t]
  );

  const chartRows = useMemo<ChartRow[]>(() => {
    let max = 0;
    for (const row of sources) if (row.lead_count > max) max = row.lead_count;
    return sources.map((row) => ({
      key: row.source ?? row.code,
      label: row.name,
      value: sectionCountText(locale, row.lead_count),
      ratio: max === 0 ? 0 : row.lead_count / max,
    }));
  }, [locale, sources]);

  return (
    <ChartWithTable<ExecutiveCrmLeadSource>
      title={t("executive.sections.sales.leadSources")}
      chart={sources.length < 2 ? null : <ChartBars rows={chartRows} />}
      columns={columns}
      rows={sources}
      rowKey={(row) => row.source ?? row.code}
      caption={t("executive.sections.sales.leadSourcesCaption")}
    />
  );
}

/** Гейти саҳифа: `executive.view` + `executive.view_sales` (§95). */
export function ExecutiveSalesSectionView() {
  return (
    <ExecutiveGuard sectionCode={EXECUTIVE_PERMISSIONS.viewSales}>
      <SalesContent />
    </ExecutiveGuard>
  );
}

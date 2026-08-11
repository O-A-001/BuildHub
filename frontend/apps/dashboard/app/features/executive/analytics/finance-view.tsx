"use client";

// `/executive/finance` — молия (§70, §71, §73).
//
// *** СЕ ҚОИДАИ ДОМЕН, КИ ИН САҲИФА МЕБАНДАД ***
//
// §70 — «Хароҷоти лоиҳа» ва «Ҷамъоварии муштарӣ» ДУ БЛОКИ ҶУДО мебошанд ва
//        ҳеҷ ҷо ҷамъ ё тарҳ карда намешаванд. Як бор «ҷамъбасти умумии пул»
//        сохтан кофӣ буд, то роҳбар қарзи харидорро ҳамчун захираи пардохти
//        таъминкунанда бихонад.
//
// §71 — «Маржаи пешбинишуда» метрикаи ДОХИЛӢ аст. Матни `disclaimer_key`-и
//        сервер ҲАМЕША дар паҳлӯи рақам меистад ва калимаи «фоида» ба ин
//        рақам ҳеҷ гоҳ нисбат дода намешавад.
//
// §73 — Ҷараёни пул ду СУТУНи ҷудо дорад. `net` фарқи ду ҷараён аст ва он
//        низ фоида нест — эзоҳи `note_key` инро мегӯяд.

import { useMemo } from "react";
import type { ExecutiveCashFlowMonth } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_PERMISSIONS,
  ExecutiveGroupedBars,
  ExecutiveGuard,
  ChartWithTable,
  executiveColors,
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
  amountText,
  monthText,
  sectionCountText,
  sectionCurrency,
  sectionPercentText,
} from "./format";
import { ByProjectTable } from "./table";

/** Майдонҳои `_FINANCE_ROW_FIELDS`-и backend бо ҳамон тартиб. */
const FINANCE_FIELDS = [
  "currency",
  "budget",
  "current_budget",
  "committed",
  "actual",
  "paid",
  "invoiced",
  "outstanding",
  "etc",
  "eac",
  "vac",
  "variance_percent",
  "margin_percent",
  "at_risk",
] as const;

function FinanceContent() {
  const { t, locale } = useLocale();
  const state = useAnalyticsSection("finance");

  return (
    <AnalyticsSectionShell
      state={state}
      titleKey="executive.sections.finance.title"
      subtitleKey="executive.sections.finance.subtitle"
    >
      {(data) => {
        const currency = sectionCurrency(data.by_project);
        const costs = data.project_costs;
        const margin = data.projected_margin;

        return (
          <div className="stack" style={{ gap: 16 }}>
            {/* --- §70, блоки ЯКУМ: пуле, ки БЕРУН меравад ------------------ */}
            <AnalyticsBlock
              title={t("executive.sections.finance.projectCosts")}
              hint={t("executive.sections.finance.projectCostsHint")}
              testId="finance-project-costs"
            >
              <MetricCards
                items={[
                  {
                    key: "current_budget",
                    label: t("executive.field.current_budget"),
                    value: amountText(locale, costs.current_budget, currency),
                  },
                  {
                    key: "committed",
                    label: t("executive.field.committed"),
                    value: amountText(locale, costs.committed, currency),
                  },
                  {
                    key: "actual",
                    label: t("executive.field.actual"),
                    value: amountText(locale, costs.actual, currency),
                  },
                  {
                    key: "paid",
                    label: t("executive.field.paid"),
                    value: amountText(locale, costs.paid, currency),
                  },
                  {
                    key: "invoiced",
                    label: t("executive.field.invoiced"),
                    value: amountText(locale, costs.invoiced, currency),
                  },
                  {
                    key: "outstanding",
                    label: t("executive.field.outstanding"),
                    value: amountText(locale, costs.outstanding, currency),
                  },
                  {
                    key: "etc",
                    label: t("executive.field.etc"),
                    value: amountText(locale, costs.etc, currency),
                  },
                  {
                    key: "eac",
                    label: t("executive.field.eac"),
                    value: amountText(locale, costs.eac, currency),
                  },
                  {
                    key: "vac",
                    label: t("executive.field.vac"),
                    value: amountText(locale, costs.vac, currency),
                    tone: costs.vac.startsWith("-") ? "danger" : "neutral",
                  },
                  {
                    key: "variance_percent",
                    label: t("executive.field.variance_percent"),
                    value: sectionPercentText(locale, costs.variance_percent),
                  },
                  {
                    key: "projects_at_risk",
                    label: t("executive.sections.finance.projectsAtRisk"),
                    value: sectionCountText(locale, costs.projects_at_risk),
                    tone: costs.projects_at_risk > 0 ? "warning" : "neutral",
                  },
                ]}
              />
            </AnalyticsBlock>

            {/* --- §70, блоки ДУЮМ: пуле, ки ДОХИЛ мешавад ------------------ */}
            <BlockOrNotice
              title={t("executive.sections.finance.customerCollections")}
              hint={t("executive.sections.finance.customerCollectionsHint")}
              notice={t("executive.finance.collections_not_project_cost")}
              block={data.customer_collections}
              testId="finance-customer-collections"
            >
              {(collections) => (
                <MetricCards
                  items={[
                    {
                      key: "scheduled",
                      label: t("executive.field.receivables_scheduled"),
                      value: amountText(locale, collections.scheduled, currency),
                    },
                    {
                      key: "collected",
                      label: t("executive.field.receivables_paid"),
                      value: amountText(locale, collections.paid, currency),
                    },
                    {
                      key: "outstanding",
                      label: t("executive.field.receivables_outstanding"),
                      value: amountText(locale, collections.outstanding, currency),
                    },
                    {
                      key: "overdue",
                      label: t("executive.field.receivables_overdue"),
                      value: amountText(locale, collections.overdue, currency),
                      tone: "warning",
                    },
                    {
                      key: "overdue_items",
                      label: t("executive.field.receivables_overdue_items"),
                      value: sectionCountText(locale, collections.overdue_items),
                    },
                    {
                      key: "collection_rate",
                      label: t("executive.field.collection_rate"),
                      value: sectionPercentText(locale, collections.collection_rate),
                    },
                  ]}
                />
              )}
            </BlockOrNotice>

            {/* --- §71: маржа бо ҳушдори ҲАТМӢ ----------------------------- */}
            <AnalyticsBlock
              title={t("executive.sections.finance.projectedMargin")}
              notice={t(margin.disclaimer_key)}
              testId="finance-projected-margin"
            >
              <MetricCards
                items={[
                  {
                    key: "contracted",
                    label: t("executive.sections.finance.contractedSales"),
                    value: amountText(locale, margin.contracted_sales, currency),
                  },
                  {
                    key: "contracts",
                    label: t("executive.sections.sales.contracts"),
                    value: sectionCountText(locale, margin.contracts),
                  },
                  {
                    key: "forecast_cost",
                    label: t("executive.sections.finance.forecastCost"),
                    value: amountText(locale, margin.forecast_cost, currency),
                  },
                  {
                    key: "margin",
                    label: t("executive.sections.finance.marginValue"),
                    value: amountText(locale, margin.projected_margin, currency),
                    tone: margin.projected_margin.startsWith("-") ? "danger" : "neutral",
                  },
                  {
                    key: "margin_percent",
                    label: t("executive.sections.finance.marginPercent"),
                    value: sectionPercentText(locale, margin.margin_percent),
                  },
                ]}
              />
              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                {`${t("executive.sections.formula")}: `}
                <code style={{ userSelect: "all" }}>{margin.basis}</code>
              </p>
            </AnalyticsBlock>

            {/* --- §73: ду ҷараёни ҷудо ------------------------------------ */}
            <CashFlowBlock
              months={data.cash_flow.months}
              inflow={data.cash_flow.customer_inflow}
              outflow={data.cash_flow.project_outflow}
              net={data.cash_flow.net}
              noteKey={data.cash_flow.note_key}
              currency={currency}
            />

            <AnalyticsBlock title={t("executive.sections.byProject")} testId="finance-by-project">
              <ByProjectTable
                rows={data.by_project}
                fields={FINANCE_FIELDS}
                currency={currency}
                chartField="current_budget"
              />
            </AnalyticsBlock>
          </div>
        );
      }}
    </AnalyticsSectionShell>
  );
}

function CashFlowBlock({
  months,
  inflow,
  outflow,
  net,
  noteKey,
  currency,
}: {
  months: ExecutiveCashFlowMonth[];
  inflow: string;
  outflow: string;
  net: string;
  noteKey: string;
  currency: string;
}) {
  const { t, locale } = useLocale();
  const noMonth = t("executive.sections.noMonth");

  const columns = useMemo<ExecutiveColumn<ExecutiveCashFlowMonth>[]>(
    () => [
      {
        key: "month",
        header: t("executive.sections.month"),
        render: (row) => monthText(locale, row.month, noMonth),
      },
      {
        key: "inflow",
        header: t("executive.sections.finance.customerInflow"),
        numeric: true,
        render: (row) => amountText(locale, row.customer_inflow, currency),
      },
      {
        key: "payments",
        header: t("executive.sections.finance.customerPayments"),
        numeric: true,
        hideOnMobile: true,
        render: (row) => sectionCountText(locale, row.customer_payments),
      },
      {
        key: "outflow",
        header: t("executive.sections.finance.projectOutflow"),
        numeric: true,
        render: (row) => amountText(locale, row.project_outflow, currency),
      },
      {
        key: "net",
        header: t("executive.sections.finance.net"),
        numeric: true,
        render: (row) => amountText(locale, row.net, currency),
      },
    ],
    [currency, locale, noMonth, t]
  );

  const groups = useMemo(
    () => months.map((row) => monthText(locale, row.month, noMonth)),
    [locale, months, noMonth]
  );

  return (
    <AnalyticsBlock
      title={t("executive.sections.finance.cashFlow")}
      notice={t(noteKey)}
      testId="finance-cash-flow"
    >
      <MetricCards
        items={[
          {
            key: "inflow",
            label: t("executive.sections.finance.customerInflow"),
            value: amountText(locale, inflow, currency),
          },
          {
            key: "outflow",
            label: t("executive.sections.finance.projectOutflow"),
            value: amountText(locale, outflow, currency),
          },
          {
            key: "net",
            label: t("executive.sections.finance.net"),
            value: amountText(locale, net, currency),
          },
        ]}
      />

      <ChartWithTable<ExecutiveCashFlowMonth>
        chart={
          months.length === 0 ? null : (
            <ExecutiveGroupedBars
              groups={groups}
              series={[
                {
                  key: "inflow",
                  label: t("executive.sections.finance.customerInflow"),
                  values: months.map((row) => row.customer_inflow),
                },
                {
                  key: "outflow",
                  label: t("executive.sections.finance.projectOutflow"),
                  values: months.map((row) => row.project_outflow),
                },
              ]}
              formatValue={(raw) => amountText(locale, raw ?? null, currency)}
            />
          )
        }
        columns={columns}
        rows={months}
        rowKey={(row) => row.month ?? "unknown"}
        caption={t("executive.sections.finance.cashFlowCaption")}
        footer={
          <tr>
            <td style={{ padding: "10px 12px", fontWeight: 700 }}>
              {t("executive.sections.total")}
            </td>
            <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 700 }}>
              {amountText(locale, inflow, currency)}
            </td>
            <td style={{ padding: "10px 12px" }} />
            <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 700 }}>
              {amountText(locale, outflow, currency)}
            </td>
            <td
              style={{
                padding: "10px 12px",
                textAlign: "right",
                fontWeight: 700,
                color: net.startsWith("-") ? executiveColors.danger : executiveColors.positive,
              }}
            >
              {amountText(locale, net, currency)}
            </td>
          </tr>
        }
      />
    </AnalyticsBlock>
  );
}

/** Гейти саҳифа: `executive.view` + `executive.view_financial`. */
export function ExecutiveFinanceSectionView() {
  return (
    <ExecutiveGuard sectionCode={EXECUTIVE_PERMISSIONS.viewFinancial}>
      <FinanceContent />
    </ExecutiveGuard>
  );
}

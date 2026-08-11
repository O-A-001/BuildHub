"use client";

// Чор бахши амалиётӣ: сохтмон, таъминот, анбор ва сифат (Phase 10.8).
//
// Ҳар чор `executive.view_operations`-ро мехоҳанд — ҳамон харитаи
// `services_sections.SECTION_PERMISSIONS`. Онҳо дар ЯК файл мемонанд, зеро
// сохтори ҳамаашон якхела аст (кортҳо + ҷадвали `by_project`) ва ҷудо кардани
// онҳо чор нусхаи ҳамон import-ҳо месохт.
//
// *** АНБОР ЯГОНА БАХШЕСТ, КИ `by_project` НАДОРАД ***
// Захира ба ЛОИҲА тақсим намешавад, балки ба АНБОР (`Warehouse.project`
// ихтиёрист). Аз ин рӯ се блоки он барои scope-и чандлоиҳагӣ
// `available: false` мегиранд ва калиди `alerts` умуман намеояд — маҳз
// барои ҳамин он дар тип ИХТИЁРӢ аст.

import { useMemo } from "react";
import type {
  ExecutiveLateSupplier,
  ExecutiveWarehouseConsumptionMonth,
  ExecutiveWarehouseConsumptionProject,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ChartBars,
  ChartWithTable,
  EXECUTIVE_PERMISSIONS,
  ExecutiveGuard,
  chartValue,
  type ChartRow,
  type ExecutiveColumn,
} from "../shared";
import {
  AnalyticsBlock,
  AnalyticsSectionShell,
  BlockOrNotice,
  MetricCards,
  UnavailableBlock,
  useAnalyticsSection,
} from "./chrome";
import {
  amountText,
  hoursText,
  isAvailable,
  monthText,
  quantityText,
  rateText,
  sectionCountText,
  sectionCurrency,
  sectionPercentText,
} from "./format";
import { ByProjectTable } from "./table";

// =============================================================================
// 1. Сохтмон
// =============================================================================

const CONSTRUCTION_FIELDS = [
  "progress_planned",
  "progress_actual",
  "progress_variance",
  "progress_as_of",
  "schedule_delay_days",
  "schedule_entries_total",
  "schedule_entries_overdue",
  "milestones_total",
  "milestones_achieved",
  "milestones_missed",
  "milestones_critical_open",
  "tasks_total",
  "tasks_open",
  "tasks_overdue",
  "defects_open",
  "defects_critical_open",
] as const;

function ConstructionContent() {
  const { t, locale } = useLocale();
  const state = useAnalyticsSection("construction");

  return (
    <AnalyticsSectionShell
      state={state}
      titleKey="executive.sections.construction.title"
      subtitleKey="executive.sections.construction.subtitle"
    >
      {(data) => (
        <div className="stack" style={{ gap: 16 }}>
          <AnalyticsBlock
            title={t("executive.sections.construction.progress")}
            hint={t("executive.sections.construction.progressHint")}
            testId="construction-progress"
          >
            <MetricCards
              items={[
                {
                  key: "planned",
                  label: t("executive.field.progress_planned"),
                  value: sectionPercentText(locale, data.progress.planned),
                },
                {
                  key: "actual",
                  label: t("executive.field.progress_actual"),
                  value: sectionPercentText(locale, data.progress.actual),
                },
                {
                  key: "variance",
                  label: t("executive.field.progress_variance"),
                  value: sectionPercentText(locale, data.progress.variance),
                  tone: data.progress.variance.startsWith("-") ? "warning" : "neutral",
                },
                {
                  key: "at_risk",
                  label: t("executive.sections.construction.atRiskProjects"),
                  value: sectionCountText(locale, data.progress.at_risk_projects),
                },
                {
                  key: "stale",
                  label: t("executive.sections.construction.staleProjects"),
                  value: sectionCountText(locale, data.progress.stale_projects),
                },
              ]}
            />
          </AnalyticsBlock>

          <AnalyticsBlock
            title={t("executive.sections.construction.delay")}
            testId="construction-delay"
          >
            <MetricCards
              items={[
                {
                  key: "average",
                  label: t("executive.sections.construction.averageDelayDays"),
                  value: quantityText(locale, data.delay.average_days),
                },
                {
                  key: "worst",
                  label: t("executive.sections.construction.worstDelayDays"),
                  value: sectionCountText(locale, data.delay.worst_days),
                  tone: data.delay.worst_days > 0 ? "danger" : "neutral",
                },
                {
                  key: "delayed",
                  label: t("executive.sections.construction.delayedProjects"),
                  value: sectionCountText(locale, data.delay.delayed_projects),
                },
              ]}
            />
          </AnalyticsBlock>

          <AnalyticsBlock
            title={t("executive.sections.construction.milestones")}
            testId="construction-milestones"
          >
            <MetricCards
              items={[
                {
                  key: "total",
                  label: t("executive.field.milestones_total"),
                  value: sectionCountText(locale, data.milestones.total),
                },
                {
                  key: "achieved",
                  label: t("executive.field.milestones_achieved"),
                  value: sectionCountText(locale, data.milestones.achieved),
                },
                {
                  key: "missed",
                  label: t("executive.field.milestones_missed"),
                  value: sectionCountText(locale, data.milestones.missed),
                  tone: data.milestones.missed > 0 ? "warning" : "neutral",
                },
                {
                  key: "critical_open",
                  label: t("executive.field.milestones_critical_open"),
                  value: sectionCountText(locale, data.milestones.critical_open),
                },
                {
                  key: "on_time",
                  label: t("executive.field.milestone_on_time_rate"),
                  value: rateText(locale, data.milestones.on_time_rate),
                },
              ]}
            />
          </AnalyticsBlock>

          <AnalyticsBlock
            title={t("executive.sections.construction.schedule")}
            testId="construction-schedule"
          >
            <MetricCards
              items={[
                {
                  key: "entries_total",
                  label: t("executive.field.schedule_entries_total"),
                  value: sectionCountText(locale, data.schedule.entries_total),
                },
                {
                  key: "entries_overdue",
                  label: t("executive.field.schedule_entries_overdue"),
                  value: sectionCountText(locale, data.schedule.entries_overdue),
                  tone: data.schedule.entries_overdue > 0 ? "warning" : "neutral",
                },
              ]}
            />
          </AnalyticsBlock>

          <AnalyticsBlock
            title={t("executive.sections.construction.tasks")}
            testId="construction-tasks"
          >
            <MetricCards
              items={[
                {
                  key: "total",
                  label: t("executive.field.tasks_total"),
                  value: sectionCountText(locale, data.tasks.total),
                },
                {
                  key: "open",
                  label: t("executive.field.tasks_open"),
                  value: sectionCountText(locale, data.tasks.open),
                },
                {
                  key: "overdue",
                  label: t("executive.field.tasks_overdue"),
                  value: sectionCountText(locale, data.tasks.overdue),
                  tone: data.tasks.overdue > 0 ? "warning" : "neutral",
                },
              ]}
            />
          </AnalyticsBlock>

          <AnalyticsBlock
            title={t("executive.sections.construction.defects")}
            testId="construction-defects"
          >
            <MetricCards
              items={[
                {
                  key: "total",
                  label: t("executive.field.defects_total"),
                  value: sectionCountText(locale, data.defects.total),
                },
                {
                  key: "open",
                  label: t("executive.field.defects_open"),
                  value: sectionCountText(locale, data.defects.open),
                },
                {
                  key: "overdue",
                  label: t("executive.field.defects_overdue"),
                  value: sectionCountText(locale, data.defects.overdue),
                },
                {
                  key: "critical_open",
                  label: t("executive.field.defects_critical_open"),
                  value: sectionCountText(locale, data.defects.critical_open),
                  tone: data.defects.critical_open > 0 ? "danger" : "neutral",
                },
              ]}
            />
          </AnalyticsBlock>

          <AnalyticsBlock
            title={t("executive.sections.byProject")}
            testId="construction-by-project"
          >
            <ByProjectTable
              rows={data.by_project}
              fields={CONSTRUCTION_FIELDS}
              currency=""
              chartField="schedule_delay_days"
            />
          </AnalyticsBlock>
        </div>
      )}
    </AnalyticsSectionShell>
  );
}

export function ExecutiveConstructionSectionView() {
  return (
    <ExecutiveGuard sectionCode={EXECUTIVE_PERMISSIONS.viewOperations}>
      <ConstructionContent />
    </ExecutiveGuard>
  );
}

// =============================================================================
// 2. Таъминот
// =============================================================================

const PROCUREMENT_FIELDS = [
  "procurement_requests_pending",
  "procurement_orders_overdue",
] as const;

function ProcurementContent() {
  const { t, locale } = useLocale();
  const state = useAnalyticsSection("procurement");

  return (
    <AnalyticsSectionShell
      state={state}
      titleKey="executive.sections.procurement.title"
      subtitleKey="executive.sections.procurement.subtitle"
    >
      {(data) => {
        const currency = sectionCurrency(data.by_project);
        return (
          <div className="stack" style={{ gap: 16 }}>
            <AnalyticsBlock
              title={t("executive.sections.procurement.requests")}
              testId="procurement-requests"
            >
              <MetricCards
                items={[
                  {
                    key: "total",
                    label: t("executive.sections.procurement.requestsTotal"),
                    value: sectionCountText(locale, data.requests.total),
                  },
                  {
                    key: "open",
                    label: t("executive.sections.procurement.requestsOpen"),
                    value: sectionCountText(locale, data.requests.open),
                  },
                  {
                    key: "pending",
                    label: t("executive.sections.procurement.pendingApproval"),
                    value: sectionCountText(locale, data.requests.pending_approval),
                  },
                  {
                    key: "partial",
                    label: t("executive.sections.procurement.partiallySourced"),
                    value: sectionCountText(locale, data.requests.partially_sourced),
                  },
                  {
                    key: "overdue",
                    label: t("executive.sections.procurement.requestsOverdue"),
                    value: sectionCountText(locale, data.requests.overdue),
                    tone: data.requests.overdue > 0 ? "danger" : "neutral",
                  },
                ]}
              />
            </AnalyticsBlock>

            <AnalyticsBlock
              title={t("executive.sections.procurement.orders")}
              testId="procurement-orders"
            >
              <MetricCards
                items={[
                  {
                    key: "total",
                    label: t("executive.sections.procurement.ordersTotal"),
                    value: sectionCountText(locale, data.orders.total),
                  },
                  {
                    key: "amount",
                    label: t("executive.sections.procurement.ordersAmount"),
                    value: amountText(locale, data.orders.total_amount, currency),
                  },
                  {
                    key: "pending",
                    label: t("executive.sections.procurement.pendingApproval"),
                    value: sectionCountText(locale, data.orders.pending_approval),
                  },
                  {
                    key: "partial",
                    label: t("executive.sections.procurement.partiallyDelivered"),
                    value: sectionCountText(locale, data.orders.partially_delivered),
                  },
                  {
                    key: "overdue",
                    label: t("executive.sections.procurement.ordersOverdue"),
                    value: sectionCountText(locale, data.orders.overdue),
                    tone: data.orders.overdue > 0 ? "danger" : "neutral",
                  },
                ]}
              />
            </AnalyticsBlock>

            <LateSuppliersBlock suppliers={data.late_suppliers} />

            <AnalyticsBlock
              title={t("executive.sections.procurement.receipts")}
              hint={t("executive.sections.procurement.receiptsHint")}
              testId="procurement-receipts"
            >
              <MetricCards
                items={[
                  {
                    key: "received",
                    label: t("executive.sections.procurement.quantityReceived"),
                    value: quantityText(locale, data.receipts.quantity_received),
                  },
                  {
                    key: "accepted",
                    label: t("executive.sections.procurement.quantityAccepted"),
                    value: quantityText(locale, data.receipts.quantity_accepted),
                  },
                  {
                    key: "rejected",
                    label: t("executive.sections.procurement.quantityRejected"),
                    value: quantityText(locale, data.receipts.quantity_rejected),
                  },
                  {
                    key: "acceptance",
                    label: t("executive.sections.procurement.acceptanceRate"),
                    value: rateText(locale, data.receipts.acceptance_rate),
                  },
                  {
                    key: "rejection",
                    label: t("executive.sections.procurement.rejectionRate"),
                    value: rateText(locale, data.receipts.rejection_rate),
                    tone: data.receipts.rejection_rate.startsWith("0.0000")
                      ? "neutral"
                      : "warning",
                  },
                ]}
              />
            </AnalyticsBlock>

            <AnalyticsBlock
              title={t("executive.sections.byProject")}
              testId="procurement-by-project"
            >
              <ByProjectTable
                rows={data.by_project}
                fields={PROCUREMENT_FIELDS}
                currency={currency}
                chartField="procurement_orders_overdue"
              />
            </AnalyticsBlock>
          </div>
        );
      }}
    </AnalyticsSectionShell>
  );
}

function LateSuppliersBlock({ suppliers }: { suppliers: ExecutiveLateSupplier[] }) {
  const { t, locale } = useLocale();

  const columns = useMemo<ExecutiveColumn<ExecutiveLateSupplier>[]>(
    () => [
      {
        key: "name",
        header: t("executive.sections.procurement.supplier"),
        render: (row) => row.name,
      },
      {
        key: "overdue",
        header: t("executive.sections.procurement.overdueOrders"),
        numeric: true,
        render: (row) => sectionCountText(locale, row.overdue_orders),
      },
    ],
    [locale, t]
  );

  const chartRows = useMemo<ChartRow[]>(() => {
    let max = 0;
    for (const row of suppliers) if (row.overdue_orders > max) max = row.overdue_orders;
    return suppliers.map((row) => ({
      key: row.supplier_id,
      label: row.name,
      value: sectionCountText(locale, row.overdue_orders),
      ratio: max === 0 ? 0 : row.overdue_orders / max,
    }));
  }, [locale, suppliers]);

  return (
    <AnalyticsBlock
      title={t("executive.sections.procurement.lateSuppliers")}
      testId="procurement-late-suppliers"
    >
      <ChartWithTable<ExecutiveLateSupplier>
        chart={suppliers.length < 2 ? null : <ChartBars rows={chartRows} />}
        columns={columns}
        rows={suppliers}
        rowKey={(row) => row.supplier_id}
        caption={t("executive.sections.procurement.lateSuppliersCaption")}
      />
    </AnalyticsBlock>
  );
}

export function ExecutiveProcurementSectionView() {
  return (
    <ExecutiveGuard sectionCode={EXECUTIVE_PERMISSIONS.viewOperations}>
      <ProcurementContent />
    </ExecutiveGuard>
  );
}

// =============================================================================
// 3. Анбор
// =============================================================================

function WarehouseContent() {
  const { t, locale } = useLocale();
  const state = useAnalyticsSection("warehouse");

  return (
    <AnalyticsSectionShell
      state={state}
      titleKey="executive.sections.warehouse.title"
      subtitleKey="executive.sections.warehouse.subtitle"
    >
      {(data) => (
        <div className="stack" style={{ gap: 16 }}>
          {/* Огоҳиҳо ТАНҲО ҳангоми хондашавандагии захира меоянд: барои
              scope-и чандлоиҳагӣ `_warehouse` барвақт бармегардад ва калиди
              `alerts` умуман намеояд. */}
          {data.alerts === undefined ? null : <WarehouseAlertsBlock alerts={data.alerts} />}

          <BlockOrNotice
            title={t("executive.sections.warehouse.stock")}
            block={data.stock}
            testId="warehouse-stock"
          >
            {(stock) => (
              <MetricCards
                items={[
                  {
                    key: "on_hand",
                    label: t("executive.sections.warehouse.onHand"),
                    value: quantityText(locale, stock.on_hand_total),
                  },
                  {
                    key: "reserved",
                    label: t("executive.sections.warehouse.reserved"),
                    value: quantityText(locale, stock.reserved_total),
                  },
                  {
                    key: "in_transit",
                    label: t("executive.sections.warehouse.inTransit"),
                    value: quantityText(locale, stock.in_transit_total),
                  },
                  {
                    key: "low",
                    label: t("executive.sections.warehouse.lowStock"),
                    value: sectionCountText(locale, stock.low_stock_materials),
                  },
                  {
                    key: "out",
                    label: t("executive.sections.warehouse.stockout"),
                    value: sectionCountText(locale, stock.out_of_stock_materials),
                  },
                  {
                    key: "counts",
                    label: t("executive.sections.warehouse.pendingCounts"),
                    value: sectionCountText(locale, stock.pending_stock_counts),
                  },
                ]}
              />
            )}
          </BlockOrNotice>

          <BlockOrNotice
            title={t("executive.sections.warehouse.value")}
            block={data.value}
            testId="warehouse-value"
          >
            {(value) => (
              <MetricCards
                footnote={t("executive.sections.warehouse.unvaluedHint")}
                items={[
                  {
                    key: "total",
                    label: t("executive.sections.warehouse.totalValue"),
                    value: quantityText(locale, value.total_value),
                  },
                  {
                    key: "reserved",
                    label: t("executive.sections.warehouse.reservedValue"),
                    value: quantityText(locale, value.reserved_value),
                  },
                  {
                    key: "slow",
                    label: t("executive.sections.warehouse.slowMovingValue"),
                    value: quantityText(locale, value.slow_moving_value),
                  },
                  {
                    key: "slow_days",
                    label: t("executive.sections.warehouse.slowMovingDays"),
                    value: sectionCountText(locale, value.slow_moving_days),
                  },
                  {
                    key: "unvalued",
                    label: t("executive.sections.warehouse.unvaluedItems"),
                    value: sectionCountText(locale, value.unvalued_items),
                  },
                ]}
              />
            )}
          </BlockOrNotice>

          {isAvailable(data.consumption) ? (
            <ConsumptionBlocks
              byProject={data.consumption.by_project}
              byMonth={data.consumption.by_month}
            />
          ) : (
            <UnavailableBlock
              title={t("executive.sections.warehouse.consumption")}
              block={data.consumption}
              testId="warehouse-consumption"
            />
          )}
        </div>
      )}
    </AnalyticsSectionShell>
  );
}

function WarehouseAlertsBlock({
  alerts,
}: {
  alerts: { low_stock: number; stockout: number; quarantine: number; expiring: number };
}) {
  const { t, locale } = useLocale();
  return (
    <AnalyticsBlock title={t("executive.sections.warehouse.alerts")} testId="warehouse-alerts">
      <MetricCards
        items={[
          {
            key: "low",
            label: t("executive.sections.warehouse.lowStock"),
            value: sectionCountText(locale, alerts.low_stock),
            tone: alerts.low_stock > 0 ? "warning" : "neutral",
          },
          {
            key: "stockout",
            label: t("executive.sections.warehouse.stockout"),
            value: sectionCountText(locale, alerts.stockout),
            tone: alerts.stockout > 0 ? "danger" : "neutral",
          },
          {
            key: "quarantine",
            label: t("executive.sections.warehouse.quarantine"),
            value: sectionCountText(locale, alerts.quarantine),
          },
          {
            key: "expiring",
            label: t("executive.sections.warehouse.expiring"),
            value: sectionCountText(locale, alerts.expiring),
          },
        ]}
      />
    </AnalyticsBlock>
  );
}

function ConsumptionBlocks({
  byProject,
  byMonth,
}: {
  byProject: ExecutiveWarehouseConsumptionProject[];
  byMonth: ExecutiveWarehouseConsumptionMonth[];
}) {
  const { t, locale } = useLocale();
  const noProject = t("executive.sections.warehouse.noProject");
  const noMonth = t("executive.sections.noMonth");

  const projectColumns = useMemo<ExecutiveColumn<ExecutiveWarehouseConsumptionProject>[]>(
    () => [
      {
        key: "project",
        header: t("executive.sections.project"),
        render: (row) => row.project_id ?? noProject,
      },
      {
        key: "quantity",
        header: t("executive.sections.quantity"),
        numeric: true,
        render: (row) => quantityText(locale, row.quantity),
      },
    ],
    [locale, noProject, t]
  );

  const monthColumns = useMemo<ExecutiveColumn<ExecutiveWarehouseConsumptionMonth>[]>(
    () => [
      {
        key: "month",
        header: t("executive.sections.month"),
        render: (row) => monthText(locale, row.month, noMonth),
      },
      {
        key: "quantity",
        header: t("executive.sections.quantity"),
        numeric: true,
        render: (row) => quantityText(locale, row.quantity),
      },
    ],
    [locale, noMonth, t]
  );

  const monthChart = useMemo<ChartRow[]>(() => {
    let max = 0;
    for (const row of byMonth) {
      const magnitude = Math.abs(chartValue(row.quantity));
      if (magnitude > max) max = magnitude;
    }
    return byMonth.map((row) => ({
      key: row.month ?? "unknown",
      label: monthText(locale, row.month, noMonth),
      value: quantityText(locale, row.quantity),
      ratio: max === 0 ? 0 : Math.abs(chartValue(row.quantity)) / max,
    }));
  }, [byMonth, locale, noMonth]);

  return (
    <AnalyticsBlock
      title={t("executive.sections.warehouse.consumption")}
      testId="warehouse-consumption"
    >
      <ChartWithTable<ExecutiveWarehouseConsumptionMonth>
        title={t("executive.sections.warehouse.consumptionByMonth")}
        chart={byMonth.length < 2 ? null : <ChartBars rows={monthChart} />}
        columns={monthColumns}
        rows={byMonth}
        rowKey={(row) => row.month ?? "unknown"}
        caption={t("executive.sections.warehouse.consumptionByMonthCaption")}
      />
      <ChartWithTable<ExecutiveWarehouseConsumptionProject>
        title={t("executive.sections.warehouse.consumptionByProject")}
        chart={null}
        columns={projectColumns}
        rows={byProject}
        rowKey={(row) => row.project_id ?? "none"}
        caption={t("executive.sections.warehouse.consumptionByProjectCaption")}
      />
    </AnalyticsBlock>
  );
}

export function ExecutiveWarehouseSectionView() {
  return (
    <ExecutiveGuard sectionCode={EXECUTIVE_PERMISSIONS.viewOperations}>
      <WarehouseContent />
    </ExecutiveGuard>
  );
}

// =============================================================================
// 4. Сифат
// =============================================================================

const QUALITY_FIELDS = [
  "inspections_decided",
  "inspections_passed",
  "inspection_pass_rate",
  "defects_total",
  "defects_open",
  "defects_overdue",
  "defects_critical_open",
] as const;

function QualityContent() {
  const { t, locale } = useLocale();
  const state = useAnalyticsSection("quality");
  const noResolution = t("executive.sections.quality.noResolution");

  return (
    <AnalyticsSectionShell
      state={state}
      titleKey="executive.sections.quality.title"
      subtitleKey="executive.sections.quality.subtitle"
    >
      {(data) => (
        <div className="stack" style={{ gap: 16 }}>
          <AnalyticsBlock
            title={t("executive.sections.quality.inspections")}
            hint={t("executive.sections.quality.denominator")}
            testId="quality-inspections"
          >
            <MetricCards
              items={[
                {
                  key: "decided",
                  label: t("executive.sections.quality.decided"),
                  value: sectionCountText(locale, data.inspections.decided),
                },
                {
                  key: "passed",
                  label: t("executive.sections.quality.passed"),
                  value: sectionCountText(locale, data.inspections.passed),
                },
                {
                  key: "pass_rate",
                  label: t("executive.sections.quality.passRate"),
                  value: rateText(locale, data.inspections.pass_rate),
                },
              ]}
            />
          </AnalyticsBlock>

          <AnalyticsBlock title={t("executive.sections.quality.defects")} testId="quality-defects">
            <MetricCards
              items={[
                {
                  key: "total",
                  label: t("executive.field.defects_total"),
                  value: sectionCountText(locale, data.defects.total),
                },
                {
                  key: "open",
                  label: t("executive.field.defects_open"),
                  value: sectionCountText(locale, data.defects.open),
                },
                {
                  key: "overdue",
                  label: t("executive.field.defects_overdue"),
                  value: sectionCountText(locale, data.defects.overdue),
                },
                {
                  key: "critical",
                  label: t("executive.field.defects_critical_open"),
                  value: sectionCountText(locale, data.defects.critical_open),
                  tone: data.defects.critical_open > 0 ? "danger" : "neutral",
                },
                {
                  key: "resolution",
                  label: t("executive.sections.quality.avgResolutionHours"),
                  value: hoursText(locale, data.defects.average_resolution_hours, noResolution),
                },
                {
                  key: "verification",
                  label: t("executive.sections.quality.avgVerificationHours"),
                  value: hoursText(locale, data.defects.average_verification_hours, noResolution),
                },
              ]}
            />
          </AnalyticsBlock>

          <AnalyticsBlock
            title={t("executive.sections.quality.handoverSnags")}
            hint={t("executive.sections.quality.openDefinition")}
            testId="quality-handover-snags"
          >
            <MetricCards
              items={[
                {
                  key: "total",
                  label: t("executive.sections.quality.snagsTotal"),
                  value: sectionCountText(locale, data.handover_snags.total),
                },
                {
                  key: "open",
                  label: t("executive.sections.quality.snagsOpen"),
                  value: sectionCountText(locale, data.handover_snags.open),
                },
                {
                  key: "resolved",
                  label: t("executive.sections.quality.snagsResolved"),
                  value: sectionCountText(locale, data.handover_snags.resolved),
                },
                {
                  key: "resolution",
                  label: t("executive.sections.quality.avgResolutionHours"),
                  value: hoursText(
                    locale,
                    data.handover_snags.average_resolution_hours,
                    noResolution
                  ),
                },
              ]}
            />
          </AnalyticsBlock>

          <AnalyticsBlock title={t("executive.sections.byProject")} testId="quality-by-project">
            <ByProjectTable
              rows={data.by_project}
              fields={QUALITY_FIELDS}
              currency=""
              chartField="defects_open"
            />
          </AnalyticsBlock>
        </div>
      )}
    </AnalyticsSectionShell>
  );
}

export function ExecutiveQualitySectionView() {
  return (
    <ExecutiveGuard sectionCode={EXECUTIVE_PERMISSIONS.viewOperations}>
      <QualityContent />
    </ExecutiveGuard>
  );
}

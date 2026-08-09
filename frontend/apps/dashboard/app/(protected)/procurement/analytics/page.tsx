"use client";

// Таҳлили таъминот — аз endpoint-ҳои ВОҚЕИИ analytics:
// `client.procurement.analytics.summary()` (сарлавҳа, кэшдор),
// `client.procurement.analytics.purchaseOrders()` (ҳолат/моҳ),
// `client.procurement.analytics.suppliers()` (сифати таъминкунанда).
//
// Workaround-и пешина (count-и рӯйхатҳо бо `page_size: 1`) хориҷ шуд: ҳамаи
// aggregate-ҳо дар СЕРВЕР ҳисоб мешаванд, клиент танҳо render мекунад. Пул ва
// ҳиссаҳо сатри Decimal мебошанд; ягона табдили клиентӣ форматкунии ҳиссаи
// 0…1 ба фоиз барои НАМОИШ аст.

import type { ReactNode } from "react";
import { PURCHASE_ORDER_STATUSES } from "@buildhub/types/src/procurement";
import type {
  ProcurementSupplierRow,
  PurchaseOrderStatus,
} from "@buildhub/types/src/procurement";
import { useLocale } from "../../../locale";
import {
  PROCUREMENT_NAMESPACES,
  ProcurementEmptyState,
  ProcurementErrorState,
  ProcurementGuard,
  ProcurementLoadingState,
  ProcurementPageHeader,
  ProcurementTable,
  panelStyle,
  procurementColors,
  procurementRoutes,
  useProcurementError,
  useProcurementOrderAnalytics,
  useProcurementSummary,
  useProcurementSupplierAnalytics,
  type ProcurementColumn,
  type ProcurementQueryState,
} from "../../../features/procurement";

/**
 * Ҳиссаи серверии 0…1 (сатри Decimal, квант 0.0001) -> фоиз барои НАМОИШ.
 * Ин ҳисоби домен нест — таносубро сервер ҳисоб кардааст.
 */
function ratePercentText(rate: string): string {
  return `${(Number.parseFloat(rate) * 100).toFixed(1)}%`;
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div
      style={{
        display: "grid",
        gap: 4,
        padding: 16,
        border: `1px solid ${procurementColors.border}`,
        borderRadius: 12,
        background: procurementColors.surface,
      }}
    >
      <span style={{ fontSize: 24, fontWeight: 700 }}>{value}</span>
      <span style={{ fontSize: 13, color: procurementColors.textMuted }}>{label}</span>
    </div>
  );
}

/** Печонаи ягонаи «боркунӣ/хато/маълумот» барои ҳар бахши таҳлил. */
function SectionState<TData>({
  query,
  children,
}: {
  query: ProcurementQueryState<TData>;
  children: (data: TData) => ReactNode;
}) {
  const errors = useProcurementError();
  if (query.error !== null && query.error !== undefined) {
    return (
      <ProcurementErrorState
        compact
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        onRetry={query.reload}
      />
    );
  }
  if (query.loading || query.data === null || query.data === undefined) {
    return <ProcurementLoadingState rows={3} />;
  }
  return <>{children(query.data)}</>;
}

/** Сатри ҷадвали «фармоишҳо аз рӯи ҳолат» — шумораи серверии як ҳолат. */
interface OrderStatusRow {
  status: PurchaseOrderStatus;
  orders: number;
}

function AnalyticsContent() {
  const { t } = useLocale();

  const summary = useProcurementSummary();
  const orders = useProcurementOrderAnalytics();
  const suppliers = useProcurementSupplierAnalytics();

  const orderColumns: ReadonlyArray<ProcurementColumn<OrderStatusRow>> = [
    {
      key: "status",
      header: t("procurement.orders.field.status"),
      render: (row) => t(`${PROCUREMENT_NAMESPACES.orderStatus}.${row.status}`),
    },
    {
      key: "orders",
      header: t("procurement.common.analyticsCount"),
      numeric: true,
      render: (row) => String(row.orders),
    },
  ];

  const supplierColumns: ReadonlyArray<ProcurementColumn<ProcurementSupplierRow>> = [
    {
      key: "name",
      header: t("procurement.common.analytics.supplier"),
      render: (row) => row.name,
    },
    {
      key: "receipts",
      header: t("procurement.common.analytics.receipts"),
      numeric: true,
      render: (row) => String(row.receipts),
    },
    {
      key: "on_time_rate",
      header: t("procurement.common.analytics.onTimeRate"),
      numeric: true,
      render: (row) => ratePercentText(row.on_time_rate),
    },
    {
      key: "acceptance_rate",
      header: t("procurement.common.analytics.acceptanceRate"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => ratePercentText(row.acceptance_rate),
    },
    {
      key: "rejection_rate",
      header: t("procurement.common.analytics.rejectionRate"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => ratePercentText(row.rejection_rate),
    },
    {
      key: "average_lead_time_days",
      header: t("procurement.common.analytics.leadTimeDays"),
      numeric: true,
      hideOnMobile: true,
      // Decimal ҳамчун САТР — миёнаи серверӣ айнан нишон дода мешавад.
      render: (row) => (row.average_lead_time_days === null ? "—" : row.average_lead_time_days),
    },
    {
      key: "expiring_contracts",
      header: t("procurement.common.analytics.expiringContracts"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => String(row.expiring_contracts),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={t("procurement.common.analyticsTitle")}
        subtitle={t("procurement.common.analyticsSubtitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.common.analyticsTitle") },
        ]}
      />

      {/* --- ҷамъбаст (`analytics/summary/`) --- */}
      <section aria-label={t("procurement.common.analytics.summaryTitle")}>
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>
          {t("procurement.common.analytics.summaryTitle")}
        </h2>
        <SectionState query={summary}>
          {(data) => (
            <div
              style={{
                display: "grid",
                gap: 12,
                gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
              }}
            >
              <StatCard
                label={t("procurement.common.analytics.openRequests")}
                value={data.open_purchase_requests}
              />
              <StatCard
                label={t("procurement.common.analytics.pendingApprovals")}
                value={data.pending_approvals}
              />
              <StatCard
                label={t("procurement.common.analytics.activeRfqs")}
                value={data.active_rfqs}
              />
              <StatCard
                label={t("procurement.common.analytics.quotationsAwaiting")}
                value={data.quotations_awaiting}
              />
              <StatCard
                label={t("procurement.common.analytics.orderTotal")}
                value={data.purchase_order_total}
              />
              <StatCard
                label={t("procurement.common.analytics.overdueOrders")}
                value={data.overdue_purchase_orders}
              />
              <StatCard
                label={t("procurement.common.analytics.partialDeliveries")}
                value={data.partial_deliveries}
              />
              <StatCard
                label={t("procurement.common.analytics.rejectedReceipts")}
                value={data.rejected_receipts}
              />
            </div>
          )}
        </SectionState>
      </section>

      <div
        style={{
          display: "grid",
          gap: 16,
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
        }}
      >
        {/* --- фармоишҳо (`analytics/purchase-orders/`) --- */}
        <section
          className="stack"
          style={{ ...panelStyle, gap: 10 }}
          aria-label={t("procurement.common.analytics.ordersByStatus")}
        >
          <h2 style={{ margin: 0, fontSize: 16 }}>
            {t("procurement.common.analytics.ordersByStatus")}
          </h2>
          <SectionState query={orders}>
            {(data) => (
              <>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                  {`${t("procurement.common.analyticsCount")}: ${data.total} · ${t("procurement.common.analytics.orderTotal")}: ${data.total_amount}`}
                </p>
                <ProcurementTable
                  caption={t("procurement.common.analytics.ordersByStatus")}
                  columns={orderColumns}
                  rows={PURCHASE_ORDER_STATUSES.map((status) => ({
                    status,
                    orders: data.by_status[status],
                  }))}
                  rowKey={(row) => row.status}
                />
              </>
            )}
          </SectionState>
        </section>

        {/* --- таъминкунандагон (`analytics/suppliers/`) --- */}
        <section
          className="stack"
          style={{ ...panelStyle, gap: 10 }}
          aria-label={t("procurement.common.analytics.supplierQuality")}
        >
          <h2 style={{ margin: 0, fontSize: 16 }}>
            {t("procurement.common.analytics.supplierQuality")}
          </h2>
          <SectionState query={suppliers}>
            {(data) =>
              data.suppliers.length === 0 ? (
                <ProcurementEmptyState
                  compact
                  title={t("procurement.common.emptyTitle")}
                  hint=""
                />
              ) : (
                <ProcurementTable
                  caption={t("procurement.common.analytics.supplierQuality")}
                  columns={supplierColumns}
                  rows={data.suppliers}
                  rowKey={(row) => row.supplier_id}
                />
              )
            }
          </SectionState>
        </section>
      </div>
    </div>
  );
}

export default function ProcurementAnalyticsPage() {
  return (
    <ProcurementGuard>
      <AnalyticsContent />
    </ProcurementGuard>
  );
}

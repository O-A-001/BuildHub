"use client";

// Рӯйхати интиқолҳои таъминкунанда. `received_quantity`-ро танҳо GRN-и анбор
// менависад — ин ҷо танҳо факти расиш сабт мешавад.

import Link from "next/link";
import type { SupplierDelivery } from "@buildhub/types/src/procurement";
import { useLocale } from "../../../locale";
import {
  ProcurementEmptyState,
  ProcurementErrorState,
  ProcurementField,
  ProcurementFilters,
  ProcurementGuard,
  ProcurementPageHeader,
  ProcurementPagination,
  ProcurementTable,
  controlStyle,
  dateText,
  procurementRoutes,
  shortId,
  useDeliveryList,
  useProcurementError,
  type ProcurementColumn,
} from "../../../features/procurement";

function DeliveriesContent() {
  const { t } = useLocale();
  const errors = useProcurementError();
  const list = useDeliveryList();

  const columns: ReadonlyArray<ProcurementColumn<SupplierDelivery>> = [
    {
      key: "delivery_reference",
      header: t("procurement.deliveries.field.reference"),
      render: (row) => row.delivery_reference,
    },
    {
      key: "order",
      header: t("procurement.deliveries.field.order"),
      render: (row) => (
        <Link href={procurementRoutes.order(row.order)} className="bhp-focusable">
          {shortId(row.order)}
        </Link>
      ),
    },
    {
      key: "vehicle",
      header: t("procurement.deliveries.field.vehicle"),
      hideOnMobile: true,
      render: (row) => (row.vehicle === "" ? t("procurement.common.notSet") : row.vehicle),
    },
    {
      key: "arrived_at",
      header: t("procurement.deliveries.field.arrivedAt"),
      render: (row) => dateText(row.arrived_at, t("procurement.common.notSet")),
    },
    {
      key: "lines",
      header: t("procurement.common.lines"),
      hideOnMobile: true,
      numeric: true,
      render: (row) => String(row.lines.length),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={t("procurement.deliveries.title")}
        subtitle={t("procurement.deliveries.subtitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.deliveries.title") },
        ]}
      />

      <ProcurementFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <ProcurementField
            label={t("procurement.common.search")}
            htmlFor="delivery-search"
            style={{ flex: "1 1 240px" }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="delivery-search"
                type="search"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                placeholder={t("procurement.common.searchPlaceholder")}
                value={list.filters.search}
                onChange={(event) => list.setFilters({ search: event.target.value })}
              />
            )}
          </ProcurementField>
        }
      >
        <ProcurementField
          label={t("procurement.deliveries.field.order")}
          htmlFor="delivery-order"
        >
          {({ describedBy, invalid }) => (
            <input
              id="delivery-order"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.order}
              onChange={(event) => list.setFilters({ order: event.target.value })}
            />
          )}
        </ProcurementField>
      </ProcurementFilters>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("procurement.deliveries.hint.grnPosts")}
      </p>

      {list.error !== null && list.error !== undefined ? (
        <ProcurementErrorState
          variant={errors.isBusinessRule(list.error) ? "businessRule" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : !list.loading && list.items.length === 0 ? (
        <ProcurementEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={
            list.hasActiveFilters
              ? t("procurement.common.noResults")
              : t("procurement.deliveries.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("procurement.common.noResultsHint")
              : t("procurement.deliveries.emptyHint")
          }
        />
      ) : (
        <ProcurementTable
          caption={t("procurement.deliveries.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <ProcurementPagination
        page={list.page}
        pageCount={list.pageCount}
        count={list.count}
        pageSize={list.pageSize}
        onPage={list.setPage}
        disabled={list.loading}
      />
    </div>
  );
}

export default function ProcurementDeliveriesPage() {
  return (
    <ProcurementGuard>
      <DeliveriesContent />
    </ProcurementGuard>
  );
}

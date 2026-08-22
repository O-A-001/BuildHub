"use client";

// Рӯйхати фармоишҳои харид — ҷамъҳо аз сервер, филтрҳо дар URL.
//
// Сутуни «Таъминкунанда» НОМ нишон медиҳад: `PurchaseOrderSerializer` танҳо
// UUID медиҳад, аз ин рӯ ном аз рӯйхати таъминкунандагон ҳал мешавад
// (`shortId` танҳо fallback аст, вақте сабт дар рӯйхат нест).

import Link from "next/link";
import {
  PURCHASE_ORDER_STATUSES,
  type PurchaseOrder,
} from "@buildhub/types/src/procurement";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../locale";
import {
  PROCUREMENT_NAMESPACES,
  PROCUREMENT_PERMISSIONS,
  ProcurementEmptyState,
  ProcurementErrorState,
  ProcurementField,
  ProcurementFilters,
  ProcurementGuard,
  ProcurementPageHeader,
  ProcurementPagination,
  ProcurementStatusBadge,
  ProcurementTable,
  controlStyle,
  dateText,
  nameResolver,
  procurementColors,
  procurementRoutes,
  shortId,
  supplierLabel,
  useOrderList,
  useProcurementError,
  useSupplierOptions,
  type ProcurementColumn,
} from "../../../features/procurement";

function OrdersContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useProcurementError();
  const list = useOrderList();
  const supplierOptions = useSupplierOptions();

  const canCreate = hasPermission(PROCUREMENT_PERMISSIONS.manage);
  const supplierName = nameResolver(supplierOptions.data?.results ?? [], supplierLabel);

  const columns: ReadonlyArray<ProcurementColumn<PurchaseOrder>> = [
    {
      key: "number",
      header: t("procurement.orders.field.number"),
      render: (row) => (
        <Link href={procurementRoutes.order(row.id)} className="bhp-focusable">
          {row.number === "" ? shortId(row.id) : row.number}
        </Link>
      ),
    },
    {
      key: "status",
      header: t("procurement.orders.field.status"),
      render: (row) => (
        <ProcurementStatusBadge
          code={row.status}
          namespace={PROCUREMENT_NAMESPACES.orderStatus}
        />
      ),
    },
    {
      key: "supplier",
      header: t("procurement.orders.field.supplier"),
      hideOnMobile: true,
      render: (row) => (
        <Link href={procurementRoutes.supplier(row.supplier)} className="bhp-focusable">
          {supplierName(row.supplier)}
        </Link>
      ),
    },
    {
      key: "issued_at",
      header: t("procurement.orders.field.issuedAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.issued_at, t("procurement.common.notSet")),
    },
    {
      key: "total_amount",
      header: t("procurement.orders.field.totalAmount"),
      numeric: true,
      render: (row) => `${row.total_amount} ${row.currency}`,
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={t("procurement.orders.title")}
        subtitle={t("procurement.orders.subtitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.orders.title") },
        ]}
        actions={
          canCreate ? (
            <Link
              href={procurementRoutes.orderNew}
              className="bhp-focusable"
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                background: procurementColors.accent,
                color: "#fff",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              {t("procurement.orders.createTitle")}
            </Link>
          ) : null
        }
      />

      <ProcurementFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <ProcurementField
            label={t("procurement.common.search")}
            htmlFor="order-search"
            style={{ flex: "1 1 240px" }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="order-search"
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
        <ProcurementField label={t("procurement.orders.field.status")} htmlFor="order-status">
          {({ describedBy, invalid }) => (
            <select
              id="order-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("procurement.common.all")}</option>
              {PURCHASE_ORDER_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${PROCUREMENT_NAMESPACES.orderStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </ProcurementField>
      </ProcurementFilters>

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
              : t("procurement.orders.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("procurement.common.noResultsHint")
              : t("procurement.orders.emptyHint")
          }
        />
      ) : (
        <ProcurementTable
          caption={t("procurement.orders.title")}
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

export default function ProcurementOrdersPage() {
  return (
    <ProcurementGuard>
      <OrdersContent />
    </ProcurementGuard>
  );
}

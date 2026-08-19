"use client";

// Рӯйхати қабули мол (GRN) бо филтрҳои воқеии backend.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { GOODS_RECEIPT_STATUSES, type GoodsReceipt } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WarehouseEmptyState,
  WarehouseErrorState,
  WarehouseField,
  WarehouseFilters,
  WarehouseGuard,
  WarehousePageHeader,
  WarehousePagination,
  WarehouseStatusBadge,
  WarehouseTable,
  controlStyle,
  useWarehouseError,
  warehouseColors,
  type WarehouseColumn,
} from "../../../features/warehouse/shared";
import {
  useReceiptList,
  useSupplierNameOptions,
  useWarehouseOptions,
} from "../../../features/warehouse/hooks";
import {
  RECEIPT_ORDERING_OPTIONS,
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  dateText,
  nameResolver,
  shortId,
  supplierLabel,
  warehouseLabel,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

function ReceiptsContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useWarehouseError();
  const list = useReceiptList();
  const warehouses = useWarehouseOptions();
  const suppliers = useSupplierNameOptions();

  // Ном ба ҷои порчаи UUID — serializer ҳанӯз танҳо ID медиҳад.
  const warehouseName = nameResolver(warehouses.data?.results ?? [], warehouseLabel);
  const supplierName = nameResolver(suppliers.data?.results ?? [], supplierLabel);

  const canReceive = hasPermission(WAREHOUSE_PERMISSIONS.receive);

  const columns: ReadonlyArray<WarehouseColumn<GoodsReceipt>> = [
    {
      key: "number",
      header: t("warehouse.receiving.field.number"),
      render: (row) => (
        <Link href={warehouseRoutes.receipt(row.id)} className="bhw-focusable">
          {row.number === "" ? shortId(row.id) : row.number}
        </Link>
      ),
    },
    {
      key: "status",
      header: t("warehouse.receiving.field.status"),
      render: (row) => (
        <WarehouseStatusBadge code={row.status} namespace={WAREHOUSE_NAMESPACES.receiptStatus} />
      ),
    },
    {
      key: "warehouse",
      header: t("warehouse.receiving.field.warehouse"),
      hideOnMobile: true,
      render: (row) => warehouseName(row.warehouse),
    },
    {
      key: "supplier",
      header: t("warehouse.receiving.field.supplier"),
      hideOnMobile: true,
      render: (row) =>
        row.supplier === null ? t("warehouse.common.notSet") : supplierName(row.supplier),
    },
    {
      key: "received_at",
      header: t("warehouse.receiving.field.receivedAt"),
      render: (row) => dateText(row.received_at, t("warehouse.common.notSet")),
    },
    {
      key: "posted_at",
      header: t("warehouse.receiving.field.postedAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.posted_at, t("warehouse.common.notSet")),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.receiving.title")}
        subtitle={t("warehouse.receiving.subtitle")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.receiving.title") },
        ]}
        actions={
          canReceive ? (
            <Link
              href={warehouseRoutes.receiptNew}
              className="bhw-focusable"
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                background: warehouseColors.accent,
                color: "#fff",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              {t("warehouse.receiving.createTitle")}
            </Link>
          ) : null
        }
      />

      <WarehouseFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WarehouseField label={t("warehouse.receiving.field.warehouse")} htmlFor="receipt-warehouse">
          {({ describedBy, invalid }) => (
            <select
              id="receipt-warehouse"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.warehouse}
              onChange={(event) => list.setFilters({ warehouse: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {(warehouses.data?.results ?? []).map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {`${warehouse.code} — ${warehouse.name}`}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.receiving.field.status")} htmlFor="receipt-status">
          {({ describedBy, invalid }) => (
            <select
              id="receipt-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {GOODS_RECEIPT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.receiptStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.common.sort")} htmlFor="receipt-ordering">
          {({ describedBy, invalid }) => (
            <select
              id="receipt-ordering"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.ordering}
              onChange={(event) => list.setFilters({ ordering: event.target.value })}
            >
              {RECEIPT_ORDERING_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>
      </WarehouseFilters>

      {list.error !== null && list.error !== undefined ? (
        <WarehouseErrorState
          variant={errors.isForbidden(list.error) ? "forbidden" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : !list.loading && list.items.length === 0 ? (
        <WarehouseEmptyState
          variant={list.hasActiveFilters ? "noResults" : "empty"}
          title={
            list.hasActiveFilters ? t("warehouse.common.noResults") : t("warehouse.receiving.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("warehouse.common.noResultsHint")
              : t("warehouse.receiving.emptyHint")
          }
        />
      ) : (
        <WarehouseTable
          caption={t("warehouse.receiving.title")}
          columns={columns}
          rows={list.items}
          rowKey={(row) => row.id}
          loading={list.loading}
        />
      )}

      <WarehousePagination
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

export default function WarehouseReceiptsPage() {
  return (
    <WarehouseGuard>
      <ReceiptsContent />
    </WarehouseGuard>
  );
}

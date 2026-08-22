"use client";

// Рӯйхати ҳаракатҳои захира бо филтрҳои воқеии backend
// (`warehouse`, `movement_type`, `status`) ва нишонаҳои навъ/ҳолат.

import Link from "next/link";
import { useLocale } from "../../../locale";
import { STOCK_MOVEMENT_STATUSES, STOCK_MOVEMENT_TYPES, type StockMovement } from "@buildhub/types";
import {
  WAREHOUSE_MOVEMENT_TONES,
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
  type WarehouseColumn,
} from "../../../features/warehouse/shared";
import { useMovementList, useWarehouseOptions } from "../../../features/warehouse/hooks";
import {
  MOVEMENT_ORDERING_OPTIONS,
  WAREHOUSE_NAMESPACES,
  dateText,
  nameResolver,
  shortId,
  warehouseLabel,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

function MovementsContent() {
  const { t } = useLocale();
  const errors = useWarehouseError();
  const list = useMovementList();
  const warehouses = useWarehouseOptions();

  const warehouseName = nameResolver(warehouses.data?.results ?? [], warehouseLabel);

  const columns: ReadonlyArray<WarehouseColumn<StockMovement>> = [
    {
      key: "number",
      header: t("warehouse.stock.movement.number"),
      render: (row) => (
        <Link href={warehouseRoutes.movement(row.id)} className="bhw-focusable">
          {row.number === "" ? shortId(row.id) : row.number}
        </Link>
      ),
    },
    {
      key: "movement_type",
      header: t("warehouse.stock.movement.type"),
      render: (row) => (
        <WarehouseStatusBadge
          code={row.movement_type}
          namespace={WAREHOUSE_NAMESPACES.movementType}
          toneMap={WAREHOUSE_MOVEMENT_TONES}
          withDot={false}
        />
      ),
    },
    {
      key: "status",
      header: t("warehouse.stock.movement.status"),
      render: (row) => (
        <WarehouseStatusBadge code={row.status} namespace={WAREHOUSE_NAMESPACES.movementStatus} />
      ),
    },
    {
      key: "warehouse",
      header: t("warehouse.stock.movement.warehouse"),
      hideOnMobile: true,
      render: (row) => warehouseName(row.warehouse),
    },
    {
      key: "lines",
      header: t("warehouse.common.lines"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => String(row.lines.length),
    },
    {
      key: "posted_at",
      header: t("warehouse.stock.movement.postedAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.posted_at, t("warehouse.common.notSet")),
    },
    {
      key: "created_at",
      header: t("warehouse.common.date"),
      render: (row) => dateText(row.created_at),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.stock.movementsTitle")}
        subtitle={t("warehouse.common.ledgerHint")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.stock.movementsTitle") },
        ]}
        actions={
          <Link href={warehouseRoutes.transfers} className="bhw-focusable">
            {t("warehouse.stock.transferTitle")}
          </Link>
        }
      />

      <WarehouseFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WarehouseField label={t("warehouse.common.warehouse")} htmlFor="movement-warehouse">
          {({ describedBy, invalid }) => (
            <select
              id="movement-warehouse"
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

        <WarehouseField label={t("warehouse.stock.movement.type")} htmlFor="movement-type">
          {({ describedBy, invalid }) => (
            <select
              id="movement-type"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.movement_type}
              onChange={(event) => list.setFilters({ movement_type: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {STOCK_MOVEMENT_TYPES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.movementType}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.stock.movement.status")} htmlFor="movement-status">
          {({ describedBy, invalid }) => (
            <select
              id="movement-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {STOCK_MOVEMENT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.movementStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.common.sort")} htmlFor="movement-ordering">
          {({ describedBy, invalid }) => (
            <select
              id="movement-ordering"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.ordering}
              onChange={(event) => list.setFilters({ ordering: event.target.value })}
            >
              {MOVEMENT_ORDERING_OPTIONS.map((value) => (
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
            list.hasActiveFilters ? t("warehouse.common.noResults") : t("warehouse.stock.movementsEmpty")
          }
        />
      ) : (
        <WarehouseTable
          caption={t("warehouse.stock.movementsTitle")}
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

export default function WarehouseMovementsPage() {
  return (
    <WarehouseGuard>
      <MovementsContent />
    </WarehouseGuard>
  );
}

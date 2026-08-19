"use client";

// Барӯйхатгирии захира: рӯйхат + сохтани нав (танҳо анбор — snapshot-ро
// сервер мегирад).

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import { STOCK_COUNT_STATUSES, type StockCount } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WarehouseDialog,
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
  useWarehouseMutation,
  warehouseColors,
  type WarehouseColumn,
} from "../../../features/warehouse/shared";
import { NON_FIELD_KEY } from "../../../features/warehouse/shared/errors";
import { useStockCountList, useWarehouseOptions } from "../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  dateText,
  nameResolver,
  shortId,
  warehouseLabel,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

function StockCountsContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();
  const list = useStockCountList();
  const warehouses = useWarehouseOptions();

  const warehouseName = nameResolver(warehouses.data?.results ?? [], warehouseLabel);

  const canAudit = hasPermission(WAREHOUSE_PERMISSIONS.audit);

  const [createOpen, setCreateOpen] = useState(false);
  const [warehouse, setWarehouse] = useState("");

  const create = useWarehouseMutation(
    (body: { warehouse: string }) => client.warehouse.stockCounts.create(body),
    {
      onSuccess: () => {
        setCreateOpen(false);
        setWarehouse("");
        list.reload();
      },
    }
  );
  const createFieldErrors = errors.fieldErrors(create.error);

  const columns: ReadonlyArray<WarehouseColumn<StockCount>> = [
    {
      key: "number",
      header: t("warehouse.stock.count.number"),
      render: (row) => (
        <Link href={warehouseRoutes.stockCount(row.id)} className="bhw-focusable">
          {row.number === "" ? shortId(row.id) : row.number}
        </Link>
      ),
    },
    {
      key: "warehouse",
      header: t("warehouse.stock.count.warehouse"),
      render: (row) => warehouseName(row.warehouse),
    },
    {
      key: "status",
      header: t("warehouse.stock.count.status"),
      render: (row) => (
        <WarehouseStatusBadge code={row.status} namespace={WAREHOUSE_NAMESPACES.countStatus} />
      ),
    },
    {
      key: "snapshot",
      header: t("warehouse.stock.count.snapshotTakenAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.snapshot_taken_at, t("warehouse.common.notSet")),
    },
    {
      key: "lines",
      header: t("warehouse.common.lines"),
      numeric: true,
      render: (row) => String(row.lines.length),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.stock.countsTitle")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.stock.countsTitle") },
        ]}
        actions={
          canAudit ? (
            <button
              type="button"
              className="bhw-focusable"
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                background: warehouseColors.accent,
                color: "#fff",
                fontWeight: 600,
                border: `1px solid ${warehouseColors.accent}`,
                cursor: "pointer",
              }}
              onClick={() => {
                create.reset();
                setCreateOpen(true);
              }}
            >
              {t("warehouse.common.create")}
            </button>
          ) : null
        }
      />

      <WarehouseFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WarehouseField label={t("warehouse.stock.count.warehouse")} htmlFor="count-warehouse">
          {({ describedBy, invalid }) => (
            <select
              id="count-warehouse"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.warehouse}
              onChange={(event) => list.setFilters({ warehouse: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {(warehouses.data?.results ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {`${item.code} — ${item.name}`}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.stock.count.status")} htmlFor="count-status">
          {({ describedBy, invalid }) => (
            <select
              id="count-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {STOCK_COUNT_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.countStatus}.${code}`)}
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
          title={list.hasActiveFilters ? t("warehouse.common.noResults") : t("warehouse.stock.countsEmpty")}
        />
      ) : (
        <WarehouseTable
          caption={t("warehouse.stock.countsTitle")}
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

      <WarehouseDialog
        open={createOpen}
        title={t("warehouse.common.create")}
        pending={create.loading}
        error={
          create.error !== null && create.error !== undefined
            ? (createFieldErrors[NON_FIELD_KEY] ?? errors.message(create.error))
            : null
        }
        confirmDisabled={warehouse === ""}
        onConfirm={() => void create.mutate({ warehouse })}
        onCancel={() => {
          if (create.loading) return;
          setCreateOpen(false);
        }}
      >
        <WarehouseField
          label={t("warehouse.stock.count.warehouse")}
          htmlFor="count-new-warehouse"
          required
          error={createFieldErrors.warehouse}
        >
          {({ describedBy, invalid }) => (
            <select
              id="count-new-warehouse"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={warehouse}
              onChange={(event) => setWarehouse(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {(warehouses.data?.results ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {`${item.code} — ${item.name}`}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>
      </WarehouseDialog>
    </div>
  );
}

export default function WarehouseStockCountsPage() {
  return (
    <WarehouseGuard>
      <StockCountsContent />
    </WarehouseGuard>
  );
}

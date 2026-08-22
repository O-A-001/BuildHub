"use client";

// Интиқоли байнианборӣ: wizard-и сохтан + рӯйхати ҳуҷҷатҳои интиқол.
//
// Рӯйхат ҳамон рӯйхати ҳаракатҳост бо филтри `movement_type=transfer_out` —
// ҳар интиқол маҳз як ҳуҷҷати «баромад» дорад ва ҷуфти «даромад»-и он аз
// тафсилот дастрас аст.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { StockMovement } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WarehouseEmptyState,
  WarehouseErrorState,
  WarehouseGuard,
  WarehousePageHeader,
  WarehousePagination,
  WarehouseStatusBadge,
  WarehouseTable,
  useWarehouseError,
  type WarehouseColumn,
} from "../../../features/warehouse/shared";
import { TransferWizard } from "../../../features/warehouse/components/TransferWizard";
import { useMovementList, useWarehouseOptions } from "../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  dateText,
  nameResolver,
  shortId,
  warehouseLabel,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

function TransfersContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useWarehouseError();

  // Пешфарзи филтр: танҳо ҳуҷҷатҳои transfer_out.
  const list = useMovementList({ movement_type: "transfer_out" });
  const warehouses = useWarehouseOptions();

  const warehouseName = nameResolver(warehouses.data?.results ?? [], warehouseLabel);
  const canTransfer = hasPermission(WAREHOUSE_PERMISSIONS.transfer);

  const columns: ReadonlyArray<WarehouseColumn<StockMovement>> = [
    {
      key: "number",
      header: t("warehouse.stock.movement.number"),
      render: (row) => (
        <Link href={warehouseRoutes.transfer(row.id)} className="bhw-focusable">
          {row.number === "" ? shortId(row.id) : row.number}
        </Link>
      ),
    },
    {
      key: "source",
      header: t("warehouse.stock.transfer.source"),
      render: (row) => warehouseName(row.warehouse),
    },
    {
      key: "destination",
      header: t("warehouse.stock.transfer.destination"),
      render: (row) =>
        row.destination_warehouse === null
          ? t("warehouse.common.notSet")
          : warehouseName(row.destination_warehouse),
    },
    {
      key: "status",
      header: t("warehouse.stock.movement.status"),
      render: (row) => (
        <WarehouseStatusBadge code={row.status} namespace={WAREHOUSE_NAMESPACES.movementStatus} />
      ),
    },
    {
      key: "created_at",
      header: t("warehouse.common.date"),
      hideOnMobile: true,
      render: (row) => dateText(row.created_at),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.stock.transferTitle")}
        subtitle={t("warehouse.stock.transfer.atomicHint")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.stock.transferTitle") },
        ]}
      />

      {canTransfer ? <TransferWizard onCreated={() => list.reload()} /> : null}

      {list.error !== null && list.error !== undefined ? (
        <WarehouseErrorState
          variant={errors.isForbidden(list.error) ? "forbidden" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error)}
          onRetry={list.reload}
        />
      ) : !list.loading && list.items.length === 0 ? (
        <WarehouseEmptyState title={t("warehouse.stock.movementsEmpty")} />
      ) : (
        <WarehouseTable
          caption={t("warehouse.stock.transferTitle")}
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

export default function WarehouseTransfersPage() {
  return (
    <WarehouseGuard>
      <TransfersContent />
    </WarehouseGuard>
  );
}

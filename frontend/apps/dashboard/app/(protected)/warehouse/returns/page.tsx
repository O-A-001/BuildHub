"use client";

// Баргардонии мавод ба анбор: рӯйхат + амалҳои approve/receive дар сатр.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  MATERIAL_RETURN_CONDITIONS,
  MATERIAL_RETURN_STATUSES,
  type MaterialReturn,
} from "@buildhub/types";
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
  WarehouseVersionConflictDialog,
  controlStyle,
  useWarehouseError,
  useWarehouseMutation,
  type WarehouseColumn,
} from "../../../features/warehouse/shared";
import { useReturnList, useWarehouseOptions } from "../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  nameResolver,
  shortId,
  warehouseLabel,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

function ReturnsContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();
  const list = useReturnList();
  const warehouses = useWarehouseOptions();

  // Ном ба ҷои порчаи UUID. `issue` ҳамчун ID мемонад — рӯйхати ҳуҷҷатҳои
  // додани мавод ҳамчун луғат бор карда намешавад (ниг. ҳисобот).
  const warehouseName = nameResolver(warehouses.data?.results ?? [], warehouseLabel);

  // Backend (`MaterialReturnViewSet`): approve — `warehouse.manage`,
  // receive — `warehouse.receive`; `warehouse.issue` танҳо барои create аст,
  // ки дар ин саҳифа тугма надорад.
  const canManage = hasPermission(WAREHOUSE_PERMISSIONS.manage);
  const canReceive = hasPermission(WAREHOUSE_PERMISSIONS.receive);
  const [conflict, setConflict] = useState<unknown>(null);

  const approve = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.materialReturns.approve(id, version),
    { onSuccess: () => list.reload(), onStale: (raised) => setConflict(raised) }
  );
  const receive = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.materialReturns.receive(id, version),
    { onSuccess: () => list.reload(), onStale: (raised) => setConflict(raised) }
  );

  const actionError = approve.error ?? receive.error;

  const columns: ReadonlyArray<WarehouseColumn<MaterialReturn>> = [
    {
      key: "issue",
      header: t("warehouse.returns.field.issue"),
      render: (row) => <code>{shortId(row.issue)}</code>,
    },
    {
      key: "warehouse",
      header: t("warehouse.returns.field.warehouse"),
      hideOnMobile: true,
      render: (row) => warehouseName(row.warehouse),
    },
    {
      key: "status",
      header: t("warehouse.common.status"),
      render: (row) => (
        <WarehouseStatusBadge code={row.status} namespace={WAREHOUSE_NAMESPACES.returnStatus} />
      ),
    },
    {
      key: "condition",
      header: t("warehouse.returns.field.condition"),
      render: (row) => t(`${WAREHOUSE_NAMESPACES.returnCondition}.${row.condition}`),
    },
    {
      key: "lines",
      header: t("warehouse.common.lines"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => String(row.lines.length),
    },
    {
      key: "actions",
      header: t("warehouse.common.actions"),
      render: (row) =>
        canManage || canReceive ? (
          <span className="row" style={{ gap: 6 }}>
            {canManage && row.status === "draft" ? (
              <button
                type="button"
                className="bhw-focusable"
                disabled={approve.loading}
                onClick={() => void approve.mutate(row.id, row.row_version)}
              >
                {t("warehouse.returns.action.approve")}
              </button>
            ) : null}
            {canReceive && row.status === "approved" ? (
              <button
                type="button"
                className="bhw-focusable"
                disabled={receive.loading}
                onClick={() => void receive.mutate(row.id, row.row_version)}
              >
                {t("warehouse.returns.action.receive")}
              </button>
            ) : null}
          </span>
        ) : (
          <span className="muted">—</span>
        ),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.returns.title")}
        subtitle={t("warehouse.returns.subtitle")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.returns.title") },
        ]}
      />

      <WarehouseFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WarehouseField label={t("warehouse.common.status")} htmlFor="return-status">
          {({ describedBy, invalid }) => (
            <select
              id="return-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {MATERIAL_RETURN_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.returnStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.returns.field.condition")} htmlFor="return-condition">
          {({ describedBy, invalid }) => (
            <select
              id="return-condition"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.condition}
              onChange={(event) => list.setFilters({ condition: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {MATERIAL_RETURN_CONDITIONS.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.returnCondition}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>
      </WarehouseFilters>

      {actionError !== null && actionError !== undefined && !errors.isStale(actionError) ? (
        <WarehouseErrorState
          variant={errors.isBusinessRule(actionError) ? "businessRule" : "error"}
          message={errors.message(actionError)}
          requestId={errors.requestId(actionError)}
          requiredPermission={errors.requiredPermission(actionError)}
          compact
        />
      ) : null}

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
          title={list.hasActiveFilters ? t("warehouse.common.noResults") : t("warehouse.returns.emptyTitle")}
          hint={
            list.hasActiveFilters ? t("warehouse.common.noResultsHint") : t("warehouse.returns.emptyHint")
          }
        />
      ) : (
        <WarehouseTable
          caption={t("warehouse.returns.title")}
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

      <WarehouseVersionConflictDialog
        error={conflict}
        onReload={() => {
          setConflict(null);
          approve.reset();
          receive.reset();
          list.reload();
        }}
        onDismiss={() => {
          setConflict(null);
          approve.reset();
          receive.reset();
        }}
      />
    </div>
  );
}

export default function WarehouseReturnsPage() {
  return (
    <WarehouseGuard>
      <ReturnsContent />
    </WarehouseGuard>
  );
}

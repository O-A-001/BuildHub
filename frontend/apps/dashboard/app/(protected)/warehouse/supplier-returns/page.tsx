"use client";

// Баргардонӣ ба таъминкунанда: рӯйхат + амалҳои approve/dispatch дар сатр.
//
// Ҳуҷҷат аз тафсилоти GRN сохта мешавад (сарчашмаи сатрҳо — сатрҳои қабул);
// ин ҷо танҳо ҷараёни ҳолат идора мешавад. 409 `stale_version` диалоги
// ихтилофи версияро мекушояд ва рӯйхат аз нав хонда мешавад.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import { SUPPLIER_RETURN_STATUSES, type SupplierReturn } from "@buildhub/types";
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
import {
  useSupplierNameOptions,
  useSupplierReturnList,
} from "../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  nameResolver,
  shortId,
  supplierLabel,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

function SupplierReturnsContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();
  const list = useSupplierReturnList();
  const suppliers = useSupplierNameOptions();

  const supplierName = nameResolver(suppliers.data?.results ?? [], supplierLabel);

  // Backend (`SupplierReturnViewSet`): approve — `warehouse.manage`,
  // dispatch (ва create) — `warehouse.issue`; `warehouse.receive` дар ин
  // флоу ҳеҷ амалеро намекушояд.
  const canManage = hasPermission(WAREHOUSE_PERMISSIONS.manage);
  const canIssue = hasPermission(WAREHOUSE_PERMISSIONS.issue);
  const [conflict, setConflict] = useState<unknown>(null);

  const approve = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.supplierReturns.approve(id, version),
    {
      onSuccess: () => list.reload(),
      onStale: (raised) => setConflict(raised),
    }
  );
  const dispatch = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.supplierReturns.dispatch(id, version),
    {
      onSuccess: () => list.reload(),
      onStale: (raised) => setConflict(raised),
    }
  );

  const actionError = approve.error ?? dispatch.error;

  const columns: ReadonlyArray<WarehouseColumn<SupplierReturn>> = [
    {
      key: "number",
      header: t("warehouse.common.number"),
      render: (row) => <code>{row.number === "" ? shortId(row.id) : row.number}</code>,
    },
    {
      key: "receipt",
      header: t("warehouse.receiving.supplierReturn.receipt"),
      render: (row) => <code>{shortId(row.receipt)}</code>,
    },
    {
      key: "supplier",
      header: t("warehouse.receiving.field.supplier"),
      hideOnMobile: true,
      render: (row) => supplierName(row.supplier),
    },
    {
      key: "status",
      header: t("warehouse.common.status"),
      render: (row) => (
        <WarehouseStatusBadge
          code={row.status}
          namespace={WAREHOUSE_NAMESPACES.supplierReturnStatus}
        />
      ),
    },
    {
      key: "reason",
      header: t("warehouse.receiving.supplierReturn.reason"),
      hideOnMobile: true,
      render: (row) => (row.reason === "" ? t("warehouse.common.notSet") : row.reason),
    },
    {
      key: "actions",
      header: t("warehouse.common.actions"),
      render: (row) =>
        canManage || canIssue ? (
          <span className="row" style={{ gap: 6 }}>
            {canManage && row.status === "draft" ? (
              <button
                type="button"
                className="bhw-focusable"
                disabled={approve.loading}
                onClick={() => void approve.mutate(row.id, row.row_version)}
              >
                {t("warehouse.receiving.supplierReturn.action.approve")}
              </button>
            ) : null}
            {canIssue && row.status === "approved" ? (
              <button
                type="button"
                className="bhw-focusable"
                disabled={dispatch.loading}
                onClick={() => void dispatch.mutate(row.id, row.row_version)}
              >
                {t("warehouse.receiving.supplierReturn.action.dispatch")}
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
        title={t("warehouse.receiving.supplierReturn.title")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.receiving.supplierReturn.title") },
        ]}
      />

      <WarehouseFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WarehouseField label={t("warehouse.common.status")} htmlFor="supplier-return-status">
          {({ describedBy, invalid }) => (
            <select
              id="supplier-return-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {SUPPLIER_RETURN_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.supplierReturnStatus}.${code}`)}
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
          title={
            list.hasActiveFilters
              ? t("warehouse.common.noResults")
              : t("warehouse.receiving.supplierReturn.empty")
          }
        />
      ) : (
        <WarehouseTable
          caption={t("warehouse.receiving.supplierReturn.title")}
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
          dispatch.reset();
          list.reload();
        }}
        onDismiss={() => {
          setConflict(null);
          approve.reset();
          dispatch.reset();
        }}
      />
    </div>
  );
}

export default function WarehouseSupplierReturnsPage() {
  return (
    <WarehouseGuard>
      <SupplierReturnsContent />
    </WarehouseGuard>
  );
}

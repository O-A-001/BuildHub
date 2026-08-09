"use client";

// Истеъмоли мавод: рӯйхат + амалҳои submit/approve дар сатр.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import { MATERIAL_CONSUMPTION_STATUSES, type MaterialConsumption } from "@buildhub/types";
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
import { useConsumptionList } from "../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  dateText,
  shortId,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

function ConsumptionContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();
  const list = useConsumptionList();

  const canIssue = hasPermission(WAREHOUSE_PERMISSIONS.issue);
  // Backend (`MaterialConsumptionViewSet`): submit — `warehouse.issue`,
  // вале approve — маҳз `warehouse.manage` (SoD: прораб худашро тасдиқ намекунад).
  const canManage = hasPermission(WAREHOUSE_PERMISSIONS.manage);
  const [conflict, setConflict] = useState<unknown>(null);

  const submit = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.materialConsumptions.submit(id, version),
    { onSuccess: () => list.reload(), onStale: (raised) => setConflict(raised) }
  );
  const approve = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.materialConsumptions.approve(id, version),
    { onSuccess: () => list.reload(), onStale: (raised) => setConflict(raised) }
  );

  const actionError = submit.error ?? approve.error;

  const columns: ReadonlyArray<WarehouseColumn<MaterialConsumption>> = [
    {
      key: "issue",
      header: t("warehouse.consumptions.field.issue"),
      render: (row) => <code>{shortId(row.issue)}</code>,
    },
    {
      key: "status",
      header: t("warehouse.common.status"),
      render: (row) => (
        <WarehouseStatusBadge code={row.status} namespace={WAREHOUSE_NAMESPACES.consumptionStatus} />
      ),
    },
    {
      key: "consumed_at",
      header: t("warehouse.consumptions.field.consumedAt"),
      render: (row) => dateText(row.consumed_at),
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
        canIssue || canManage ? (
          <span className="row" style={{ gap: 6 }}>
            {canIssue && row.status === "draft" ? (
              <button
                type="button"
                className="bhw-focusable"
                disabled={submit.loading}
                onClick={() => void submit.mutate(row.id, row.row_version)}
              >
                {t("warehouse.consumptions.action.submit")}
              </button>
            ) : null}
            {canManage && row.status === "submitted" ? (
              <button
                type="button"
                className="bhw-focusable"
                disabled={approve.loading}
                onClick={() => void approve.mutate(row.id, row.row_version)}
              >
                {t("warehouse.consumptions.action.approve")}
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
        title={t("warehouse.consumptions.title")}
        subtitle={t("warehouse.consumptions.subtitle")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.consumptions.title") },
        ]}
      />

      <WarehouseFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WarehouseField label={t("warehouse.common.status")} htmlFor="consumption-status">
          {({ describedBy, invalid }) => (
            <select
              id="consumption-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {MATERIAL_CONSUMPTION_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.consumptionStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.consumptions.field.issue")} htmlFor="consumption-issue">
          {({ describedBy, invalid }) => (
            <input
              id="consumption-issue"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.issue}
              onChange={(event) => list.setFilters({ issue: event.target.value })}
            />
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
              : t("warehouse.consumptions.emptyTitle")
          }
          hint={
            list.hasActiveFilters
              ? t("warehouse.common.noResultsHint")
              : t("warehouse.consumptions.emptyHint")
          }
        />
      ) : (
        <WarehouseTable
          caption={t("warehouse.consumptions.title")}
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
          submit.reset();
          approve.reset();
          list.reload();
        }}
        onDismiss={() => {
          setConflict(null);
          submit.reset();
          approve.reset();
        }}
      />
    </div>
  );
}

export default function WarehouseConsumptionPage() {
  return (
    <WarehouseGuard>
      <ConsumptionContent />
    </WarehouseGuard>
  );
}

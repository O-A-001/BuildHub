"use client";

// Рӯйхати додани мавод (Material Issue).

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { MATERIAL_ISSUE_STATUSES, type MaterialIssue } from "@buildhub/types";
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
import { useIssueList, useWarehouseOptions } from "../../../features/warehouse/hooks";
import {
  ISSUE_ORDERING_OPTIONS,
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  dateText,
  nameResolver,
  shortId,
  warehouseLabel,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

function IssuesContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useWarehouseError();
  const list = useIssueList();
  const warehouses = useWarehouseOptions();

  // Ном ба ҷои порчаи UUID. `project` ҳанӯз ID мемонад — модули анбор рӯйхати
  // лоиҳаҳоро бор намекунад (ниг. ҳисобот, вобастагӣ ба backend).
  const warehouseName = nameResolver(warehouses.data?.results ?? [], warehouseLabel);

  const canIssue = hasPermission(WAREHOUSE_PERMISSIONS.issue);

  const columns: ReadonlyArray<WarehouseColumn<MaterialIssue>> = [
    {
      key: "number",
      header: t("warehouse.issues.field.number"),
      render: (row) => (
        <Link href={warehouseRoutes.issue(row.id)} className="bhw-focusable">
          {row.number === "" ? shortId(row.id) : row.number}
        </Link>
      ),
    },
    {
      key: "status",
      header: t("warehouse.issues.field.status"),
      render: (row) => (
        <WarehouseStatusBadge code={row.status} namespace={WAREHOUSE_NAMESPACES.issueStatus} />
      ),
    },
    {
      key: "warehouse",
      header: t("warehouse.issues.field.warehouse"),
      hideOnMobile: true,
      render: (row) => warehouseName(row.warehouse),
    },
    {
      key: "project",
      header: t("warehouse.issues.field.project"),
      hideOnMobile: true,
      render: (row) => <code>{shortId(row.project)}</code>,
    },
    {
      key: "lines",
      header: t("warehouse.common.lines"),
      numeric: true,
      render: (row) => String(row.lines.length),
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
        title={t("warehouse.issues.title")}
        subtitle={t("warehouse.issues.subtitle")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.issues.title") },
        ]}
        actions={
          canIssue ? (
            <Link
              href={warehouseRoutes.issueNew}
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
              {t("warehouse.issues.createTitle")}
            </Link>
          ) : null
        }
      />

      <WarehouseFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WarehouseField label={t("warehouse.issues.field.warehouse")} htmlFor="issue-warehouse">
          {({ describedBy, invalid }) => (
            <select
              id="issue-warehouse"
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

        <WarehouseField label={t("warehouse.issues.field.status")} htmlFor="issue-status">
          {({ describedBy, invalid }) => (
            <select
              id="issue-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {MATERIAL_ISSUE_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.issueStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.issues.field.project")} htmlFor="issue-project">
          {({ describedBy, invalid }) => (
            <input
              id="issue-project"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.project}
              onChange={(event) => list.setFilters({ project: event.target.value })}
            />
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.common.sort")} htmlFor="issue-ordering">
          {({ describedBy, invalid }) => (
            <select
              id="issue-ordering"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.ordering}
              onChange={(event) => list.setFilters({ ordering: event.target.value })}
            >
              {ISSUE_ORDERING_OPTIONS.map((value) => (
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
          title={list.hasActiveFilters ? t("warehouse.common.noResults") : t("warehouse.issues.emptyTitle")}
          hint={
            list.hasActiveFilters ? t("warehouse.common.noResultsHint") : t("warehouse.issues.emptyHint")
          }
        />
      ) : (
        <WarehouseTable
          caption={t("warehouse.issues.title")}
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

export default function WarehouseIssuesPage() {
  return (
    <WarehouseGuard>
      <IssuesContent />
    </WarehouseGuard>
  );
}

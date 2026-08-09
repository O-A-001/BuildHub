"use client";

// Рӯйхати анборҳо + сохтани анбори нав (диалог).

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  WAREHOUSE_STATUSES,
  WAREHOUSE_TYPES,
  type Warehouse,
  type WarehouseCreateBody,
} from "@buildhub/types";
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
import { useWarehousesList } from "../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_ORDERING_OPTIONS,
  WAREHOUSE_PERMISSIONS,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

function WarehousesContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();
  const list = useWarehousesList();

  const canManage = hasPermission(WAREHOUSE_PERMISSIONS.manage);

  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [warehouseType, setWarehouseType] = useState("");
  const [address, setAddress] = useState("");

  const create = useWarehouseMutation(
    (body: WarehouseCreateBody) => client.warehouse.warehouses.create(body),
    {
      onSuccess: () => {
        setCreateOpen(false);
        setCode("");
        setName("");
        setWarehouseType("");
        setAddress("");
        list.reload();
      },
    }
  );
  const fieldErrors = errors.fieldErrors(create.error);

  const columns: ReadonlyArray<WarehouseColumn<Warehouse>> = [
    {
      key: "code",
      header: t("warehouse.stock.warehouse.code"),
      render: (row) => (
        <Link href={warehouseRoutes.warehouse(row.id)} className="bhw-focusable">
          {row.code}
        </Link>
      ),
    },
    { key: "name", header: t("warehouse.stock.warehouse.name"), render: (row) => row.name },
    {
      key: "warehouse_type",
      header: t("warehouse.stock.warehouse.type"),
      render: (row) => t(`${WAREHOUSE_NAMESPACES.warehouseType}.${row.warehouse_type}`),
    },
    {
      key: "status",
      header: t("warehouse.stock.warehouse.status"),
      render: (row) => (
        <WarehouseStatusBadge code={row.status} namespace={WAREHOUSE_NAMESPACES.warehouseStatus} />
      ),
    },
    {
      key: "address",
      header: t("warehouse.stock.warehouse.address"),
      hideOnMobile: true,
      render: (row) => (row.address === "" ? t("warehouse.common.notSet") : row.address),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.stock.warehousesTitle")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.stock.warehousesTitle") },
        ]}
        actions={
          canManage ? (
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

      <WarehouseFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <WarehouseField
            label={t("warehouse.common.search")}
            htmlFor="warehouse-search"
            style={{ flex: "1 1 240px" }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="warehouse-search"
                type="search"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={list.filters.search}
                onChange={(event) => list.setFilters({ search: event.target.value })}
              />
            )}
          </WarehouseField>
        }
      >
        <WarehouseField label={t("warehouse.stock.warehouse.type")} htmlFor="warehouse-type">
          {({ describedBy, invalid }) => (
            <select
              id="warehouse-type"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.warehouse_type}
              onChange={(event) => list.setFilters({ warehouse_type: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {WAREHOUSE_TYPES.map((codeOption) => (
                <option key={codeOption} value={codeOption}>
                  {t(`${WAREHOUSE_NAMESPACES.warehouseType}.${codeOption}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.stock.warehouse.status")} htmlFor="warehouse-status">
          {({ describedBy, invalid }) => (
            <select
              id="warehouse-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {WAREHOUSE_STATUSES.map((codeOption) => (
                <option key={codeOption} value={codeOption}>
                  {t(`${WAREHOUSE_NAMESPACES.warehouseStatus}.${codeOption}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.common.sort")} htmlFor="warehouse-ordering">
          {({ describedBy, invalid }) => (
            <select
              id="warehouse-ordering"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.ordering}
              onChange={(event) => list.setFilters({ ordering: event.target.value })}
            >
              {WAREHOUSE_ORDERING_OPTIONS.map((value) => (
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
            list.hasActiveFilters ? t("warehouse.common.noResults") : t("warehouse.stock.warehousesEmpty")
          }
        />
      ) : (
        <WarehouseTable
          caption={t("warehouse.stock.warehousesTitle")}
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
            ? (fieldErrors[NON_FIELD_KEY] ?? errors.message(create.error))
            : null
        }
        confirmDisabled={code.trim() === "" || name.trim() === ""}
        onConfirm={() => {
          const body: WarehouseCreateBody = { code: code.trim(), name: name.trim() };
          if (warehouseType !== "") body.warehouse_type = warehouseType as WarehouseCreateBody["warehouse_type"];
          if (address.trim() !== "") body.address = address.trim();
          void create.mutate(body);
        }}
        onCancel={() => {
          if (create.loading) return;
          setCreateOpen(false);
        }}
      >
        <WarehouseField
          label={t("warehouse.stock.warehouse.code")}
          htmlFor="warehouse-new-code"
          required
          error={fieldErrors.code}
        >
          {({ describedBy, invalid }) => (
            <input
              id="warehouse-new-code"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          )}
        </WarehouseField>
        <WarehouseField
          label={t("warehouse.stock.warehouse.name")}
          htmlFor="warehouse-new-name"
          required
          error={fieldErrors.name}
        >
          {({ describedBy, invalid }) => (
            <input
              id="warehouse-new-name"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </WarehouseField>
        <WarehouseField
          label={t("warehouse.stock.warehouse.type")}
          htmlFor="warehouse-new-type"
          error={fieldErrors.warehouse_type}
        >
          {({ describedBy, invalid }) => (
            <select
              id="warehouse-new-type"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={warehouseType}
              onChange={(event) => setWarehouseType(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {WAREHOUSE_TYPES.map((codeOption) => (
                <option key={codeOption} value={codeOption}>
                  {t(`${WAREHOUSE_NAMESPACES.warehouseType}.${codeOption}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>
        <WarehouseField
          label={t("warehouse.stock.warehouse.address")}
          htmlFor="warehouse-new-address"
          error={fieldErrors.address}
        >
          {({ describedBy, invalid }) => (
            <input
              id="warehouse-new-address"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
            />
          )}
        </WarehouseField>
      </WarehouseDialog>
    </div>
  );
}

export default function WarehouseWarehousesPage() {
  return (
    <WarehouseGuard>
      <WarehousesContent />
    </WarehouseGuard>
  );
}

"use client";

// Феҳристи мавод: ҷустуҷӯ + филтр аз рӯи навъ/ҳолат/категория.

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { MATERIAL_STATUSES, MATERIAL_TYPES, type Material } from "@buildhub/types";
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
import { useMaterialCategories, useMaterialList } from "../../../features/warehouse/hooks";
import {
  MATERIAL_ORDERING_OPTIONS,
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

function MaterialsContent() {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useWarehouseError();
  const list = useMaterialList();
  const categories = useMaterialCategories();

  const canManage = hasPermission(WAREHOUSE_PERMISSIONS.manage);

  const columns: ReadonlyArray<WarehouseColumn<Material>> = [
    {
      key: "sku",
      header: t("warehouse.catalog.field.sku"),
      render: (row) => (
        <Link href={warehouseRoutes.material(row.id)} className="bhw-focusable">
          {row.sku}
        </Link>
      ),
    },
    { key: "name", header: t("warehouse.catalog.field.name"), render: (row) => row.name },
    {
      key: "material_type",
      header: t("warehouse.catalog.field.materialType"),
      hideOnMobile: true,
      render: (row) => t(`${WAREHOUSE_NAMESPACES.materialType}.${row.material_type}`),
    },
    {
      key: "status",
      header: t("warehouse.catalog.field.status"),
      render: (row) => (
        <WarehouseStatusBadge code={row.status} namespace={WAREHOUSE_NAMESPACES.materialStatus} />
      ),
    },
    {
      key: "tracking",
      header: t("warehouse.catalog.field.batchTracked"),
      hideOnMobile: true,
      render: (row) =>
        [
          row.batch_tracked ? t("warehouse.catalog.field.batchTracked") : null,
          row.serial_tracked ? t("warehouse.catalog.field.serialTracked") : null,
          row.expiry_tracked ? t("warehouse.catalog.field.expiryTracked") : null,
        ]
          .filter(Boolean)
          .join(", ") || t("warehouse.common.no"),
    },
    {
      key: "brand",
      header: t("warehouse.catalog.field.brand"),
      hideOnMobile: true,
      render: (row) => (row.brand === "" ? t("warehouse.common.notSet") : row.brand),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.catalog.materialsTitle")}
        subtitle={t("warehouse.catalog.subtitle")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.catalog.materialsTitle") },
        ]}
        actions={
          canManage ? (
            <Link
              href={warehouseRoutes.materialNew}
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
              {t("warehouse.catalog.createMaterial")}
            </Link>
          ) : null
        }
      />

      <WarehouseFilters
        activeCount={list.activeFilterCount}
        onClear={list.clearFilters}
        toolbar={
          <WarehouseField
            label={t("warehouse.common.search")}
            htmlFor="material-search"
            style={{ flex: "1 1 240px" }}
          >
            {({ describedBy, invalid }) => (
              <input
                id="material-search"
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
        <WarehouseField label={t("warehouse.catalog.field.materialType")} htmlFor="material-type">
          {({ describedBy, invalid }) => (
            <select
              id="material-type"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.material_type}
              onChange={(event) => list.setFilters({ material_type: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {MATERIAL_TYPES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.materialType}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.catalog.field.status")} htmlFor="material-status">
          {({ describedBy, invalid }) => (
            <select
              id="material-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {MATERIAL_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.materialStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.catalog.field.category")} htmlFor="material-category">
          {({ describedBy, invalid }) => (
            <select
              id="material-category"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.category}
              onChange={(event) => list.setFilters({ category: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {(categories.data?.results ?? []).map((category) => (
                <option key={category.id} value={category.id}>
                  {`${"— ".repeat(category.depth)}${category.name}`}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField label={t("warehouse.common.sort")} htmlFor="material-ordering">
          {({ describedBy, invalid }) => (
            <select
              id="material-ordering"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.ordering}
              onChange={(event) => list.setFilters({ ordering: event.target.value })}
            >
              {MATERIAL_ORDERING_OPTIONS.map((value) => (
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
            list.hasActiveFilters ? t("warehouse.common.noResults") : t("warehouse.catalog.materialsEmpty")
          }
          hint={
            list.hasActiveFilters
              ? t("warehouse.common.noResultsHint")
              : t("warehouse.catalog.materialsEmptyHint")
          }
        />
      ) : (
        <WarehouseTable
          caption={t("warehouse.catalog.materialsTitle")}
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

export default function WarehouseMaterialsPage() {
  return (
    <WarehouseGuard>
      <MaterialsContent />
    </WarehouseGuard>
  );
}

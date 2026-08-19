"use client";

// Партови мавод: рӯйхат + сохтан (диалог) + амалҳои approve/post.
//
// ТАМОМИ флоуи партов ислоҳи ledger аст — backend (`MaterialWasteViewSet`)
// барои create, approve ва post_waste ЯК иҷозат мехоҳад: `warehouse.adjust`
// (ниг. `warehouse.wastes.adjustHint`). `warehouse.issue` ин ҷо кофӣ НЕСТ.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import { MATERIAL_WASTE_STATUSES, type MaterialWaste, type MaterialWasteCreateBody } from "@buildhub/types";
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
  WarehouseVersionConflictDialog,
  controlStyle,
  useWarehouseError,
  useWarehouseMutation,
  warehouseColors,
  type WarehouseColumn,
} from "../../../features/warehouse/shared";
import { NON_FIELD_KEY } from "../../../features/warehouse/shared/errors";
import {
  useMaterialOptions,
  useWarehouseOptions,
  useWasteList,
} from "../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  formatQuantity,
  materialLabel,
  nameResolver,
  warehouseLabel,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

function WasteContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();
  const list = useWasteList();
  const warehouses = useWarehouseOptions();
  const materials = useMaterialOptions();

  const materialName = nameResolver(materials.data?.results ?? [], materialLabel);
  const warehouseName = nameResolver(warehouses.data?.results ?? [], warehouseLabel);

  const canAdjust = hasPermission(WAREHOUSE_PERMISSIONS.adjust);
  const [conflict, setConflict] = useState<unknown>(null);

  // --- сохтан ---
  const [createOpen, setCreateOpen] = useState(false);
  const [warehouse, setWarehouse] = useState("");
  const [material, setMaterial] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");

  const create = useWarehouseMutation(
    (body: MaterialWasteCreateBody) => client.warehouse.materialWastes.create(body),
    {
      onSuccess: () => {
        setCreateOpen(false);
        setWarehouse("");
        setMaterial("");
        setQuantity("");
        setReason("");
        list.reload();
      },
    }
  );
  const createFieldErrors = errors.fieldErrors(create.error);

  const approve = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.materialWastes.approve(id, version),
    { onSuccess: () => list.reload(), onStale: (raised) => setConflict(raised) }
  );
  const post = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.materialWastes.post(id, version),
    { onSuccess: () => list.reload(), onStale: (raised) => setConflict(raised) }
  );

  const actionError = approve.error ?? post.error;

  const columns: ReadonlyArray<WarehouseColumn<MaterialWaste>> = [
    {
      key: "material",
      header: t("warehouse.wastes.field.material"),
      render: (row) => materialName(row.material),
    },
    {
      key: "warehouse",
      header: t("warehouse.wastes.field.warehouse"),
      hideOnMobile: true,
      render: (row) => warehouseName(row.warehouse),
    },
    {
      key: "quantity",
      header: t("warehouse.common.quantity"),
      numeric: true,
      render: (row) => formatQuantity(row.quantity),
    },
    {
      key: "status",
      header: t("warehouse.common.status"),
      render: (row) => (
        <WarehouseStatusBadge code={row.status} namespace={WAREHOUSE_NAMESPACES.wasteStatus} />
      ),
    },
    {
      key: "reason",
      header: t("warehouse.wastes.field.reason"),
      hideOnMobile: true,
      render: (row) => (row.reason === "" ? t("warehouse.common.notSet") : row.reason),
    },
    {
      key: "actions",
      header: t("warehouse.common.actions"),
      render: (row) => (
        <span className="row" style={{ gap: 6 }}>
          {canAdjust && row.status === "draft" ? (
            <button
              type="button"
              className="bhw-focusable"
              disabled={approve.loading}
              onClick={() => void approve.mutate(row.id, row.row_version)}
            >
              {t("warehouse.wastes.action.approve")}
            </button>
          ) : null}
          {canAdjust && row.status === "approved" ? (
            <button
              type="button"
              className="bhw-focusable"
              disabled={post.loading}
              onClick={() => void post.mutate(row.id, row.row_version)}
            >
              {t("warehouse.wastes.action.post")}
            </button>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.wastes.title")}
        subtitle={t("warehouse.wastes.adjustHint")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.wastes.title") },
        ]}
        actions={
          canAdjust ? (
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
              {t("warehouse.wastes.createTitle")}
            </button>
          ) : null
        }
      />

      <WarehouseFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <WarehouseField label={t("warehouse.wastes.field.warehouse")} htmlFor="waste-warehouse">
          {({ describedBy, invalid }) => (
            <select
              id="waste-warehouse"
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

        <WarehouseField label={t("warehouse.common.status")} htmlFor="waste-status">
          {({ describedBy, invalid }) => (
            <select
              id="waste-status"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={list.filters.status}
              onChange={(event) => list.setFilters({ status: event.target.value })}
            >
              <option value="">{t("warehouse.common.all")}</option>
              {MATERIAL_WASTE_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.wasteStatus}.${code}`)}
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
          title={list.hasActiveFilters ? t("warehouse.common.noResults") : t("warehouse.wastes.emptyTitle")}
          hint={
            list.hasActiveFilters ? t("warehouse.common.noResultsHint") : t("warehouse.wastes.emptyHint")
          }
        />
      ) : (
        <WarehouseTable
          caption={t("warehouse.wastes.title")}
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
        title={t("warehouse.wastes.createTitle")}
        pending={create.loading}
        error={
          create.error !== null && create.error !== undefined
            ? (createFieldErrors[NON_FIELD_KEY] ?? errors.message(create.error))
            : null
        }
        confirmDisabled={
          warehouse === "" || material === "" || reason.trim() === "" || !/^\d+(\.\d+)?$/.test(quantity.trim())
        }
        onConfirm={() =>
          void create.mutate({
            warehouse,
            material,
            quantity: quantity.trim(),
            reason: reason.trim(),
          })
        }
        onCancel={() => {
          if (create.loading) return;
          setCreateOpen(false);
        }}
      >
        <WarehouseField
          label={t("warehouse.wastes.field.warehouse")}
          htmlFor="waste-new-warehouse"
          required
          error={createFieldErrors.warehouse}
        >
          {({ describedBy, invalid }) => (
            <select
              id="waste-new-warehouse"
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

        <WarehouseField
          label={t("warehouse.wastes.field.material")}
          htmlFor="waste-new-material"
          required
          error={createFieldErrors.material}
        >
          {({ describedBy, invalid }) => (
            <select
              id="waste-new-material"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={material}
              onChange={(event) => setMaterial(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {(materials.data?.results ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {`${item.sku} — ${item.name}`}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField
          label={t("warehouse.common.quantity")}
          htmlFor="waste-new-quantity"
          required
          error={createFieldErrors.quantity}
        >
          {({ describedBy, invalid }) => (
            <input
              id="waste-new-quantity"
              type="text"
              inputMode="decimal"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          )}
        </WarehouseField>

        <WarehouseField
          label={t("warehouse.wastes.field.reason")}
          htmlFor="waste-new-reason"
          required
          error={createFieldErrors.reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="waste-new-reason"
              rows={3}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </WarehouseField>
      </WarehouseDialog>

      <WarehouseVersionConflictDialog
        error={conflict}
        onReload={() => {
          setConflict(null);
          approve.reset();
          post.reset();
          list.reload();
        }}
        onDismiss={() => {
          setConflict(null);
          approve.reset();
          post.reset();
        }}
      />
    </div>
  );
}

export default function WarehouseWastePage() {
  return (
    <WarehouseGuard>
      <WasteContent />
    </WarehouseGuard>
  );
}

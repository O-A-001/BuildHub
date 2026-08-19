"use client";

// Тафсилоти мавод: хусусиятҳо, штрих-кодҳо, флагҳои пайгирӣ, бойгонӣ.
//
// Бойгонӣ амали ҷудогонаи `archive` бо `expected_version` аст (PATCH-и
// `status: "archived"` дар backend РАД мешавад) — 409-и он диалоги ихтилофи
// версияро мекушояд.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { MaterialBarcode } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  WarehouseDialog,
  WarehouseEmptyState,
  WarehouseErrorState,
  WarehouseGuard,
  WarehouseLoadingState,
  WarehousePageHeader,
  WarehouseStatusBadge,
  WarehouseTable,
  WarehouseVersionConflictDialog,
  useWarehouseError,
  useWarehouseMutation,
  warehouseColors,
  type WarehouseColumn,
} from "../../../../features/warehouse/shared";
import {
  useMaterial,
  useMaterialBarcodes,
  useUnits,
} from "../../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  formatQuantity,
  nameResolver,
  unitLabel,
  warehouseRoutes,
} from "../../../../features/warehouse/constants";

/** Ҷуфти «нишона: қимат» дар рӯйхати хусусиятҳо. */
function Property({ label, value }: { label: string; value: string }) {
  return (
    <div className="stack" style={{ gap: 2 }}>
      <dt style={{ fontSize: 12, color: warehouseColors.textMuted, fontWeight: 600 }}>{label}</dt>
      <dd style={{ margin: 0, fontSize: 14 }}>{value}</dd>
    </div>
  );
}

function MaterialDetailContent({ materialId }: { materialId: string }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();

  const query = useMaterial(materialId);

  // Воҳиди асосӣ бо КОД нишон дода мешавад, на бо порчаи UUID.
  const units = useUnits();
  const unitName = nameResolver(units.data?.results ?? [], unitLabel);
  const barcodes = useMaterialBarcodes(materialId);

  const [archiveOpen, setArchiveOpen] = useState(false);
  const [conflict, setConflict] = useState<unknown>(null);

  const canManage = hasPermission(WAREHOUSE_PERMISSIONS.manage);

  const archive = useWarehouseMutation(
    (id: string, version: number) => client.warehouse.materials.archive(id, version),
    {
      onSuccess: (updated) => {
        setArchiveOpen(false);
        query.setData(updated);
      },
      onStale: (raised) => setConflict(raised),
    }
  );

  if (query.loading) return <WarehouseLoadingState rows={6} panel />;

  if (query.error !== null && query.error !== undefined) {
    const variant = errors.isForbidden(query.error)
      ? ("forbidden" as const)
      : errors.isNotFound(query.error)
        ? ("notFound" as const)
        : ("error" as const);
    return (
      <WarehouseErrorState
        variant={variant}
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        onRetry={variant === "error" ? query.reload : undefined}
      />
    );
  }

  const material = query.data;
  if (material === null) return <WarehouseEmptyState variant="empty" />;

  const flag = (value: boolean): string => (value ? t("warehouse.common.yes") : t("warehouse.common.no"));
  const notSet = t("warehouse.common.notSet");

  const barcodeColumns: ReadonlyArray<WarehouseColumn<MaterialBarcode>> = [
    { key: "value", header: t("warehouse.catalog.barcode.value"), render: (row) => <code>{row.value}</code> },
    {
      key: "barcode_type",
      header: t("warehouse.catalog.barcode.type"),
      render: (row) => t(`${WAREHOUSE_NAMESPACES.barcodeType}.${row.barcode_type}`),
    },
    {
      key: "is_generated",
      header: t("warehouse.catalog.barcode.isGenerated"),
      render: (row) => flag(row.is_generated),
    },
  ];

  const specificationEntries = Object.entries(material.specifications);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={`${material.sku} — ${material.name}`}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.catalog.materialsTitle"), href: warehouseRoutes.materials },
          { label: material.sku },
        ]}
        backHref={warehouseRoutes.materials}
        badges={
          <WarehouseStatusBadge code={material.status} namespace={WAREHOUSE_NAMESPACES.materialStatus} />
        }
        actions={
          canManage && material.status !== "archived" ? (
            <button
              type="button"
              className="bhw-focusable"
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                border: `1px solid ${warehouseColors.danger}`,
                background: warehouseColors.surface,
                color: warehouseColors.danger,
                fontWeight: 600,
                cursor: "pointer",
              }}
              onClick={() => {
                archive.reset();
                setArchiveOpen(true);
              }}
            >
              {t("warehouse.catalog.action.archive")}
            </button>
          ) : null
        }
      />

      {archive.error !== null &&
      archive.error !== undefined &&
      !errors.isStale(archive.error) &&
      !archiveOpen ? (
        <WarehouseErrorState
          variant={errors.isBusinessRule(archive.error) ? "businessRule" : "error"}
          message={errors.message(archive.error)}
          requestId={errors.requestId(archive.error)}
          compact
        />
      ) : null}

      <dl
        style={{
          display: "grid",
          gap: 14,
          gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
          margin: 0,
          border: `1px solid ${warehouseColors.border}`,
          borderRadius: 12,
          padding: 20,
        }}
      >
        <Property
          label={t("warehouse.catalog.field.materialType")}
          value={t(`${WAREHOUSE_NAMESPACES.materialType}.${material.material_type}`)}
        />
        <Property
          label={t("warehouse.catalog.field.baseUnit")}
          value={unitName(material.base_unit)}
        />
        <Property
          label={t("warehouse.catalog.field.brand")}
          value={material.brand === "" ? notSet : material.brand}
        />
        <Property
          label={t("warehouse.catalog.field.manufacturer")}
          value={material.manufacturer === "" ? notSet : material.manufacturer}
        />
        <Property
          label={t("warehouse.catalog.field.dimensions")}
          value={material.dimensions === "" ? notSet : material.dimensions}
        />
        <Property
          label={t("warehouse.catalog.field.weightKg")}
          value={formatQuantity(material.weight_kg)}
        />
        <Property
          label={t("warehouse.catalog.field.reorderLevel")}
          value={formatQuantity(material.reorder_level)}
        />
        <Property
          label={t("warehouse.catalog.field.safetyStock")}
          value={formatQuantity(material.safety_stock)}
        />
        <Property
          label={t("warehouse.catalog.field.leadTimeDays")}
          value={material.lead_time_days === null ? notSet : String(material.lead_time_days)}
        />
        <Property
          label={t("warehouse.catalog.field.shelfLifeDays")}
          value={material.shelf_life_days === null ? notSet : String(material.shelf_life_days)}
        />
        <Property label={t("warehouse.catalog.field.batchTracked")} value={flag(material.batch_tracked)} />
        <Property label={t("warehouse.catalog.field.serialTracked")} value={flag(material.serial_tracked)} />
        <Property label={t("warehouse.catalog.field.expiryTracked")} value={flag(material.expiry_tracked)} />
      </dl>

      {material.description !== "" ? (
        <p className="muted" style={{ margin: 0 }}>
          {material.description}
        </p>
      ) : null}

      <section aria-label={t("warehouse.catalog.field.specifications")}>
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>
          {t("warehouse.catalog.field.specifications")}
        </h2>
        {specificationEntries.length === 0 ? (
          <WarehouseEmptyState compact />
        ) : (
          <dl
            style={{
              display: "grid",
              gap: 10,
              gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
              margin: 0,
            }}
          >
            {specificationEntries.map(([key, value]) => (
              <Property
                key={key}
                label={key}
                value={Array.isArray(value) ? value.map(String).join(", ") : String(value)}
              />
            ))}
          </dl>
        )}
      </section>

      <section aria-label={t("warehouse.catalog.barcodesTitle")}>
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>{t("warehouse.catalog.barcodesTitle")}</h2>
        {barcodes.error !== null && barcodes.error !== undefined ? (
          <WarehouseErrorState
            message={errors.message(barcodes.error)}
            requestId={errors.requestId(barcodes.error)}
            onRetry={barcodes.reload}
            compact
          />
        ) : barcodes.loading ? (
          <WarehouseLoadingState rows={2} />
        ) : (barcodes.data?.results.length ?? 0) === 0 ? (
          <WarehouseEmptyState compact title={t("warehouse.catalog.barcodesEmpty")} />
        ) : (
          <WarehouseTable
            caption={t("warehouse.catalog.barcodesTitle")}
            columns={barcodeColumns}
            rows={barcodes.data?.results ?? []}
            rowKey={(row) => row.id}
          />
        )}
      </section>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        <Link href={warehouseRoutes.stock} className="bhw-focusable">
          {t("warehouse.stock.itemsTitle")}
        </Link>
      </p>

      <WarehouseDialog
        open={archiveOpen}
        title={t("warehouse.catalog.action.archive")}
        message={t("warehouse.catalog.archiveHint")}
        danger
        pending={archive.loading}
        error={
          archive.error !== null && archive.error !== undefined && !errors.isStale(archive.error)
            ? errors.message(archive.error)
            : null
        }
        onConfirm={() => void archive.mutate(material.id, material.row_version)}
        onCancel={() => {
          if (archive.loading) return;
          setArchiveOpen(false);
        }}
      />

      <WarehouseVersionConflictDialog
        error={conflict}
        onReload={() => {
          setConflict(null);
          archive.reset();
          setArchiveOpen(false);
          query.reload();
        }}
        onDismiss={() => {
          setConflict(null);
          archive.reset();
        }}
      />
    </div>
  );
}

export default function WarehouseMaterialDetailPage() {
  const params = useParams();
  const raw = params.materialId;
  const materialId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <WarehouseGuard>
      <MaterialDetailContent materialId={materialId} />
    </WarehouseGuard>
  );
}

"use client";

// Сохтани мавод — майдонҳои ҳатмии `MaterialCreateSerializer`: sku, name,
// base_unit. Хатоҳои майдонҳо аз `details`-и сервер дар назди худи майдон.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import { MATERIAL_TYPES, type MaterialCreateBody } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  WarehouseErrorState,
  WarehouseField,
  WarehouseGuard,
  WarehousePageHeader,
  checkboxStyle,
  controlStyle,
  useWarehouseError,
  useWarehouseMutation,
  warehouseColors,
} from "../../../../features/warehouse/shared";
import { NON_FIELD_KEY } from "../../../../features/warehouse/shared/errors";
import { useMaterialCategories, useUnits } from "../../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  warehouseRoutes,
} from "../../../../features/warehouse/constants";

function MaterialNewContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const errors = useWarehouseError();

  const units = useUnits();
  const categories = useMaterialCategories();

  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [baseUnit, setBaseUnit] = useState("");
  const [materialType, setMaterialType] = useState("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [batchTracked, setBatchTracked] = useState(false);
  const [serialTracked, setSerialTracked] = useState(false);
  const [expiryTracked, setExpiryTracked] = useState(false);

  const create = useWarehouseMutation(
    (body: MaterialCreateBody) => client.warehouse.materials.create(body),
    { onSuccess: (material) => router.push(warehouseRoutes.material(material.id)) }
  );

  const fieldErrors = errors.fieldErrors(create.error);
  const canSubmit = sku.trim() !== "" && name.trim() !== "" && baseUnit !== "";

  const submit = () => {
    const body: MaterialCreateBody = {
      sku: sku.trim(),
      name: name.trim(),
      base_unit: baseUnit,
      batch_tracked: batchTracked,
      serial_tracked: serialTracked,
      expiry_tracked: expiryTracked,
    };
    if (materialType !== "") body.material_type = materialType as MaterialCreateBody["material_type"];
    if (category !== "") body.category = category;
    if (brand.trim() !== "") body.brand = brand.trim();
    void create.mutate(body);
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.catalog.createMaterial")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.catalog.materialsTitle"), href: warehouseRoutes.materials },
          { label: t("warehouse.catalog.createMaterial") },
        ]}
        backHref={warehouseRoutes.materials}
      />

      <form
        className="stack"
        style={{ gap: 14, maxWidth: 640 }}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <WarehouseField
          label={t("warehouse.catalog.field.sku")}
          htmlFor="material-sku"
          required
          error={fieldErrors.sku}
        >
          {({ describedBy, invalid }) => (
            <input
              id="material-sku"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={sku}
              onChange={(event) => setSku(event.target.value)}
            />
          )}
        </WarehouseField>

        <WarehouseField
          label={t("warehouse.catalog.field.name")}
          htmlFor="material-name"
          required
          error={fieldErrors.name}
        >
          {({ describedBy, invalid }) => (
            <input
              id="material-name"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </WarehouseField>

        <WarehouseField
          label={t("warehouse.catalog.field.baseUnit")}
          htmlFor="material-base-unit"
          required
          error={fieldErrors.base_unit}
        >
          {({ describedBy, invalid }) => (
            <select
              id="material-base-unit"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={baseUnit}
              onChange={(event) => setBaseUnit(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {(units.data?.results ?? []).map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {`${unit.code} — ${unit.name}`}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField
          label={t("warehouse.catalog.field.materialType")}
          htmlFor="material-type"
          error={fieldErrors.material_type}
        >
          {({ describedBy, invalid }) => (
            <select
              id="material-type"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={materialType}
              onChange={(event) => setMaterialType(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {MATERIAL_TYPES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.materialType}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField
          label={t("warehouse.catalog.field.category")}
          htmlFor="material-category"
          error={fieldErrors.category}
        >
          {({ describedBy, invalid }) => (
            <select
              id="material-category"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {(categories.data?.results ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {`${"— ".repeat(item.depth)}${item.name}`}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField
          label={t("warehouse.catalog.field.brand")}
          htmlFor="material-brand"
          error={fieldErrors.brand}
        >
          {({ describedBy, invalid }) => (
            <input
              id="material-brand"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={brand}
              onChange={(event) => setBrand(event.target.value)}
            />
          )}
        </WarehouseField>

        {/* Флагҳои пайгирӣ: батч / серия / мӯҳлат. */}
        <div className="row" style={{ gap: 16, flexWrap: "wrap" }}>
          <label className="row" style={{ gap: 6 }}>
            <input
              type="checkbox"
              style={checkboxStyle}
              checked={batchTracked}
              onChange={(event) => setBatchTracked(event.target.checked)}
            />
            {t("warehouse.catalog.field.batchTracked")}
          </label>
          <label className="row" style={{ gap: 6 }}>
            <input
              type="checkbox"
              style={checkboxStyle}
              checked={serialTracked}
              onChange={(event) => setSerialTracked(event.target.checked)}
            />
            {t("warehouse.catalog.field.serialTracked")}
          </label>
          <label className="row" style={{ gap: 6 }}>
            <input
              type="checkbox"
              style={checkboxStyle}
              checked={expiryTracked}
              onChange={(event) => setExpiryTracked(event.target.checked)}
            />
            {t("warehouse.catalog.field.expiryTracked")}
          </label>
        </div>

        {create.error !== null && create.error !== undefined ? (
          <WarehouseErrorState
            variant={errors.isBusinessRule(create.error) ? "businessRule" : "error"}
            message={fieldErrors[NON_FIELD_KEY] ?? errors.message(create.error)}
            requestId={errors.requestId(create.error)}
            requiredPermission={errors.requiredPermission(create.error)}
            compact
          />
        ) : null}

        <div className="row" style={{ gap: 8 }}>
          <button
            type="submit"
            className="bhw-focusable"
            disabled={create.loading || !canSubmit}
            style={{
              padding: "8px 16px",
              borderRadius: 8,
              background: warehouseColors.accent,
              color: "#fff",
              fontWeight: 600,
              border: `1px solid ${warehouseColors.accent}`,
              cursor: "pointer",
            }}
          >
            {create.loading ? t("warehouse.common.saving") : t("warehouse.common.create")}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function WarehouseMaterialNewPage() {
  return (
    <WarehouseGuard code={WAREHOUSE_PERMISSIONS.manage}>
      <MaterialNewContent />
    </WarehouseGuard>
  );
}

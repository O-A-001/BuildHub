"use client";

// Воҳидҳои ченак ва табдилҳои байни онҳо (Phase 6.3).
//
// Ду ҷадвал дар як саҳифа: воҳидҳо ва conversion-ҳо. Ҳарду рӯйхати кӯтоҳанд
// ва бо як дархост меоянд; сохтан барои дорандагони `warehouse.manage`.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  UNIT_OF_MEASURE_CATEGORIES,
  type UnitConversion,
  type UnitConversionCreateBody,
  type UnitOfMeasure,
  type UnitOfMeasureCreateBody,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WarehouseDialog,
  WarehouseEmptyState,
  WarehouseErrorState,
  WarehouseField,
  WarehouseGuard,
  WarehouseLoadingState,
  WarehousePageHeader,
  WarehouseTable,
  controlStyle,
  useWarehouseError,
  useWarehouseMutation,
  warehouseColors,
  type WarehouseColumn,
} from "../../../features/warehouse/shared";
import { NON_FIELD_KEY } from "../../../features/warehouse/shared/errors";
import { useUnitConversions, useUnits } from "../../../features/warehouse/hooks";
import {
  WAREHOUSE_NAMESPACES,
  WAREHOUSE_PERMISSIONS,
  formatQuantity,
  shortId,
  warehouseRoutes,
} from "../../../features/warehouse/constants";

const primaryButton = {
  padding: "8px 16px",
  borderRadius: 8,
  background: warehouseColors.accent,
  color: "#fff",
  fontWeight: 600,
  border: `1px solid ${warehouseColors.accent}`,
  cursor: "pointer",
} as const;

function UnitsContent() {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useWarehouseError();

  const units = useUnits();
  const conversions = useUnitConversions();
  const canManage = hasPermission(WAREHOUSE_PERMISSIONS.manage);

  // --- сохтани воҳид ---
  const [unitOpen, setUnitOpen] = useState(false);
  const [unitCode, setUnitCode] = useState("");
  const [unitName, setUnitName] = useState("");
  const [unitCategory, setUnitCategory] = useState("");

  const createUnit = useWarehouseMutation(
    (body: UnitOfMeasureCreateBody) => client.warehouse.units.create(body),
    {
      onSuccess: () => {
        setUnitOpen(false);
        setUnitCode("");
        setUnitName("");
        setUnitCategory("");
        units.reload();
      },
    }
  );
  const unitFieldErrors = errors.fieldErrors(createUnit.error);

  // --- сохтани табдил ---
  const [conversionOpen, setConversionOpen] = useState(false);
  const [fromUnit, setFromUnit] = useState("");
  const [toUnit, setToUnit] = useState("");
  const [factor, setFactor] = useState("");

  const createConversion = useWarehouseMutation(
    (body: UnitConversionCreateBody) => client.warehouse.unitConversions.create(body),
    {
      onSuccess: () => {
        setConversionOpen(false);
        setFromUnit("");
        setToUnit("");
        setFactor("");
        conversions.reload();
      },
    }
  );
  const conversionFieldErrors = errors.fieldErrors(createConversion.error);

  const unitRows = units.data?.results ?? [];
  const unitName2 = (id: string): string => {
    const unit = unitRows.find((item) => item.id === id);
    return unit === undefined ? shortId(id) : unit.code;
  };

  const unitColumns: ReadonlyArray<WarehouseColumn<UnitOfMeasure>> = [
    { key: "code", header: t("warehouse.catalog.unit.code"), render: (row) => <code>{row.code}</code> },
    { key: "name", header: t("warehouse.catalog.unit.name"), render: (row) => row.name },
    {
      key: "category",
      header: t("warehouse.catalog.unit.category"),
      render: (row) => t(`${WAREHOUSE_NAMESPACES.unitCategory}.${row.category}`),
    },
    {
      key: "is_active",
      header: t("warehouse.catalog.unit.isActive"),
      render: (row) => (row.is_active ? t("warehouse.common.yes") : t("warehouse.common.no")),
    },
  ];

  const conversionColumns: ReadonlyArray<WarehouseColumn<UnitConversion>> = [
    {
      key: "from_unit",
      header: t("warehouse.catalog.conversion.fromUnit"),
      render: (row) => <code>{unitName2(row.from_unit)}</code>,
    },
    {
      key: "to_unit",
      header: t("warehouse.catalog.conversion.toUnit"),
      render: (row) => <code>{unitName2(row.to_unit)}</code>,
    },
    {
      key: "factor",
      header: t("warehouse.catalog.conversion.factor"),
      numeric: true,
      render: (row) => formatQuantity(row.factor),
    },
  ];

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.catalog.unitsTitle")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.catalog.unitsTitle") },
        ]}
        actions={
          canManage ? (
            <button
              type="button"
              className="bhw-focusable"
              style={primaryButton}
              onClick={() => {
                createUnit.reset();
                setUnitOpen(true);
              }}
            >
              {t("warehouse.common.create")}
            </button>
          ) : null
        }
      />

      {units.error !== null && units.error !== undefined ? (
        <WarehouseErrorState
          variant={errors.isForbidden(units.error) ? "forbidden" : "error"}
          message={errors.message(units.error)}
          requestId={errors.requestId(units.error)}
          requiredPermission={errors.requiredPermission(units.error)}
          onRetry={units.reload}
        />
      ) : units.loading ? (
        <WarehouseLoadingState rows={4} panel />
      ) : unitRows.length === 0 ? (
        <WarehouseEmptyState title={t("warehouse.catalog.unitsEmpty")} />
      ) : (
        <WarehouseTable
          caption={t("warehouse.catalog.unitsTitle")}
          columns={unitColumns}
          rows={unitRows}
          rowKey={(row) => row.id}
        />
      )}

      <section aria-label={t("warehouse.catalog.conversionsTitle")} className="stack" style={{ gap: 8 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{t("warehouse.catalog.conversionsTitle")}</h2>
          {canManage ? (
            <button
              type="button"
              className="bhw-focusable"
              onClick={() => {
                createConversion.reset();
                setConversionOpen(true);
              }}
            >
              {t("warehouse.common.create")}
            </button>
          ) : null}
        </div>

        {conversions.error !== null && conversions.error !== undefined ? (
          <WarehouseErrorState
            message={errors.message(conversions.error)}
            requestId={errors.requestId(conversions.error)}
            onRetry={conversions.reload}
            compact
          />
        ) : conversions.loading ? (
          <WarehouseLoadingState rows={2} />
        ) : (conversions.data?.results.length ?? 0) === 0 ? (
          <WarehouseEmptyState compact title={t("warehouse.catalog.conversionsEmpty")} />
        ) : (
          <WarehouseTable
            caption={t("warehouse.catalog.conversionsTitle")}
            columns={conversionColumns}
            rows={conversions.data?.results ?? []}
            rowKey={(row) => row.id}
          />
        )}
      </section>

      {/* --- диалоги воҳид --- */}
      <WarehouseDialog
        open={unitOpen}
        title={t("warehouse.common.create")}
        pending={createUnit.loading}
        error={
          createUnit.error !== null && createUnit.error !== undefined
            ? (unitFieldErrors[NON_FIELD_KEY] ?? errors.message(createUnit.error))
            : null
        }
        confirmDisabled={unitCode.trim() === "" || unitName.trim() === ""}
        onConfirm={() => {
          const body: UnitOfMeasureCreateBody = { code: unitCode.trim(), name: unitName.trim() };
          if (unitCategory !== "") body.category = unitCategory as UnitOfMeasureCreateBody["category"];
          void createUnit.mutate(body);
        }}
        onCancel={() => {
          if (createUnit.loading) return;
          setUnitOpen(false);
        }}
      >
        <WarehouseField
          label={t("warehouse.catalog.unit.code")}
          htmlFor="unit-code"
          required
          error={unitFieldErrors.code}
        >
          {({ describedBy, invalid }) => (
            <input
              id="unit-code"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={unitCode}
              onChange={(event) => setUnitCode(event.target.value)}
            />
          )}
        </WarehouseField>
        <WarehouseField
          label={t("warehouse.catalog.unit.name")}
          htmlFor="unit-name"
          required
          error={unitFieldErrors.name}
        >
          {({ describedBy, invalid }) => (
            <input
              id="unit-name"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={unitName}
              onChange={(event) => setUnitName(event.target.value)}
            />
          )}
        </WarehouseField>
        <WarehouseField
          label={t("warehouse.catalog.unit.category")}
          htmlFor="unit-category"
          error={unitFieldErrors.category}
        >
          {({ describedBy, invalid }) => (
            <select
              id="unit-category"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={unitCategory}
              onChange={(event) => setUnitCategory(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {UNIT_OF_MEASURE_CATEGORIES.map((code) => (
                <option key={code} value={code}>
                  {t(`${WAREHOUSE_NAMESPACES.unitCategory}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>
      </WarehouseDialog>

      {/* --- диалоги табдил --- */}
      <WarehouseDialog
        open={conversionOpen}
        title={t("warehouse.catalog.conversionsTitle")}
        pending={createConversion.loading}
        error={
          createConversion.error !== null && createConversion.error !== undefined
            ? (conversionFieldErrors[NON_FIELD_KEY] ?? errors.message(createConversion.error))
            : null
        }
        confirmDisabled={fromUnit === "" || toUnit === "" || !/^\d+(\.\d+)?$/.test(factor.trim())}
        onConfirm={() =>
          void createConversion.mutate({ from_unit: fromUnit, to_unit: toUnit, factor: factor.trim() })
        }
        onCancel={() => {
          if (createConversion.loading) return;
          setConversionOpen(false);
        }}
      >
        <WarehouseField
          label={t("warehouse.catalog.conversion.fromUnit")}
          htmlFor="conversion-from"
          required
          error={conversionFieldErrors.from_unit}
        >
          {({ describedBy, invalid }) => (
            <select
              id="conversion-from"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={fromUnit}
              onChange={(event) => setFromUnit(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {unitRows.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {`${unit.code} — ${unit.name}`}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>
        <WarehouseField
          label={t("warehouse.catalog.conversion.toUnit")}
          htmlFor="conversion-to"
          required
          error={conversionFieldErrors.to_unit}
        >
          {({ describedBy, invalid }) => (
            <select
              id="conversion-to"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={toUnit}
              onChange={(event) => setToUnit(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {unitRows
                .filter((unit) => unit.id !== fromUnit)
                .map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {`${unit.code} — ${unit.name}`}
                  </option>
                ))}
            </select>
          )}
        </WarehouseField>
        <WarehouseField
          label={t("warehouse.catalog.conversion.factor")}
          htmlFor="conversion-factor"
          required
          error={conversionFieldErrors.factor}
        >
          {({ describedBy, invalid }) => (
            <input
              id="conversion-factor"
              type="text"
              inputMode="decimal"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={factor}
              onChange={(event) => setFactor(event.target.value)}
            />
          )}
        </WarehouseField>
      </WarehouseDialog>
    </div>
  );
}

export default function WarehouseUnitsPage() {
  return (
    <WarehouseGuard>
      <UnitsContent />
    </WarehouseGuard>
  );
}

"use client";

// Сохтани таҷҳизоти нав — гейт `warehouse.manage`.
//
// `status` ва `meter_value` дар форма НЕСТАНД: гузаришҳо танҳо аз action-ҳо
// ва ҳисобкунак танҳо аз usage-logs (қарордоди backend).

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import {
  EQUIPMENT_METER_TYPES,
  EQUIPMENT_OWNERSHIPS,
  type EquipmentMeterType,
  type EquipmentOwnership,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EQUIPMENT_NAMESPACES,
  EQUIPMENT_PERMISSIONS,
  EquipmentField,
  EquipmentGuard,
  EquipmentPageHeader,
  NON_FIELD_KEY,
  controlStyle,
  equipmentColors,
  equipmentRoutes,
  useCategoryOptions,
  useEquipmentError,
  useEquipmentMutation,
  useWarehouseOptions,
} from "../../../features/equipment";

function NewEquipmentContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const errors = useEquipmentError();

  const categories = useCategoryOptions();
  const warehouses = useWarehouseOptions();

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [modelName, setModelName] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [year, setYear] = useState("");
  const [ownership, setOwnership] = useState<EquipmentOwnership>("owned");
  const [warehouse, setWarehouse] = useState("");
  const [meterType, setMeterType] = useState<EquipmentMeterType>("none");
  const [intervalValue, setIntervalValue] = useState("");
  const [intervalDays, setIntervalDays] = useState("");
  const [notes, setNotes] = useState("");

  const create = useEquipmentMutation(
    () =>
      client.equipment.items.create({
        code,
        name,
        category: category === "" ? null : category,
        manufacturer,
        model_name: modelName,
        serial_number: serialNumber,
        year: year === "" ? null : Number(year),
        ownership,
        warehouse: warehouse === "" ? null : warehouse,
        meter_type: meterType,
        maintenance_interval_value: intervalValue === "" ? null : intervalValue,
        maintenance_interval_days: intervalDays === "" ? null : Number(intervalDays),
        notes,
      }),
    {
      onSuccess: (item) => {
        router.push(equipmentRoutes.item(item.id));
      },
    }
  );

  const fieldErrors = errors.fieldErrors(create.error);
  const topMessage =
    create.error === null
      ? null
      : (fieldErrors[NON_FIELD_KEY] ?? errors.message(create.error));

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <EquipmentPageHeader
        title={t("equipment.items.createTitle")}
        breadcrumbs={[
          { label: t("equipment.common.moduleTitle") },
          { label: t("equipment.items.title"), href: equipmentRoutes.list },
          { label: t("equipment.items.createTitle") },
        ]}
        backHref={equipmentRoutes.list}
      />

      <form
        className="stack"
        style={{ gap: 14, maxWidth: 720 }}
        onSubmit={(event) => {
          event.preventDefault();
          void create.mutate();
        }}
      >
        <div className="bhe-grid">
          <EquipmentField
            label={t("equipment.items.field.code")}
            htmlFor="new-code"
            required
            error={fieldErrors.code}
          >
            {({ describedBy, invalid }) => (
              <input
                id="new-code"
                type="text"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            )}
          </EquipmentField>

          <EquipmentField
            label={t("equipment.items.field.name")}
            htmlFor="new-name"
            required
            error={fieldErrors.name}
          >
            {({ describedBy, invalid }) => (
              <input
                id="new-name"
                type="text"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </EquipmentField>

          <EquipmentField
            label={t("equipment.items.field.category")}
            htmlFor="new-category"
            error={fieldErrors.category}
          >
            {({ describedBy, invalid }) => (
              <select
                id="new-category"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                <option value="">{t("equipment.common.none")}</option>
                {(categories.data?.results ?? []).map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            )}
          </EquipmentField>

          <EquipmentField
            label={t("equipment.items.field.manufacturer")}
            htmlFor="new-manufacturer"
            error={fieldErrors.manufacturer}
          >
            {({ describedBy, invalid }) => (
              <input
                id="new-manufacturer"
                type="text"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={manufacturer}
                onChange={(event) => setManufacturer(event.target.value)}
              />
            )}
          </EquipmentField>

          <EquipmentField
            label={t("equipment.items.field.modelName")}
            htmlFor="new-model"
            error={fieldErrors.model_name}
          >
            {({ describedBy, invalid }) => (
              <input
                id="new-model"
                type="text"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={modelName}
                onChange={(event) => setModelName(event.target.value)}
              />
            )}
          </EquipmentField>

          <EquipmentField
            label={t("equipment.items.field.serialNumber")}
            htmlFor="new-serial"
            error={fieldErrors.serial_number}
          >
            {({ describedBy, invalid }) => (
              <input
                id="new-serial"
                type="text"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={serialNumber}
                onChange={(event) => setSerialNumber(event.target.value)}
              />
            )}
          </EquipmentField>

          <EquipmentField
            label={t("equipment.items.field.year")}
            htmlFor="new-year"
            error={fieldErrors.year}
          >
            {({ describedBy, invalid }) => (
              <input
                id="new-year"
                type="number"
                min="1950"
                max="2100"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={year}
                onChange={(event) => setYear(event.target.value)}
              />
            )}
          </EquipmentField>

          <EquipmentField
            label={t("equipment.items.field.ownership")}
            htmlFor="new-ownership"
            error={fieldErrors.ownership}
          >
            {({ describedBy, invalid }) => (
              <select
                id="new-ownership"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={ownership}
                onChange={(event) => setOwnership(event.target.value as EquipmentOwnership)}
              >
                {EQUIPMENT_OWNERSHIPS.map((codeOption) => (
                  <option key={codeOption} value={codeOption}>
                    {t(`${EQUIPMENT_NAMESPACES.ownership}.${codeOption}`)}
                  </option>
                ))}
              </select>
            )}
          </EquipmentField>

          <EquipmentField
            label={t("equipment.items.field.warehouse")}
            htmlFor="new-warehouse"
            error={fieldErrors.warehouse}
          >
            {({ describedBy, invalid }) => (
              <select
                id="new-warehouse"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={warehouse}
                onChange={(event) => setWarehouse(event.target.value)}
              >
                <option value="">{t("equipment.common.none")}</option>
                {(warehouses.data?.results ?? []).map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
            )}
          </EquipmentField>

          <EquipmentField
            label={t("equipment.items.field.meterType")}
            htmlFor="new-meter-type"
            error={fieldErrors.meter_type}
          >
            {({ describedBy, invalid }) => (
              <select
                id="new-meter-type"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={meterType}
                onChange={(event) => setMeterType(event.target.value as EquipmentMeterType)}
              >
                {EQUIPMENT_METER_TYPES.map((codeOption) => (
                  <option key={codeOption} value={codeOption}>
                    {t(`${EQUIPMENT_NAMESPACES.meterType}.${codeOption}`)}
                  </option>
                ))}
              </select>
            )}
          </EquipmentField>

          <EquipmentField
            label={t("equipment.items.field.maintenanceIntervalValue")}
            htmlFor="new-interval-value"
            error={fieldErrors.maintenance_interval_value}
          >
            {({ describedBy, invalid }) => (
              <input
                id="new-interval-value"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={intervalValue}
                onChange={(event) => setIntervalValue(event.target.value)}
              />
            )}
          </EquipmentField>

          <EquipmentField
            label={t("equipment.items.field.maintenanceIntervalDays")}
            htmlFor="new-interval-days"
            error={fieldErrors.maintenance_interval_days}
          >
            {({ describedBy, invalid }) => (
              <input
                id="new-interval-days"
                type="number"
                min="0"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                value={intervalDays}
                onChange={(event) => setIntervalDays(event.target.value)}
              />
            )}
          </EquipmentField>
        </div>

        <EquipmentField
          label={t("equipment.common.notes")}
          htmlFor="new-notes"
          error={fieldErrors.notes}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="new-notes"
              rows={3}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          )}
        </EquipmentField>

        {topMessage ? (
          <p role="alert" style={{ margin: 0, color: equipmentColors.danger, fontWeight: 600 }}>
            {topMessage}
          </p>
        ) : null}

        <div className="row" style={{ gap: 8 }}>
          <button
            type="submit"
            className="bhe-focusable"
            disabled={create.loading || code === "" || name === ""}
            style={{
              padding: "8px 18px",
              borderRadius: 8,
              background: equipmentColors.accent,
              border: `1px solid ${equipmentColors.accent}`,
              color: "#fff",
              fontWeight: 600,
            }}
          >
            {create.loading ? t("equipment.common.saving") : t("equipment.common.create")}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function NewEquipmentPage() {
  return (
    <EquipmentGuard code={EQUIPMENT_PERMISSIONS.manage}>
      <NewEquipmentContent />
    </EquipmentGuard>
  );
}

"use client";

// Формаи сабти истифода (usage log) — изи append-only.
//
// Ду қоидаи backend, ки ин ҷо ошкоро ба корбар гуфта мешавад:
//   * ақаллан яке аз `hours` ё `meter_reading` ҳатмист;
//   * `meter_reading` МОНОТОНӢ аст — хатои 422-и сервер бо паёми фаҳмо
//     нишон дода мешавад, на бо матни хом.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { EquipmentUsageLog } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EquipmentField,
  NON_FIELD_KEY,
  controlStyle,
  equipmentColors,
  useEquipmentError,
  useEquipmentMutation,
} from "../shared";

/** Санаи имрӯза дар минтақаи вақти БРАУЗЕР (`YYYY-MM-DD`). */
export function localToday(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export interface UsageLogFormProps {
  equipmentId: string;
  /** Сабти нав сохта шуд — рӯйхат нав карда шавад. */
  onCreated: (log: EquipmentUsageLog) => void;
}

export function UsageLogForm({ equipmentId, onCreated }: UsageLogFormProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useEquipmentError();

  const [date, setDate] = useState(localToday());
  const [hours, setHours] = useState("");
  const [meterReading, setMeterReading] = useState("");
  const [operatorLabel, setOperatorLabel] = useState("");

  const create = useEquipmentMutation(
    () =>
      client.equipment.usageLogs.create({
        equipment: equipmentId,
        date,
        // Decimal ҳамеша САТР; майдони холӣ умуман фиристода намешавад.
        hours: hours === "" ? null : hours,
        meter_reading: meterReading === "" ? null : meterReading,
        operator_label: operatorLabel,
      }),
    {
      onSuccess: (log) => {
        setHours("");
        setMeterReading("");
        onCreated(log);
      },
    }
  );

  const fieldErrors = errors.fieldErrors(create.error);
  const topMessage =
    create.error === null
      ? null
      : (fieldErrors[NON_FIELD_KEY] ?? errors.message(create.error));

  const bothEmpty = hours === "" && meterReading === "";

  return (
    <form
      className="stack"
      style={{ gap: 10 }}
      onSubmit={(event) => {
        event.preventDefault();
        void create.mutate();
      }}
    >
      <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
        <EquipmentField
          label={t("equipment.usage.field.date")}
          htmlFor="usage-date"
          required
          error={fieldErrors.date}
          style={{ flex: "0 1 170px" }}
        >
          {({ describedBy, invalid }) => (
            <input
              id="usage-date"
              type="date"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.usage.field.hours")}
          htmlFor="usage-hours"
          error={fieldErrors.hours}
          style={{ flex: "0 1 130px" }}
        >
          {({ describedBy, invalid }) => (
            <input
              id="usage-hours"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={hours}
              onChange={(event) => setHours(event.target.value)}
            />
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.usage.field.meterReading")}
          htmlFor="usage-meter"
          hint={t("equipment.usage.eitherRequiredHint")}
          error={fieldErrors.meter_reading}
          style={{ flex: "0 1 190px" }}
        >
          {({ describedBy, invalid }) => (
            <input
              id="usage-meter"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={meterReading}
              onChange={(event) => setMeterReading(event.target.value)}
            />
          )}
        </EquipmentField>

        <EquipmentField
          label={t("equipment.usage.field.operatorLabel")}
          htmlFor="usage-operator"
          error={fieldErrors.operator_label}
          style={{ flex: "1 1 180px" }}
        >
          {({ describedBy, invalid }) => (
            <input
              id="usage-operator"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={operatorLabel}
              onChange={(event) => setOperatorLabel(event.target.value)}
            />
          )}
        </EquipmentField>

        <button
          type="submit"
          className="bhe-focusable"
          disabled={create.loading || bothEmpty || date === ""}
          style={{
            padding: "8px 16px",
            borderRadius: 8,
            background: equipmentColors.accent,
            border: `1px solid ${equipmentColors.accent}`,
            color: "#fff",
            fontWeight: 600,
          }}
        >
          {create.loading ? t("equipment.common.saving") : t("equipment.usage.createTitle")}
        </button>
      </div>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("equipment.usage.appendOnlyHint")}
      </p>

      {topMessage ? (
        <p role="alert" style={{ margin: 0, color: equipmentColors.danger, fontWeight: 600 }}>
          {topMessage}
        </p>
      ) : null}
    </form>
  );
}

export default UsageLogForm;

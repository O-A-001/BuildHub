"use client";

// Диалоги сатри ҷадвал: сохтан, таҳрир ва ҳазф.
//
// *** ЧАРО ҲАМАИ САНАҲО `type="date"` ***
// Backend `DateField` мегирад ва формати `YYYY-MM-DD`-ро интизор аст.
// Майдони матнии озод корбарро маҷбур мекард формати ISO-ро дастӣ нависад ва
// ҳар хатои имло 400-и «invalid_date» медод.
//
// *** ЧАРО `duration_days` МАЙДОН НЕСТ ***
// Он дар backend аз ТАҚВИМИ КОРӢ ҳисоб мешавад (`services_calendar`) ва
// таҳриршаванда нест. Майдони танҳохониш дар форма ба корбар мегуфт, ки онро
// иваз карда метавонад.

import { useEffect, useState } from "react";
import type { ScheduleEntry, WbsNode } from "@buildhub/types/src/construction";
import { useLocale } from "../../../../locale";
import {
  ConstructionDialog,
  ConstructionField,
  controlStyle,
  type ConstructionFieldErrors,
} from "../../shared";

export type ScheduleEntryDialogMode = "create" | "edit" | "delete";

export interface ScheduleEntryValues {
  node: string;
  planned_start: string;
  planned_end: string;
  actual_start: string;
  actual_end: string;
  forecast_end: string;
  deadline: string;
}

export interface ScheduleEntryDialogProps {
  mode: ScheduleEntryDialogMode | null;
  /** Сатри мавҷуда барои `edit`/`delete`; `null` барои `create`. */
  entry: ScheduleEntry | null;
  /** Гиреҳҳое, ки ҳанӯз сатр надоранд — танҳо онҳо интихобшавандаанд. */
  availableNodes: readonly WbsNode[];
  pending: boolean;
  error: string | null;
  fieldErrors: ConstructionFieldErrors;
  onSubmit: (mode: ScheduleEntryDialogMode, values: ScheduleEntryValues) => void;
  onCancel: () => void;
}

const EMPTY: ScheduleEntryValues = {
  node: "",
  planned_start: "",
  planned_end: "",
  actual_start: "",
  actual_end: "",
  forecast_end: "",
  deadline: "",
};

/** `null` -> `""`: `<input type="date">` бо `null` ба режими нозирнашаванда меафтад. */
function dateValue(value: string | null): string {
  return value ?? "";
}

export function ScheduleEntryDialog({
  mode,
  entry,
  availableNodes,
  pending,
  error,
  fieldErrors,
  onSubmit,
  onCancel,
}: ScheduleEntryDialogProps) {
  const { t } = useLocale();
  const [values, setValues] = useState<ScheduleEntryValues>(EMPTY);

  useEffect(() => {
    if (mode === null) return;
    setValues(
      entry === null
        ? EMPTY
        : {
            node: entry.node,
            planned_start: dateValue(entry.planned_start),
            planned_end: dateValue(entry.planned_end),
            actual_start: dateValue(entry.actual_start),
            actual_end: dateValue(entry.actual_end),
            forecast_end: dateValue(entry.forecast_end),
            deadline: dateValue(entry.deadline),
          }
    );
  }, [entry, mode]);

  if (mode === null) return null;

  const set = <K extends keyof ScheduleEntryValues>(
    key: K,
    value: ScheduleEntryValues[K]
  ): void => {
    setValues((previous) => ({ ...previous, [key]: value }));
  };

  const titleKey =
    mode === "create"
      ? "construction.schedule.entry.createTitle"
      : mode === "edit"
        ? "construction.schedule.entry.editTitle"
        : "construction.schedule.entry.deleteTitle";

  const dateFields: ReadonlyArray<[keyof ScheduleEntryValues, string]> = [
    ["planned_start", "construction.schedule.entry.field.plannedStart"],
    ["planned_end", "construction.schedule.entry.field.plannedEnd"],
    ["actual_start", "construction.schedule.entry.field.actualStart"],
    ["actual_end", "construction.schedule.entry.field.actualEnd"],
    ["forecast_end", "construction.schedule.entry.field.forecastEnd"],
    ["deadline", "construction.schedule.entry.field.deadline"],
  ];

  return (
    <ConstructionDialog
      open
      title={t(titleKey)}
      message={
        entry === null
          ? undefined
          : `${entry.node_code} — ${entry.node_name}`
      }
      confirmLabel={
        mode === "delete" ? t("construction.common.delete") : t("construction.common.save")
      }
      danger={mode === "delete"}
      pending={pending}
      error={error}
      confirmDisabled={mode === "create" && values.node === ""}
      onConfirm={() => onSubmit(mode, values)}
      onCancel={onCancel}
    >
      {mode === "delete" ? (
        <p style={{ margin: 0 }}>{t("construction.common.confirmDelete")}</p>
      ) : (
        <div className="stack" style={{ gap: 12 }}>
          {mode === "create" ? (
            <ConstructionField
              label={t("construction.schedule.entry.field.node")}
              htmlFor="entry-node"
              error={fieldErrors.node}
              required
            >
              {({ describedBy, invalid }) => (
                <select
                  id="entry-node"
                  value={values.node}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  disabled={pending}
                  onChange={(event) => set("node", event.target.value)}
                  style={controlStyle(invalid)}
                >
                  <option value="">{t("construction.common.select")}</option>
                  {availableNodes.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.code} — {node.name}
                    </option>
                  ))}
                </select>
              )}
            </ConstructionField>
          ) : null}

          {dateFields.map(([key, labelKey]) => (
            <ConstructionField
              key={key}
              label={t(labelKey)}
              htmlFor={`entry-${key}`}
              error={fieldErrors[key]}
            >
              {({ describedBy, invalid }) => (
                <input
                  id={`entry-${key}`}
                  type="date"
                  value={values[key]}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  disabled={pending}
                  onChange={(event) => set(key, event.target.value)}
                  style={controlStyle(invalid)}
                />
              )}
            </ConstructionField>
          ))}
        </div>
      )}
    </ConstructionDialog>
  );
}

export default ScheduleEntryDialog;

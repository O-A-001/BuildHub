"use client";

// Формаи Бино (сохтан ва таҳрир).
//
// ҚОИДА: масоҳатҳо Decimal-и СТРИНГ мебошанд ва ҳамчун сатр фиристода
// мешаванд; шумораи ошёнаҳо адади бутун аст. Майдони холӣ -> `null`.

import { useState } from "react";
import { Button, Field, IconCheck, Panel, bhColors, bhFont } from "@buildhub/ui";
import type { Building, BuildingWriteBody, ConstructionType, UUID } from "@buildhub/types";
import { useT } from "../../../components/i18nExtra";

const CONSTRUCTION_TYPES: readonly ConstructionType[] = [
  "monolithic",
  "brick",
  "panel",
  "frame",
  "mixed",
  "other",
];

interface FormValues {
  name: string;
  code: string;
  building_number: string;
  construction_type: string;
  description: string;
  floors_above_ground: string;
  floors_below_ground: string;
  planned_completion_date: string;
  actual_completion_date: string;
  total_area: string;
  saleable_area: string;
  address: string;
  latitude: string;
  longitude: string;
  sort_order: string;
  is_active: boolean;
}

function initialValues(building?: Building): FormValues {
  return {
    name: building?.name ?? "",
    code: building?.code ?? "",
    building_number: building?.building_number ?? "",
    construction_type: building?.construction_type ?? "",
    description: building?.description ?? "",
    floors_above_ground: String(building?.floors_above_ground ?? 0),
    floors_below_ground: String(building?.floors_below_ground ?? 0),
    planned_completion_date: building?.planned_completion_date ?? "",
    actual_completion_date: building?.actual_completion_date ?? "",
    total_area: building?.total_area ?? "",
    saleable_area: building?.saleable_area ?? "",
    address: building?.address ?? "",
    latitude: building?.latitude ?? "",
    longitude: building?.longitude ?? "",
    sort_order: String(building?.sort_order ?? 0),
    is_active: building?.is_active ?? true,
  };
}

function orNull(value: string): string | null {
  return value.trim() === "" ? null : value.trim();
}

function toInt(value: string): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toBody(values: FormValues, project?: UUID): BuildingWriteBody {
  const body: BuildingWriteBody = {
    name: values.name.trim(),
    code: values.code.trim(),
    building_number: values.building_number.trim(),
    construction_type: values.construction_type,
    description: values.description,
    floors_above_ground: toInt(values.floors_above_ground),
    floors_below_ground: toInt(values.floors_below_ground),
    planned_completion_date: orNull(values.planned_completion_date),
    actual_completion_date: orNull(values.actual_completion_date),
    total_area: orNull(values.total_area),
    saleable_area: orNull(values.saleable_area),
    address: values.address,
    latitude: orNull(values.latitude),
    longitude: orNull(values.longitude),
    sort_order: toInt(values.sort_order),
    is_active: values.is_active,
  };
  // `project` танҳо ҳангоми СОХТАН фиристода мешавад — бино ба лоиҳаи дигар
  // кӯчонида намешавад.
  return project ? { ...body, project } : body;
}

const GRID: React.CSSProperties = {
  display: "grid",
  gap: "0 16px",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
};

/** Сарлавҳаи бахши форма — 15px/600. */
function SectionTitle({ children }: { children: string }) {
  return (
    <h2
      style={{
        margin: "0 0 14px",
        fontSize: bhFont.size.cardTitle,
        fontWeight: 600,
        color: bhColors.text,
      }}
    >
      {children}
    </h2>
  );
}

export interface BuildingFormProps {
  initial?: Building;
  /** Ҳангоми сохтан ҳатмист. */
  project?: UUID;
  busy: boolean;
  submitLabel: string;
  onSubmit: (body: BuildingWriteBody) => void;
  onCancel?: () => void;
}

export function BuildingForm({
  initial,
  project,
  busy,
  submitLabel,
  onSubmit,
  onCancel,
}: BuildingFormProps) {
  const { t } = useT();
  const [values, setValues] = useState<FormValues>(() => initialValues(initial));

  const set = (patch: Partial<FormValues>) => setValues((current) => ({ ...current, ...patch }));

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(toBody(values, project));
      }}
    >
      <Panel as="section">
        <SectionTitle>{t("form.general")}</SectionTitle>
        <div style={GRID}>
          <Field label={`${t("field.name")} *`}>
            <input
              value={values.name}
              onChange={(event) => set({ name: event.target.value })}
              required
              maxLength={200}
            />
          </Field>
          <Field label={`${t("field.code")} *`}>
            <input
              value={values.code}
              onChange={(event) => set({ code: event.target.value })}
              required
              maxLength={50}
            />
          </Field>
          <Field label={t("field.buildingNumber")}>
            <input
              value={values.building_number}
              onChange={(event) => set({ building_number: event.target.value })}
            />
          </Field>
          <Field label={t("field.constructionType")}>
            <select
              value={values.construction_type}
              onChange={(event) => set({ construction_type: event.target.value })}
            >
              <option value="">{t("common.none")}</option>
              {CONSTRUCTION_TYPES.map((value) => (
                <option key={value} value={value}>
                  {t(`constructionType.${value}`)}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Panel>

      <Panel as="section">
        <SectionTitle>{t("form.structure")}</SectionTitle>
        <div style={GRID}>
          <Field label={t("field.floorsAboveGround")}>
            <input
              value={values.floors_above_ground}
              inputMode="numeric"
              onChange={(event) => set({ floors_above_ground: event.target.value })}
            />
          </Field>
          <Field label={t("field.floorsBelowGround")}>
            <input
              value={values.floors_below_ground}
              inputMode="numeric"
              onChange={(event) => set({ floors_below_ground: event.target.value })}
            />
          </Field>
          <Field label={t("field.totalArea")}>
            <input
              value={values.total_area}
              inputMode="decimal"
              onChange={(event) => set({ total_area: event.target.value })}
            />
          </Field>
          <Field label={t("field.saleableArea")}>
            <input
              value={values.saleable_area}
              inputMode="decimal"
              onChange={(event) => set({ saleable_area: event.target.value })}
            />
          </Field>
        </div>
      </Panel>

      <Panel as="section">
        <SectionTitle>{t("form.schedule")}</SectionTitle>
        <div style={GRID}>
          <Field label={t("field.plannedCompletionDate")}>
            <input
              type="date"
              value={values.planned_completion_date}
              onChange={(event) => set({ planned_completion_date: event.target.value })}
            />
          </Field>
          <Field label={t("field.actualCompletionDate")}>
            <input
              type="date"
              value={values.actual_completion_date}
              onChange={(event) => set({ actual_completion_date: event.target.value })}
            />
          </Field>
        </div>
      </Panel>

      <Panel as="section">
        <SectionTitle>{t("form.location")}</SectionTitle>
        <div style={GRID}>
          <Field label={t("field.address")}>
            <input value={values.address} onChange={(event) => set({ address: event.target.value })} />
          </Field>
          <Field label={t("field.latitude")}>
            <input
              value={values.latitude}
              inputMode="decimal"
              onChange={(event) => set({ latitude: event.target.value })}
            />
          </Field>
          <Field label={t("field.longitude")}>
            <input
              value={values.longitude}
              inputMode="decimal"
              onChange={(event) => set({ longitude: event.target.value })}
            />
          </Field>
        </div>
      </Panel>

      <Panel as="section">
        <SectionTitle>{t("form.additional")}</SectionTitle>
        <div style={GRID}>
          <Field label={t("field.sortOrder")}>
            <input
              value={values.sort_order}
              inputMode="numeric"
              onChange={(event) => set({ sort_order: event.target.value })}
            />
          </Field>
        </div>
        <Field label={t("field.description")}>
          <textarea
            value={values.description}
            onChange={(event) => set({ description: event.target.value })}
            rows={3}
          />
        </Field>

        <label className="row" style={{ gap: 8, marginBottom: 0 }}>
          <input
            type="checkbox"
            checked={values.is_active}
            onChange={(event) => set({ is_active: event.target.checked })}
          />
          <span>{t("field.isActive")}</span>
        </label>
      </Panel>

      <div className="row" style={{ gap: 8 }}>
        <Button type="submit" variant="primary" busy={busy} icon={<IconCheck size={16} />}>
          {busy ? t("common.saving") : submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
            {t("common.cancel")}
          </Button>
        )}
      </div>
    </form>
  );
}

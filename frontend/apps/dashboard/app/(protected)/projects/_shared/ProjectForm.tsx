"use client";

// Формаи Лоиҳа (сохтан ва таҳрир як компонентро истифода мебаранд).
//
// ҚОИДА: масоҳат ва нарх Decimal-и СТРИНГ мебошанд — онҳо ҳамчун сатр нигоҳ
// дошта ва ҳамчун сатр фиристода мешаванд. Ҳеҷ ҷо `parseFloat` нест.
// Майдони холӣ ҳамчун `null` меравад, то serializer хатои «нодуруст» надиҳад.

import { useState } from "react";
import { Button, Field, IconCheck, Panel, bhColors, bhFont } from "@buildhub/ui";
import type { Project, ProjectType, ProjectWriteBody } from "@buildhub/types";
import { useT } from "../../../components/i18nExtra";

const PROJECT_TYPES: readonly ProjectType[] = [
  "residential",
  "commercial",
  "mixed_use",
  "industrial",
  "renovation",
  "other",
];

interface FormValues {
  name: string;
  code: string;
  project_type: string;
  description: string;
  country: string;
  region: string;
  city: string;
  district: string;
  address: string;
  latitude: string;
  longitude: string;
  planned_start_date: string;
  actual_start_date: string;
  planned_completion_date: string;
  actual_completion_date: string;
  total_land_area: string;
  total_building_area: string;
  currency: string;
  default_price_per_m2: string;
  is_active: boolean;
}

function initialValues(project?: Project): FormValues {
  return {
    name: project?.name ?? "",
    code: project?.code ?? "",
    project_type: project?.project_type ?? "residential",
    description: project?.description ?? "",
    country: project?.country ?? "",
    region: project?.region ?? "",
    city: project?.city ?? "",
    district: project?.district ?? "",
    address: project?.address ?? "",
    latitude: project?.latitude ?? "",
    longitude: project?.longitude ?? "",
    planned_start_date: project?.planned_start_date ?? "",
    actual_start_date: project?.actual_start_date ?? "",
    planned_completion_date: project?.planned_completion_date ?? "",
    actual_completion_date: project?.actual_completion_date ?? "",
    total_land_area: project?.total_land_area ?? "",
    total_building_area: project?.total_building_area ?? "",
    currency: project?.currency ?? "TJS",
    default_price_per_m2: project?.default_price_per_m2 ?? "",
    is_active: project?.is_active ?? true,
  };
}

/** Сатри холӣ -> `null` (барои майдонҳои nullable). */
function orNull(value: string): string | null {
  return value.trim() === "" ? null : value.trim();
}

function toBody(values: FormValues): ProjectWriteBody {
  return {
    name: values.name.trim(),
    code: values.code.trim(),
    project_type: values.project_type,
    description: values.description,
    country: values.country,
    region: values.region,
    city: values.city,
    district: values.district,
    address: values.address,
    latitude: orNull(values.latitude),
    longitude: orNull(values.longitude),
    planned_start_date: orNull(values.planned_start_date),
    actual_start_date: orNull(values.actual_start_date),
    planned_completion_date: orNull(values.planned_completion_date),
    actual_completion_date: orNull(values.actual_completion_date),
    total_land_area: orNull(values.total_land_area),
    total_building_area: orNull(values.total_building_area),
    currency: values.currency.trim(),
    default_price_per_m2: orNull(values.default_price_per_m2),
    is_active: values.is_active,
  };
}

/** Тӯри мутобиқшаванда барои майдонҳо (globals.css синфи омода надорад). */
const GRID: React.CSSProperties = {
  display: "grid",
  gap: "0 16px",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
};

/** Сарлавҳаи бахши форма — 15px/600, бе ороиши иловагӣ. */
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

export interface ProjectFormProps {
  initial?: Project;
  busy: boolean;
  submitLabel: string;
  onSubmit: (body: ProjectWriteBody) => void;
  onCancel?: () => void;
}

export function ProjectForm({ initial, busy, submitLabel, onSubmit, onCancel }: ProjectFormProps) {
  const { t } = useT();
  const [values, setValues] = useState<FormValues>(() => initialValues(initial));

  const set = (patch: Partial<FormValues>) => setValues((current) => ({ ...current, ...patch }));

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(toBody(values));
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
          <Field label={t("field.type")}>
            <select
              value={values.project_type}
              onChange={(event) => set({ project_type: event.target.value })}
            >
              {PROJECT_TYPES.map((value) => (
                <option key={value} value={value}>
                  {t(`projectType.${value}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("field.currency")}>
            <input
              value={values.currency}
              onChange={(event) => set({ currency: event.target.value })}
              maxLength={3}
            />
          </Field>
        </div>
      </Panel>

      <Panel as="section">
        <SectionTitle>{t("form.location")}</SectionTitle>
        <div style={GRID}>
          <Field label={t("field.country")}>
            <input value={values.country} onChange={(event) => set({ country: event.target.value })} />
          </Field>
          <Field label={t("field.region")}>
            <input value={values.region} onChange={(event) => set({ region: event.target.value })} />
          </Field>
          <Field label={t("field.city")}>
            <input value={values.city} onChange={(event) => set({ city: event.target.value })} />
          </Field>
          <Field label={t("field.district")}>
            <input
              value={values.district}
              onChange={(event) => set({ district: event.target.value })}
            />
          </Field>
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
        <SectionTitle>{t("form.schedule")}</SectionTitle>
        <div style={GRID}>
          <Field label={t("field.plannedStartDate")}>
            <input
              type="date"
              value={values.planned_start_date}
              onChange={(event) => set({ planned_start_date: event.target.value })}
            />
          </Field>
          <Field label={t("field.actualStartDate")}>
            <input
              type="date"
              value={values.actual_start_date}
              onChange={(event) => set({ actual_start_date: event.target.value })}
            />
          </Field>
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
        <SectionTitle>{t("form.metrics")}</SectionTitle>
        <div style={GRID}>
          <Field label={t("field.landArea")}>
            <input
              value={values.total_land_area}
              inputMode="decimal"
              onChange={(event) => set({ total_land_area: event.target.value })}
            />
          </Field>
          <Field label={t("field.totalBuildingArea")}>
            <input
              value={values.total_building_area}
              inputMode="decimal"
              onChange={(event) => set({ total_building_area: event.target.value })}
            />
          </Field>
          <Field label={t("field.pricePerM2")}>
            <input
              value={values.default_price_per_m2}
              inputMode="decimal"
              onChange={(event) => set({ default_price_per_m2: event.target.value })}
            />
          </Field>
        </div>
      </Panel>

      <Panel as="section">
        <SectionTitle>{t("form.additional")}</SectionTitle>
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

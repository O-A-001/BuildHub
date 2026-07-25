"use client";

// Формаи ягонаи сохтан/таҳрири воҳид.
//
// Майдонҳо ба чор гурӯҳ ҷудо шудаанд: шиносоӣ, геометрия, хусусиятҳо, нарх.
// Ҳангоми ТАҲРИР майдонҳои нарх дар backend read-only мешаванд (Phase 2C),
// бинобар ин форма онҳоро танҳо ҳангоми СОХТАН нишон медиҳад ва ба саҳифаи
// «Тағйири нарх» истинод мекунад.

import { useMemo, useState } from "react";
import type { Unit, UnitWriteBody } from "@buildhub/types";
import { normalizeDecimalInput, normalizeIntegerInput } from "./decimal";
import { useHierarchy } from "./useHierarchy";
import { useUnitLocale } from "./unitI18n";
import { LabeledField, Section } from "./ui";

interface FormState {
  project: string;
  building: string;
  block: string;
  entrance: string;
  floor: string;
  unit_type: string;
  number: string;
  code: string;
  label: string;
  rooms: string;
  bathrooms: string;
  floor_number: string;
  total_area: string;
  living_area: string;
  kitchen_area: string;
  balcony_area: string;
  ceiling_height: string;
  orientation: string;
  view: string;
  position: string;
  sort_order: string;
  is_active: boolean;
  currency: string;
  price_per_m2: string;
  base_price: string;
  discount_percent: string;
}

const EMPTY: FormState = {
  project: "",
  building: "",
  block: "",
  entrance: "",
  floor: "",
  unit_type: "",
  number: "",
  code: "",
  label: "",
  rooms: "",
  bathrooms: "",
  floor_number: "",
  total_area: "",
  living_area: "",
  kitchen_area: "",
  balcony_area: "",
  ceiling_height: "",
  orientation: "",
  view: "",
  position: "",
  sort_order: "",
  is_active: true,
  currency: "TJS",
  price_per_m2: "",
  base_price: "",
  discount_percent: "",
};

const DECIMAL_FIELDS = [
  "total_area",
  "living_area",
  "kitchen_area",
  "balcony_area",
  "ceiling_height",
  "price_per_m2",
  "base_price",
  "discount_percent",
] as const;

const INTEGER_FIELDS = ["rooms", "bathrooms", "floor_number", "position", "sort_order"] as const;

type NumericField = (typeof INTEGER_FIELDS)[number] | (typeof DECIMAL_FIELDS)[number];
type StringField = Exclude<keyof FormState, "is_active">;

const FIELD_LABELS: Record<NumericField, string> = {
  rooms: "field.rooms",
  bathrooms: "field.bathrooms",
  floor_number: "field.floorNumber",
  position: "field.position",
  sort_order: "field.sortOrder",
  total_area: "field.totalArea",
  living_area: "field.livingArea",
  kitchen_area: "field.kitchenArea",
  balcony_area: "field.balconyArea",
  ceiling_height: "field.ceilingHeight",
  price_per_m2: "field.pricePerM2",
  base_price: "field.basePrice",
  discount_percent: "field.discountValue",
};

function text(value: string | number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}

function fromUnit(unit: Unit): FormState {
  return {
    project: unit.project,
    building: unit.building,
    block: unit.block ?? "",
    entrance: unit.entrance ?? "",
    floor: unit.floor ?? "",
    unit_type: unit.unit_type ?? "",
    number: unit.number,
    code: text(unit.code),
    label: text(unit.label),
    rooms: text(unit.rooms),
    bathrooms: text(unit.bathrooms),
    floor_number: text(unit.floor_number),
    total_area: text(unit.total_area),
    living_area: text(unit.living_area),
    kitchen_area: text(unit.kitchen_area),
    balcony_area: text(unit.balcony_area),
    ceiling_height: text(unit.ceiling_height),
    orientation: text(unit.orientation),
    view: text(unit.view),
    position: text(unit.position),
    sort_order: text(unit.sort_order),
    is_active: unit.is_active,
    currency: unit.currency,
    price_per_m2: text(unit.price_per_m2),
    base_price: text(unit.base_price),
    discount_percent: text(unit.discount_percent),
  };
}

export interface UnitFormProps {
  mode: "create" | "edit";
  initial?: Unit;
  busy: boolean;
  /** Танҳо майдонҳое, ки корбар пур кардааст, фиристода мешаванд. */
  onSubmit: (body: UnitWriteBody) => void;
  onInvalid: (message: string) => void;
  onCancel: () => void;
}

export function UnitForm({ mode, initial, busy, onSubmit, onInvalid, onCancel }: UnitFormProps) {
  const { t } = useUnitLocale();
  const [state, setState] = useState<FormState>(() => (initial ? fromUnit(initial) : EMPTY));
  const hierarchy = useHierarchy(state.project, state.building);

  const set = (patch: Partial<FormState>) => setState((prev) => ({ ...prev, ...patch }));
  const setField = (field: StringField, value: string) =>
    setState((prev) => {
      const next: FormState = { ...prev };
      next[field] = value;
      return next;
    });

  const blocks = hierarchy.blocks;
  const entrances = useMemo(
    () => hierarchy.entrances.filter((item) => !state.block || item.block === state.block),
    [hierarchy.entrances, state.block]
  );
  const floors = useMemo(
    () =>
      hierarchy.floors.filter(
        (item) =>
          (!state.block || item.block === state.block) &&
          (!state.entrance || item.entrance === state.entrance)
      ),
    [hierarchy.floors, state.block, state.entrance]
  );

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;

    const body: UnitWriteBody = {
      project: state.project,
      building: state.building,
      block: state.block === "" ? null : state.block,
      entrance: state.entrance === "" ? null : state.entrance,
      floor: state.floor === "" ? null : state.floor,
      unit_type: state.unit_type === "" ? null : state.unit_type,
      number: state.number.trim(),
      code: state.code.trim(),
      label: state.label.trim(),
      orientation: state.orientation.trim(),
      view: state.view.trim(),
      is_active: state.is_active,
    };

    for (const field of INTEGER_FIELDS) {
      const parsed = normalizeIntegerInput(state[field]);
      if (parsed === undefined) {
        onInvalid(`${t("error.validation_error")} — ${t(FIELD_LABELS[field])}`);
        return;
      }
      if (field === "floor_number") body.floor_number = parsed;
      else if (parsed !== null) body[field] = parsed;
    }

    const priceFields = mode === "create" ? DECIMAL_FIELDS : DECIMAL_FIELDS.slice(0, 5);
    for (const field of priceFields) {
      const parsed = normalizeDecimalInput(state[field]);
      if (parsed === undefined) {
        onInvalid(`${t("error.validation_error")} — ${t(FIELD_LABELS[field])}`);
        return;
      }
      if (field === "discount_percent") {
        if (parsed !== null) body.discount_percent = parsed;
      } else {
        body[field] = parsed;
      }
    }
    if (mode === "create") body.currency = state.currency.trim().toUpperCase();

    onSubmit(body);
  };

  return (
    <form className="stack" onSubmit={submit}>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("units.form.requiredHint")}
      </p>

      <Section title={t("units.form.identity")}>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <LabeledField label={`${t("field.project")} *`} htmlFor="bh-unit-project">
            <select
              id="bh-unit-project"
              value={state.project}
              required
              onChange={(e) =>
                set({ project: e.target.value, building: "", block: "", entrance: "", floor: "" })
              }
            >
              <option value="">{t("common.select")}</option>
              {hierarchy.projects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} [{item.code}]
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField label={`${t("field.building")} *`} htmlFor="bh-unit-building">
            <select
              id="bh-unit-building"
              value={state.building}
              required
              disabled={!state.project}
              onChange={(e) =>
                set({ building: e.target.value, block: "", entrance: "", floor: "" })
              }
            >
              <option value="">{t("common.select")}</option>
              {hierarchy.buildings.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} [{item.code}]
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField label={t("field.block")} htmlFor="bh-unit-block">
            <select
              id="bh-unit-block"
              value={state.block}
              disabled={!state.building}
              onChange={(e) => set({ block: e.target.value, entrance: "", floor: "" })}
            >
              <option value="">{t("common.none")}</option>
              {blocks.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField label={t("field.entrance")} htmlFor="bh-unit-entrance">
            <select
              id="bh-unit-entrance"
              value={state.entrance}
              disabled={!state.building}
              onChange={(e) => set({ entrance: e.target.value, floor: "" })}
            >
              <option value="">{t("common.none")}</option>
              {entrances.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField label={t("field.floor")} htmlFor="bh-unit-floor">
            <select
              id="bh-unit-floor"
              value={state.floor}
              disabled={!state.building}
              onChange={(e) => set({ floor: e.target.value })}
            >
              <option value="">{t("common.none")}</option>
              {floors.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label || item.number}
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField label={t("field.unitType")} htmlFor="bh-unit-type">
            <select
              id="bh-unit-type"
              value={state.unit_type}
              onChange={(e) => set({ unit_type: e.target.value })}
            >
              <option value="">{t("common.none")}</option>
              {hierarchy.unitTypes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField label={`${t("field.number")} *`} htmlFor="bh-unit-number">
            <input
              id="bh-unit-number"
              value={state.number}
              required
              maxLength={32}
              onChange={(e) => set({ number: e.target.value })}
            />
          </LabeledField>
          <LabeledField label={t("field.code")} htmlFor="bh-unit-code">
            <input
              id="bh-unit-code"
              value={state.code}
              maxLength={64}
              onChange={(e) => set({ code: e.target.value })}
            />
          </LabeledField>
          <LabeledField label={t("field.label")} htmlFor="bh-unit-label">
            <input
              id="bh-unit-label"
              value={state.label}
              maxLength={128}
              onChange={(e) => set({ label: e.target.value })}
            />
          </LabeledField>
        </div>
      </Section>

      <Section title={t("units.form.geometry")}>
        <div className="row" style={{ alignItems: "flex-start" }}>
          {(
            [
              ["rooms", "field.rooms"],
              ["bathrooms", "field.bathrooms"],
              ["floor_number", "field.floorNumber"],
            ] as const
          ).map(([field, label]) => (
            <LabeledField key={field} label={t(label)} htmlFor={`bh-unit-${field}`}>
              <input
                id={`bh-unit-${field}`}
                value={state[field]}
                inputMode="numeric"
                onChange={(e) => setField(field, e.target.value)}
              />
            </LabeledField>
          ))}
          {(
            [
              ["total_area", "field.totalArea"],
              ["living_area", "field.livingArea"],
              ["kitchen_area", "field.kitchenArea"],
              ["balcony_area", "field.balconyArea"],
              ["ceiling_height", "field.ceilingHeight"],
            ] as const
          ).map(([field, label]) => (
            <LabeledField key={field} label={t(label)} htmlFor={`bh-unit-${field}`}>
              <input
                id={`bh-unit-${field}`}
                value={state[field]}
                inputMode="decimal"
                onChange={(e) => setField(field, e.target.value)}
              />
            </LabeledField>
          ))}
        </div>
      </Section>

      <Section title={t("units.form.attributes")}>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <LabeledField label={t("field.orientation")} htmlFor="bh-unit-orientation">
            <input
              id="bh-unit-orientation"
              value={state.orientation}
              maxLength={32}
              onChange={(e) => set({ orientation: e.target.value })}
            />
          </LabeledField>
          <LabeledField label={t("field.view")} htmlFor="bh-unit-view">
            <input
              id="bh-unit-view"
              value={state.view}
              maxLength={64}
              onChange={(e) => set({ view: e.target.value })}
            />
          </LabeledField>
          <LabeledField label={t("field.position")} htmlFor="bh-unit-position">
            <input
              id="bh-unit-position"
              value={state.position}
              inputMode="numeric"
              onChange={(e) => set({ position: e.target.value })}
            />
          </LabeledField>
          <LabeledField label={t("field.sortOrder")} htmlFor="bh-unit-sort">
            <input
              id="bh-unit-sort"
              value={state.sort_order}
              inputMode="numeric"
              onChange={(e) => set({ sort_order: e.target.value })}
            />
          </LabeledField>
          <LabeledField label={t("field.isActive")} htmlFor="bh-unit-active">
            <select
              id="bh-unit-active"
              value={state.is_active ? "1" : "0"}
              onChange={(e) => set({ is_active: e.target.value === "1" })}
            >
              <option value="1">{t("common.yes")}</option>
              <option value="0">{t("common.no")}</option>
            </select>
          </LabeledField>
        </div>
      </Section>

      <Section title={t("units.form.pricing")}>
        {mode === "edit" ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("units.form.pricingCreateOnly")}
          </p>
        ) : (
          <div className="row" style={{ alignItems: "flex-start" }}>
            <LabeledField label={t("field.currency")} htmlFor="bh-unit-currency">
              <input
                id="bh-unit-currency"
                value={state.currency}
                maxLength={3}
                onChange={(e) => set({ currency: e.target.value })}
              />
            </LabeledField>
            <LabeledField label={t("field.pricePerM2")} htmlFor="bh-unit-ppm">
              <input
                id="bh-unit-ppm"
                value={state.price_per_m2}
                inputMode="decimal"
                onChange={(e) => set({ price_per_m2: e.target.value })}
              />
            </LabeledField>
            <LabeledField label={t("field.basePrice")} htmlFor="bh-unit-base">
              <input
                id="bh-unit-base"
                value={state.base_price}
                inputMode="decimal"
                onChange={(e) => set({ base_price: e.target.value })}
              />
            </LabeledField>
            <LabeledField label={t("field.discountValue")} htmlFor="bh-unit-discount">
              <input
                id="bh-unit-discount"
                value={state.discount_percent}
                inputMode="decimal"
                onChange={(e) => set({ discount_percent: e.target.value })}
              />
            </LabeledField>
          </div>
        )}
      </Section>

      <div className="row">
        <button type="submit" disabled={busy}>
          {busy ? t("common.saving") : t("common.save")}
        </button>
        <button type="button" onClick={onCancel} disabled={busy}>
          {t("common.cancel")}
        </button>
      </div>
    </form>
  );
}

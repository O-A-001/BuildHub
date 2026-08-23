"use client";

// Формаи ягонаи сохтан/таҳрири воҳид.
//
// Майдонҳо ба ҳафт бахш ҷудо шудаанд: маълумоти асосӣ, иерархия, масоҳат ва
// ҳуҷраҳо, хусусиятҳо, фурӯш ва дастрасӣ, нархгузорӣ, қайдҳо.
//
// Ҳангоми ТАҲРИР майдонҳои пул дар backend read-only мешаванд (Phase 2C),
// бинобар ин форма онҳоро ғайрифаъол нишон медиҳад ва ба саҳифаи «Тағйири
// нарх» истинод мекунад. `pricing_area_type` дар `UnitWriteSerializer` мемонад,
// бинобар ин он ҳам ҳангоми таҳрир тағйирёбанда аст.
//
// Ҳамаи қиматҳои Decimal ҳамчун САТР нигоҳ дошта мешаванд — ҳеҷ `parseFloat`.
// Тафтиши маҳаллӣ танҳо барои UX аст; манбаи ҳақиқат ҳамеша backend мемонад.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type {
  DiscountType,
  FinishingType,
  PricingAreaType,
  Unit,
  UnitCondition,
  UnitCreateInput,
  ViewType,
} from "@buildhub/types";
import {
  DISCOUNT_TYPES,
  FINISHING_TYPES,
  PRICING_AREA_TYPES,
  UNIT_CONDITIONS,
  VIEW_TYPES,
} from "@buildhub/types";
import { compareDecimal, normalizeDecimalInput, normalizeIntegerInput } from "./decimal";
import { useHierarchy } from "./useHierarchy";
import { useUnitLocale } from "./unitI18n";
import { useInventoryStyles } from "../coreStyles";
import { LabeledField, Section } from "./ui";

interface FormState {
  // --- маълумоти асосӣ ---
  number: string;
  code: string;
  label: string;
  internal_code: string;
  cadastral_number: string;
  external_reference: string;
  unit_type: string;
  // --- иерархия ---
  project: string;
  building: string;
  block: string;
  entrance: string;
  floor: string;
  floor_number: string;
  position: string;
  sort_order: string;
  // --- ҳуҷраҳо ва масоҳат ---
  rooms: string;
  bedrooms: string;
  bathrooms: string;
  balconies_count: string;
  total_area: string;
  living_area: string;
  kitchen_area: string;
  balcony_area: string;
  terrace_area: string;
  commercial_area: string;
  weighted_area: string;
  land_area: string;
  ceiling_height: string;
  // --- хусусиятҳо ---
  finishing_type: string;
  condition: string;
  view_type: string;
  orientation: string;
  view: string;
  is_furnished: boolean;
  is_corner: boolean;
  is_duplex: boolean;
  is_accessible: boolean;
  is_active: boolean;
  // --- фурӯш ва дастрасӣ ---
  availability_date: string;
  reservation_expires_at: string;
  is_featured: boolean;
  is_public: boolean;
  // --- нархгузорӣ ---
  currency: string;
  pricing_area_type: string;
  price_per_m2: string;
  base_price: string;
  discount_type: string;
  discount_value: string;
  // --- қайдҳо ---
  sales_note: string;
  price_note: string;
}

const EMPTY: FormState = {
  number: "",
  code: "",
  label: "",
  internal_code: "",
  cadastral_number: "",
  external_reference: "",
  unit_type: "",
  project: "",
  building: "",
  block: "",
  entrance: "",
  floor: "",
  floor_number: "",
  position: "",
  sort_order: "",
  rooms: "",
  bedrooms: "",
  bathrooms: "",
  balconies_count: "",
  total_area: "",
  living_area: "",
  kitchen_area: "",
  balcony_area: "",
  terrace_area: "",
  commercial_area: "",
  weighted_area: "",
  land_area: "",
  ceiling_height: "",
  finishing_type: "",
  condition: "",
  view_type: "",
  orientation: "",
  view: "",
  is_furnished: false,
  is_corner: false,
  is_duplex: false,
  is_accessible: false,
  is_active: true,
  availability_date: "",
  reservation_expires_at: "",
  is_featured: false,
  is_public: false,
  currency: "TJS",
  pricing_area_type: "total",
  price_per_m2: "",
  base_price: "",
  discount_type: "",
  discount_value: "",
  sales_note: "",
  price_note: "",
};

/** Майдонҳои бутун — ҳамааш ихтиёрӣ ба ҷуз `floor_number` (метавонад `null` шавад). */
const INTEGER_FIELDS = [
  "rooms",
  "bedrooms",
  "bathrooms",
  "balconies_count",
  "floor_number",
  "position",
  "sort_order",
] as const;

/** Майдонҳои масоҳат/геометрия — ҳамеша ҳамчун сатр мераванд. */
const AREA_FIELDS = [
  "total_area",
  "living_area",
  "kitchen_area",
  "balcony_area",
  "terrace_area",
  "commercial_area",
  "weighted_area",
  "land_area",
  "ceiling_height",
] as const;

/** Майдонҳои пул — танҳо ҳангоми СОХТАН фиристода мешаванд. */
const PRICE_FIELDS = ["price_per_m2", "base_price", "discount_value"] as const;

type IntegerField = (typeof INTEGER_FIELDS)[number];
type AreaField = (typeof AREA_FIELDS)[number];
type PriceField = (typeof PRICE_FIELDS)[number];
type NumericField = IntegerField | AreaField | PriceField;

type StringField = {
  [K in keyof FormState]: FormState[K] extends string ? K : never;
}[keyof FormState];
type BooleanField = {
  [K in keyof FormState]: FormState[K] extends boolean ? K : never;
}[keyof FormState];

const FIELD_LABELS: Record<NumericField, string> = {
  rooms: "field.rooms",
  bedrooms: "field.bedrooms",
  bathrooms: "field.bathrooms",
  balconies_count: "field.balconies",
  floor_number: "field.floorNumber",
  position: "field.position",
  sort_order: "field.sortOrder",
  total_area: "field.totalArea",
  living_area: "field.livingArea",
  kitchen_area: "field.kitchenArea",
  balcony_area: "field.balconyArea",
  terrace_area: "field.terraceArea",
  commercial_area: "field.commercialArea",
  weighted_area: "field.weightedArea",
  land_area: "field.landArea",
  ceiling_height: "field.ceilingHeight",
  price_per_m2: "field.pricePerM2",
  base_price: "field.basePrice",
  discount_value: "field.discountValue",
};

function text(value: string | number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}

/** ISO -> қимати `<input type="date">` (танҳо сана, бе минтақаи вақт). */
function toDateInput(value: string | null): string {
  if (!value) return "";
  return value.slice(0, 10);
}

/** ISO -> қимати `<input type="datetime-local">` дар вақти МАҲАЛЛИИ браузер. */
function toDateTimeInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** Қимати `datetime-local` -> ISO. `null` = холӣ, `undefined` = сана нодуруст. */
function fromDateTimeInput(value: string): string | null | undefined {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

function fromUnit(unit: Unit): FormState {
  return {
    number: unit.number,
    code: text(unit.code),
    label: text(unit.label),
    internal_code: text(unit.internal_code),
    cadastral_number: text(unit.cadastral_number),
    external_reference: text(unit.external_reference),
    unit_type: unit.unit_type ?? "",
    project: unit.project,
    building: unit.building,
    block: unit.block ?? "",
    entrance: unit.entrance ?? "",
    floor: unit.floor ?? "",
    floor_number: text(unit.floor_number),
    position: text(unit.position),
    sort_order: text(unit.sort_order),
    rooms: text(unit.rooms),
    bedrooms: text(unit.bedrooms),
    bathrooms: text(unit.bathrooms),
    balconies_count: text(unit.balconies_count),
    total_area: text(unit.total_area),
    living_area: text(unit.living_area),
    kitchen_area: text(unit.kitchen_area),
    balcony_area: text(unit.balcony_area),
    terrace_area: text(unit.terrace_area),
    commercial_area: text(unit.commercial_area),
    weighted_area: text(unit.weighted_area),
    land_area: text(unit.land_area),
    ceiling_height: text(unit.ceiling_height),
    finishing_type: text(unit.finishing_type),
    condition: text(unit.condition),
    view_type: text(unit.view_type),
    orientation: text(unit.orientation),
    view: text(unit.view),
    is_furnished: unit.is_furnished,
    is_corner: unit.is_corner,
    is_duplex: unit.is_duplex,
    is_accessible: unit.is_accessible,
    is_active: unit.is_active,
    availability_date: toDateInput(unit.availability_date),
    reservation_expires_at: toDateTimeInput(unit.reservation_expires_at),
    is_featured: unit.is_featured,
    is_public: unit.is_public,
    currency: unit.currency,
    pricing_area_type: unit.pricing_area_type,
    price_per_m2: text(unit.price_per_m2),
    base_price: text(unit.base_price),
    discount_type: text(unit.discount_type),
    discount_value: text(unit.discount_value),
    sales_note: text(unit.sales_note),
    price_note: text(unit.price_note),
  };
}

export interface UnitFormProps {
  mode: "create" | "edit";
  initial?: Unit;
  busy: boolean;
  onSubmit: (body: UnitCreateInput) => void;
  onInvalid: (message: string) => void;
  onCancel: () => void;
}

export function UnitForm({ mode, initial, busy, onSubmit, onInvalid, onCancel }: UnitFormProps) {
  const { t } = useUnitLocale();
  useInventoryStyles();
  const [state, setState] = useState<FormState>(() => (initial ? fromUnit(initial) : EMPTY));

  // Markup-и server пеш аз hydration ҳам намоён аст, вале ҳанӯз ягон
  // event handler надорад. Бе аломати ошкор автоматика метавонад тугмаро пеш
  // аз пайвастшавии React пахш кунад ва пахш беэътибор монад. `useEffect`
  // танҳо баъди hydration иҷро мешавад, бинобар ин ин атрибут онро нишон медиҳад.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const hierarchy = useHierarchy(state.project, state.building);
  const isEdit = mode === "edit";

  const set = (patch: Partial<FormState>) => setState((prev) => ({ ...prev, ...patch }));

  const setText = (field: StringField, value: string) =>
    setState((prev) => {
      const next: FormState = { ...prev };
      next[field] = value;
      return next;
    });

  const setFlag = (field: BooleanField, value: boolean) =>
    setState((prev) => {
      const next: FormState = { ...prev };
      next[field] = value;
      return next;
    });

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

  /** `Хато — ном: қоида` — ҳамааш аз луғат. */
  const rule = (field: NumericField, ruleKey: string) =>
    `${t(FIELD_LABELS[field])}: ${t(ruleKey)}`;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    // Муҳофизат аз пешниҳоди дукарата.
    if (busy) return;

    const body: UnitCreateInput = {
      project: state.project,
      building: state.building,
      number: state.number.trim(),
      block: state.block === "" ? null : state.block,
      entrance: state.entrance === "" ? null : state.entrance,
      floor: state.floor === "" ? null : state.floor,
      unit_type: state.unit_type === "" ? null : state.unit_type,
      code: state.code.trim(),
      label: state.label.trim(),
      internal_code: state.internal_code.trim(),
      cadastral_number: state.cadastral_number.trim(),
      external_reference: state.external_reference.trim(),
      orientation: state.orientation.trim(),
      view: state.view.trim(),
      finishing_type: state.finishing_type as FinishingType | "",
      condition: state.condition as UnitCondition | "",
      view_type: state.view_type as ViewType | "",
      is_furnished: state.is_furnished,
      is_corner: state.is_corner,
      is_duplex: state.is_duplex,
      is_accessible: state.is_accessible,
      is_featured: state.is_featured,
      is_public: state.is_public,
      is_active: state.is_active,
      sales_note: state.sales_note.trim(),
      price_note: state.price_note.trim(),
      pricing_area_type: state.pricing_area_type as PricingAreaType,
      availability_date: state.availability_date.trim() === "" ? null : state.availability_date,
    };

    // --- ададҳои бутун ---
    for (const field of INTEGER_FIELDS) {
      const parsed = normalizeIntegerInput(state[field]);
      if (parsed === undefined) {
        onInvalid(`${t("error.validation_error")} — ${t(FIELD_LABELS[field])}`);
        return;
      }
      if (parsed !== null && parsed < 0) {
        onInvalid(rule(field, "units.form.error.negative"));
        return;
      }
      if (field === "floor_number") body.floor_number = parsed;
      else if (parsed !== null) body[field] = parsed;
    }

    // --- масоҳат ва геометрия ---
    const areas: Partial<Record<AreaField, string | null>> = {};
    for (const field of AREA_FIELDS) {
      const parsed = normalizeDecimalInput(state[field]);
      if (parsed === undefined) {
        onInvalid(`${t("error.validation_error")} — ${t(FIELD_LABELS[field])}`);
        return;
      }
      if (parsed !== null && (compareDecimal(parsed, "0") ?? 0) < 0) {
        onInvalid(rule(field, "units.form.error.negative"));
        return;
      }
      areas[field] = parsed;
      body[field] = parsed;
    }

    const total = areas.total_area ?? null;
    if (total !== null) {
      for (const field of ["living_area", "kitchen_area"] as const) {
        const value = areas[field];
        if (value !== null && value !== undefined && (compareDecimal(value, total) ?? 0) > 0) {
          onInvalid(rule(field, "units.form.error.areaTooLarge"));
          return;
        }
      }
      const living = areas.living_area ?? "0";
      const kitchen = areas.kitchen_area ?? "0";
      // Ҷамъи «зист + ошхона» бе float — тавассути муқоисаи Decimal.
      const sum = addDecimal(living, kitchen);
      if (sum !== null && (compareDecimal(sum, total) ?? 0) > 0) {
        onInvalid(`${t("field.livingArea")}: ${t("units.form.error.areaSum")}`);
        return;
      }
    }

    // --- ҳуҷраҳо ---
    if (
      body.bedrooms !== undefined &&
      body.rooms !== undefined &&
      body.bedrooms > body.rooms
    ) {
      onInvalid(rule("bedrooms", "units.form.error.bedrooms"));
      return;
    }

    // --- мӯҳлати захира ---
    const reservation = fromDateTimeInput(state.reservation_expires_at);
    if (reservation === undefined) {
      onInvalid(`${t("error.validation_error")} — ${t("field.reservationExpiresAt")}`);
      return;
    }
    if (reservation !== null && new Date(reservation).getTime() <= Date.now()) {
      onInvalid(`${t("field.reservationExpiresAt")}: ${t("units.form.error.reservationPast")}`);
      return;
    }
    body.reservation_expires_at = reservation;

    // --- нарх: танҳо ҳангоми сохтан ---
    if (!isEdit) {
      for (const field of PRICE_FIELDS) {
        const parsed = normalizeDecimalInput(state[field]);
        if (parsed === undefined) {
          onInvalid(`${t("error.validation_error")} — ${t(FIELD_LABELS[field])}`);
          return;
        }
        if (parsed !== null && (compareDecimal(parsed, "0") ?? 0) < 0) {
          onInvalid(rule(field, "units.form.error.negative"));
          return;
        }
        if (field === "discount_value") {
          if (parsed !== null) body.discount_value = parsed;
        } else {
          body[field] = parsed;
        }
      }
      body.currency = state.currency.trim().toUpperCase();
      if (state.discount_type !== "") body.discount_type = state.discount_type as DiscountType;
    }

    onSubmit(body);
  };

  // --- ёварони render -------------------------------------------------------

  const textField = (field: StringField, labelKey: string, maxLength: number, required = false) => (
    <LabeledField
      key={field}
      label={required ? `${t(labelKey)} *` : t(labelKey)}
      htmlFor={`bh-unit-${field}`}
    >
      <input
        id={`bh-unit-${field}`}
        value={state[field]}
        required={required}
        maxLength={maxLength}
        onChange={(event) => setText(field, event.target.value)}
      />
    </LabeledField>
  );

  const numericField = (field: NumericField, integer: boolean, disabled = false) => (
    <LabeledField
      key={field}
      label={t(FIELD_LABELS[field])}
      htmlFor={`bh-unit-${field}`}
      hint={disabled ? t("units.form.pricingCreateOnly") : undefined}
    >
      <input
        id={`bh-unit-${field}`}
        value={state[field]}
        disabled={disabled}
        inputMode={integer ? "numeric" : "decimal"}
        onChange={(event) => setText(field, event.target.value)}
      />
    </LabeledField>
  );

  const flagField = (field: BooleanField, labelKey: string) => (
    <LabeledField key={field} label={t(labelKey)} htmlFor={`bh-unit-${field}`}>
      <select
        id={`bh-unit-${field}`}
        value={state[field] ? "1" : "0"}
        onChange={(event) => setFlag(field, event.target.value === "1")}
      >
        <option value="1">{t("common.yes")}</option>
        <option value="0">{t("common.no")}</option>
      </select>
    </LabeledField>
  );

  const enumField = (
    field: StringField,
    labelKey: string,
    options: readonly string[],
    prefix: string,
    emptyKey = "common.none",
    disabled = false
  ) => (
    <LabeledField key={field} label={t(labelKey)} htmlFor={`bh-unit-${field}`}>
      <select
        id={`bh-unit-${field}`}
        value={state[field]}
        disabled={disabled}
        onChange={(event) => setText(field, event.target.value)}
      >
        <option value="">{t(emptyKey)}</option>
        {options.map((item) => (
          <option key={item} value={item}>
            {t(`${prefix}.${item}`)}
          </option>
        ))}
      </select>
    </LabeledField>
  );

  return (
    <form
      className="stack"
      onSubmit={submit}
      // Форма ду шарт дорад: React пайваст шудааст ВА луғатҳои иерархия бор
      // шудаанд. Бе шарти дуюм `<select>` бо қимати ҳанӯз набуда дар options
      // холӣ render мешавад ва санҷиши маҳаллӣ фиристоданро манъ мекунад.
      data-hydrated={hydrated && hierarchy.ready ? "true" : "false"}
    >
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("units.form.requiredHint")}
      </p>

      <Section title={t("units.form.basics")}>
        <div className="bhinv-form-grid">
          {textField("number", "field.number", 32, true)}
          {textField("code", "field.code", 64)}
          {textField("label", "field.label", 128)}
          {textField("internal_code", "field.internalCode", 64)}
          {textField("cadastral_number", "field.cadastralNumber", 64)}
          {textField("external_reference", "field.externalReference", 128)}
          <LabeledField label={t("field.unitType")} htmlFor="bh-unit-unit_type">
            <select
              id="bh-unit-unit_type"
              value={state.unit_type}
              onChange={(event) => set({ unit_type: event.target.value })}
            >
              <option value="">{t("common.none")}</option>
              {hierarchy.unitTypes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </LabeledField>
        </div>
      </Section>

      <Section title={t("units.form.hierarchy")}>
        <div className="bhinv-form-grid">
          <LabeledField label={`${t("field.project")} *`} htmlFor="bh-unit-project">
            <select
              id="bh-unit-project"
              value={state.project}
              required
              onChange={(event) =>
                set({
                  project: event.target.value,
                  building: "",
                  block: "",
                  entrance: "",
                  floor: "",
                })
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
              onChange={(event) =>
                set({ building: event.target.value, block: "", entrance: "", floor: "" })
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
              onChange={(event) => set({ block: event.target.value, entrance: "", floor: "" })}
            >
              <option value="">{t("common.none")}</option>
              {hierarchy.blocks.map((item) => (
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
              onChange={(event) => set({ entrance: event.target.value, floor: "" })}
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
              onChange={(event) => set({ floor: event.target.value })}
            >
              <option value="">{t("common.none")}</option>
              {floors.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label || item.number}
                </option>
              ))}
            </select>
          </LabeledField>
          {numericField("floor_number", true)}
          {numericField("position", true)}
          {numericField("sort_order", true)}
        </div>
      </Section>

      <Section title={t("units.form.areasRooms")}>
        <div className="bhinv-form-grid">
          {numericField("rooms", true)}
          {numericField("bedrooms", true)}
          {numericField("bathrooms", true)}
          {numericField("balconies_count", true)}
          {AREA_FIELDS.map((field) => numericField(field, false))}
        </div>
      </Section>

      <Section title={t("units.form.attributes")}>
        <div className="bhinv-form-grid">
          {enumField("finishing_type", "field.finishingType", FINISHING_TYPES, "finishing")}
          {enumField("condition", "field.condition", UNIT_CONDITIONS, "condition")}
          {enumField("view_type", "field.viewType", VIEW_TYPES, "viewType")}
          {textField("orientation", "field.orientation", 32)}
          {textField("view", "field.view", 64)}
          {flagField("is_furnished", "field.isFurnished")}
          {flagField("is_corner", "field.isCorner")}
          {flagField("is_duplex", "field.isDuplex")}
          {flagField("is_accessible", "field.isAccessible")}
          {flagField("is_active", "field.isActive")}
        </div>
      </Section>

      <Section title={t("units.form.sales")}>
        <div className="bhinv-form-grid">
          <LabeledField label={t("field.availabilityDate")} htmlFor="bh-unit-availability_date">
            <input
              id="bh-unit-availability_date"
              type="date"
              value={state.availability_date}
              onChange={(event) => set({ availability_date: event.target.value })}
            />
          </LabeledField>
          <LabeledField
            label={t("field.reservationExpiresAt")}
            htmlFor="bh-unit-reservation_expires_at"
          >
            <input
              id="bh-unit-reservation_expires_at"
              type="datetime-local"
              value={state.reservation_expires_at}
              onChange={(event) => set({ reservation_expires_at: event.target.value })}
            />
          </LabeledField>
          {flagField("is_featured", "field.isFeatured")}
          {flagField("is_public", "field.isPublic")}
        </div>
      </Section>

      <Section title={t("units.form.pricing")}>
        {isEdit && initial ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("units.form.pricingCreateOnly")}{" "}
            <Link href={`/units/${initial.id}/pricing`}>{t("units.detail.openPricing")}</Link>
          </p>
        ) : null}
        <div className="bhinv-form-grid">
          <LabeledField
            label={t("field.currency")}
            htmlFor="bh-unit-currency"
            hint={isEdit ? t("units.form.pricingCreateOnly") : undefined}
          >
            <input
              id="bh-unit-currency"
              value={state.currency}
              disabled={isEdit}
              maxLength={3}
              onChange={(event) => set({ currency: event.target.value })}
            />
          </LabeledField>
          {enumField(
            "pricing_area_type",
            "field.pricingAreaType",
            PRICING_AREA_TYPES,
            "pricingArea",
            "common.select"
          )}
          {numericField("price_per_m2", false, isEdit)}
          {numericField("base_price", false, isEdit)}
          {enumField(
            "discount_type",
            "field.discountType",
            DISCOUNT_TYPES,
            "discount",
            "common.none",
            isEdit
          )}
          {numericField("discount_value", false, isEdit)}
        </div>
      </Section>

      <Section title={t("units.form.notes")}>
        <div className="bhinv-form-grid">
          <LabeledField label={t("field.salesNote")} htmlFor="bh-unit-sales_note">
            <textarea
              id="bh-unit-sales_note"
              rows={3}
              value={state.sales_note}
              onChange={(event) => set({ sales_note: event.target.value })}
            />
          </LabeledField>
          <LabeledField label={t("field.priceNote")} htmlFor="bh-unit-price_note">
            <textarea
              id="bh-unit-price_note"
              rows={3}
              value={state.price_note}
              onChange={(event) => set({ price_note: event.target.value })}
            />
          </LabeledField>
        </div>
      </Section>

      <div className="row" style={{ gap: 8 }}>
        <button type="submit" className="bh-btn" data-variant="primary" disabled={busy}>
          {busy ? t("common.saving") : t("common.save")}
        </button>
        <button type="button" className="bh-btn" data-variant="secondary" onClick={onCancel} disabled={busy}>
          {t("common.cancel")}
        </button>
      </div>
    </form>
  );
}

/**
 * Ҷамъи ду сатри Decimal бе `parseFloat` — тавассути ҷамъи қисмҳои бутун ва
 * касрӣ дар `BigInt` (то 6 рақами касрӣ, ки барои масоҳат зиёда аз кофист).
 */
function addDecimal(left: string, right: string): string | null {
  const scale = 6;
  const toScaled = (value: string): bigint | null => {
    const match = /^\s*([+-])?(\d*)(?:[.,](\d+))?\s*$/.exec(value);
    if (!match) return null;
    const integer = match[2] ?? "";
    const fraction = match[3] ?? "";
    if (integer === "" && fraction === "") return null;
    const padded = fraction.slice(0, scale).padEnd(scale, "0");
    const magnitude = BigInt(`${integer === "" ? "0" : integer}${padded}`);
    return match[1] === "-" ? -magnitude : magnitude;
  };
  const a = toScaled(left);
  const b = toScaled(right);
  if (a === null || b === null) return null;
  const sum = a + b;
  const negative = sum < 0n;
  const magnitude = negative ? -sum : sum;
  const power = 10n ** BigInt(scale);
  const whole = magnitude / power;
  const rest = (magnitude % power).toString().padStart(scale, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${rest}`;
}

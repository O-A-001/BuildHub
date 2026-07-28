"use client";

// Формаи ягонаи сохтан ва таҳрири lead.
//
// *** ЧАРО МАЙДОНИ `status` ИН ҶО НЕСТ ***
// Ин камбудӣ нест, балки қарордоди backend: `LeadWriteSerializer` майдони
// `status`-ро УМУМАН надорад. Ҳолат танҳо аз action-ҳои алоҳида мегузарад
// (`change-status`, `assign`, `convert`, `reopen`), ва маҳз он ҷо таърих, аудит
// ва матритсаи гузариш кор мекунанд. Форма ҳолати ҷориро танҳо НИШОН медиҳад ва
// дар матни ёрирасон сабабро мегӯяд.
//
// Санҷиши доираҳо (`min <= max`) ҳам маҳаллӣ ва ҳам дар сервер аст. Нусхаи
// маҳаллӣ манбаи ҳақиқат НЕСТ — он танҳо барои он ҳаст, ки корбар пеш аз
// рафтуомади шабака хаторо бубинад; қарори ниҳоӣ ҳамеша аз они сервер.

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "@buildhub/auth";
import type { ContactRef, LeadDetail, LeadPatchBody, LeadWriteBody, UUID } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmField,
  CrmForm,
  CrmFormError,
  CrmFormSection,
  CrmReferencePicker,
  CrmSelect,
  CrmStatusBadge,
  CrmVersionConflictDialog,
  controlStyle,
  crmColors,
  loadCompanyUsers,
  loadProjects,
  loadUnitTypes,
  useCrmDictionaries,
  useCrmError,
  useCrmMutation,
  useFieldIds,
  useFormState,
  useUnsavedGuard,
} from "../shared";
import { useContact } from "../contacts/hooks";
import { LeadContactPicker } from "./LeadContactPicker";

/**
 * Ҳолати матнии форма.
 *
 * `type`, на `interface`: `useFormState` index signature мехоҳад, ва TypeScript
 * онро танҳо ба alias-и типи объект медиҳад.
 */
type LeadFormValues = {
  contact: string;
  title: string;
  source: string;
  source_detail: string;
  campaign_reference: string;
  priority: string;
  temperature: string;
  team: string;
  estimated_budget_min: string;
  estimated_budget_max: string;
  currency: string;
  preferred_project: string;
  preferred_unit_type: string;
  preferred_rooms_min: string;
  preferred_rooms_max: string;
  preferred_area_min: string;
  preferred_area_max: string;
  preferred_price_min: string;
  preferred_price_max: string;
  preferred_floor_min: string;
  preferred_floor_max: string;
  preferred_location: string;
  preferred_features: string;
  purchase_timeline: string;
  financing_type: string;
  next_follow_up_at: string;
  score: string;
};

const EMPTY_VALUES: LeadFormValues = {
  contact: "",
  title: "",
  source: "",
  source_detail: "",
  campaign_reference: "",
  priority: "",
  temperature: "",
  team: "",
  estimated_budget_min: "",
  estimated_budget_max: "",
  currency: "",
  preferred_project: "",
  preferred_unit_type: "",
  preferred_rooms_min: "",
  preferred_rooms_max: "",
  preferred_area_min: "",
  preferred_area_max: "",
  preferred_price_min: "",
  preferred_price_max: "",
  preferred_floor_min: "",
  preferred_floor_max: "",
  preferred_location: "",
  preferred_features: "",
  purchase_timeline: "",
  financing_type: "",
  next_follow_up_at: "",
  score: "",
};

/**
 * `preferred_features`-и хом -> рӯйхати матнӣ.
 *
 * Backend он ҷо `JSONField`-и озод дорад, бинобар ин ҳар қимат имконпазир аст.
 * Функсия СОФ аст ва содир мешавад, то тест онро бе render санҷад.
 */
export function leadFeatureTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === "string" && item.trim() !== "");
}

function isoToLocalInput(value: string | null): string {
  if (value === null || value === "") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => `${part}`.padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function localInputToIso(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  return trimmed.length === 16 ? `${trimmed}:00` : trimmed;
}

/** Сатр -> `DecimalString` ё `null`; қимати нодуруст ба сервер намеравад. */
function decimalOrNull(raw: string): string | null {
  const trimmed = raw.trim().replace(",", ".");
  if (trimmed === "") return null;
  return /^\d+(\.\d+)?$/.test(trimmed) ? trimmed : null;
}

/** Сатр -> адади бутун ё `null` (ошёна метавонад манфӣ бошад). */
function integerOrNull(raw: string, allowNegative = false): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const pattern = allowNegative ? /^-?\d+$/ : /^\d+$/;
  return pattern.test(trimmed) ? Number(trimmed) : null;
}

function valuesOf(lead: LeadDetail | null): LeadFormValues {
  if (lead === null) return EMPTY_VALUES;
  return {
    contact: lead.contact,
    title: lead.title,
    source: lead.source ?? "",
    source_detail: lead.source_detail,
    campaign_reference: lead.campaign_reference,
    priority: lead.priority,
    temperature: lead.temperature,
    team: lead.team ?? "",
    estimated_budget_min: lead.estimated_budget_min ?? "",
    estimated_budget_max: lead.estimated_budget_max ?? "",
    currency: lead.currency,
    preferred_project: lead.preferred_project ?? "",
    preferred_unit_type: lead.preferred_unit_type ?? "",
    preferred_rooms_min: lead.preferred_rooms_min === null ? "" : String(lead.preferred_rooms_min),
    preferred_rooms_max: lead.preferred_rooms_max === null ? "" : String(lead.preferred_rooms_max),
    preferred_area_min: lead.preferred_area_min ?? "",
    preferred_area_max: lead.preferred_area_max ?? "",
    preferred_price_min: lead.preferred_price_min ?? "",
    preferred_price_max: lead.preferred_price_max ?? "",
    preferred_floor_min: lead.preferred_floor_min === null ? "" : String(lead.preferred_floor_min),
    preferred_floor_max: lead.preferred_floor_max === null ? "" : String(lead.preferred_floor_max),
    preferred_location: lead.preferred_location,
    preferred_features: leadFeatureTags(lead.preferred_features).join(", "),
    purchase_timeline: lead.purchase_timeline,
    financing_type: lead.financing_type,
    next_follow_up_at: isoToLocalInput(lead.next_follow_up_at),
    score: String(lead.score),
  };
}

export interface LeadFormProps {
  lead: LeadDetail | null;
  /** Тамоси пешакӣ интихобшуда (масалан ҳангоми сохтан аз саҳифаи контакт). */
  initialContact?: ContactRef | null;
  onSaved: (saved: LeadDetail) => void;
  onCancel: () => void;
  onReload?: () => void;
}

export function LeadForm({ lead, initialContact, onSaved, onCancel, onReload }: LeadFormProps) {
  const { client } = useAuth();
  const { t } = useLocale();
  const dictionaries = useCrmDictionaries();
  const errors = useCrmError();
  const fieldId = useFieldIds();

  const editing = lead !== null;
  const initial = useMemo(() => {
    const base = valuesOf(lead);
    if (lead === null && initialContact !== undefined && initialContact !== null) {
      return { ...base, contact: initialContact.id };
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead?.id, lead?.row_version, initialContact?.id]);

  const { values, setValue, reset, dirty } = useFormState<LeadFormValues>(initial);
  // Номи тамоси интихобшуда. Танҳо `useState(initialContact?.display_name)`
  // КИФОЯ НЕСТ: саҳифаи `/crm/leads/new?contact=<id>` тамосро бо дархост
  // мегирад, ва дар render-и АВВАЛ `initialContact` ҳанӯз `null` аст. Аргументи
  // `useState` танҳо як бор кор мекунад, бинобар ин ном то охир холӣ мемонд ва
  // `LeadContactPicker` ба ҷои он UUID-и ХОМ-ро нишон медод. Барқарорсозӣ дар
  // ҳамон effect-и `reset(initial)` аст — ниг. поён.
  const [contactName, setContactName] = useState(initialContact?.display_name ?? "");

  /**
   * Номи тамоси АЛЛАКАЙ басташуда (реҷаи таҳрир).
   *
   * `LeadDetail` танҳо `contact`-и хом дорад — бе ин дархост корбар ба ҷои номи
   * муштарӣ UUID-и хом медид. Дар реҷаи сохтан ном аллакай аз худи интихоб
   * маълум аст, бинобар ин дархост умуман намеравад.
   */
  const linkedContact = useContact(editing && values.contact !== "" ? values.contact : null);
  const contactLabel =
    contactName !== "" ? contactName : (linkedContact.data?.display_name ?? "");
  const [submitted, setSubmitted] = useState(false);
  const [showConflict, setShowConflict] = useState(false);
  const { confirmLeave } = useUnsavedGuard(dirty);

  useEffect(() => {
    reset(initial);
    // Ном ҲАМРОҲИ қиматҳо аз нав гузошта мешавад. Ду сабаб:
    //   1. тамоси пешакӣ дертар аз render-и аввал меояд (дархости `?contact=`)
    //      — маҳз ин ҷо ном ба ҷои UUID-и хом пайдо мешавад;
    //   2. агар форма ба объекти ДИГАР reset шавад, номи интихоби пешина
    //      набояд боқӣ монад, вагарна корбар номи як тамос ва ID-и тамоси
    //      дигарро дар як ҷо медид.
    setContactName(initialContact?.display_name ?? "");
    setSubmitted(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const save = useCrmMutation<[LeadWriteBody | LeadPatchBody], LeadDetail>(
    (body) =>
      editing
        ? client.crm.leads.update(lead.id, body, lead.row_version)
        : client.crm.leads.create(body as LeadWriteBody),
    {
      onSuccess: (saved) => {
        reset(valuesOf(saved));
        onSaved(saved);
      },
      onStale: () => setShowConflict(true),
    }
  );

  const serverFields = errors.fieldErrors(save.error);

  const validate = useCallback((): Record<string, string> => {
    const result: Record<string, string> = {};
    if (values.contact.trim() === "") result.contact = t("crm.leads.error.contactRequired");

    const pairs: ReadonlyArray<readonly [keyof LeadFormValues, keyof LeadFormValues]> = [
      ["estimated_budget_min", "estimated_budget_max"],
      ["preferred_area_min", "preferred_area_max"],
      ["preferred_price_min", "preferred_price_max"],
      ["preferred_rooms_min", "preferred_rooms_max"],
      ["preferred_floor_min", "preferred_floor_max"],
    ];
    for (const [low, high] of pairs) {
      const lowValue = Number(values[low].trim().replace(",", "."));
      const highValue = Number(values[high].trim().replace(",", "."));
      if (values[low].trim() === "" || values[high].trim() === "") continue;
      if (Number.isFinite(lowValue) && Number.isFinite(highValue) && lowValue > highValue) {
        result[high] = t("crm.leads.error.rangeInvalid");
      }
    }

    const score = values.score.trim();
    if (score !== "" && (!/^\d+$/.test(score) || Number(score) > 100)) {
      result.score = t("crm.leads.error.scoreRange");
    }
    const currency = values.currency.trim();
    if (currency !== "" && currency.length !== 3) {
      result.currency = t("crm.leads.error.currencyLength");
    }
    return result;
  }, [t, values]);

  // Хатоҳо танҳо БАЪДИ аввалин кӯшиши нигоҳ доштан намоён мешаванд: то он вақт
  // форма ҳанӯз пур карда мешавад ва огоҳии барвақтӣ халал мерасонад.
  const localErrors = useMemo(() => (submitted ? validate() : {}), [submitted, validate]);

  const fieldError = (name: string): string | undefined => localErrors[name] ?? serverFields[name];
  const errorCount = Object.keys({ ...localErrors, ...serverFields }).length;

  const buildBody = (): LeadWriteBody => {
    const features = values.preferred_features
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item !== "");

    const body: LeadWriteBody = {
      contact: values.contact.trim(),
      title: values.title.trim(),
      source: values.source === "" ? null : values.source,
      source_detail: values.source_detail.trim(),
      campaign_reference: values.campaign_reference.trim(),
      team: values.team === "" ? null : values.team,
      estimated_budget_min: decimalOrNull(values.estimated_budget_min),
      estimated_budget_max: decimalOrNull(values.estimated_budget_max),
      preferred_project: values.preferred_project === "" ? null : values.preferred_project,
      preferred_unit_type: values.preferred_unit_type === "" ? null : values.preferred_unit_type,
      preferred_rooms_min: integerOrNull(values.preferred_rooms_min),
      preferred_rooms_max: integerOrNull(values.preferred_rooms_max),
      preferred_area_min: decimalOrNull(values.preferred_area_min),
      preferred_area_max: decimalOrNull(values.preferred_area_max),
      preferred_price_min: decimalOrNull(values.preferred_price_min),
      preferred_price_max: decimalOrNull(values.preferred_price_max),
      preferred_floor_min: integerOrNull(values.preferred_floor_min, true),
      preferred_floor_max: integerOrNull(values.preferred_floor_max, true),
      preferred_location: values.preferred_location.trim(),
      preferred_features: features,
      next_follow_up_at: localInputToIso(values.next_follow_up_at),
    };

    // Enum-и холӣ фиристода намешавад: сатри холӣ қимати нодурусти `ChoiceField`
    // аст ва сервер онро бо 400 рад мекунад, ҳол он ки корбар ҳамагӣ чизе
    // интихоб накардааст.
    if (values.priority !== "") body.priority = values.priority;
    if (values.temperature !== "") body.temperature = values.temperature;
    if (values.purchase_timeline !== "") body.purchase_timeline = values.purchase_timeline;
    if (values.financing_type !== "") body.financing_type = values.financing_type;
    if (values.currency.trim() !== "") body.currency = values.currency.trim().toUpperCase();
    const score = integerOrNull(values.score);
    if (score !== null) body.score = score;

    return body;
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    // Санҷиш маҳз ин ҷо ТАКРОР иҷро мешавад: `localErrors` то ин лаҳза холӣ аст
    // (`submitted === false`), ва такя ба он маънои фиристодани маълумоти
    // ошкоро нодуруст дар клики АВВАЛ мебуд.
    if (Object.keys(validate()).length > 0) return;
    void save.mutate(buildBody());
  };

  const cancel = () => {
    if (!confirmLeave()) return;
    onCancel();
  };

  const text = (
    name: keyof LeadFormValues,
    label: string,
    options: { hint?: string; type?: string; wide?: boolean; inputMode?: "numeric" | "decimal" } = {}
  ) => {
    const id = fieldId(String(name));
    return (
      <CrmField
        label={label}
        htmlFor={id}
        hint={options.hint}
        error={fieldError(String(name))}
        wide={options.wide}
      >
        {({ describedBy, invalid, required: needed }) => (
          <input
            id={id}
            data-testid={`crm-lead-${String(name)}`}
            type={options.type ?? "text"}
            inputMode={options.inputMode}
            className="crm-focusable"
            value={values[name]}
            disabled={save.loading}
            aria-describedby={describedBy}
            aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
            onChange={(event) => setValue(name, event.target.value)}
            style={controlStyle(invalid)}
          />
        )}
      </CrmField>
    );
  };

  const select = (
    name: keyof LeadFormValues,
    label: string,
    options: readonly { value: string; label: string }[],
    hint?: string
  ) => {
    const id = fieldId(String(name));
    return (
      <CrmField label={label} htmlFor={id} hint={hint} error={fieldError(String(name))}>
        {({ describedBy, invalid, required: needed }) => (
          <CrmSelect
            id={id}
            testId={`crm-lead-${String(name)}`}
            value={values[name]}
            options={options}
            onChange={(next) => setValue(name, next)}
            placeholder={t("crm.contacts.ref.none")}
            disabled={save.loading}
            describedBy={describedBy}
            invalid={invalid}
            required={needed}
          />
        )}
      </CrmField>
    );
  };

  // Луғатҳои сатрӣ ID медиҳанд (FK), enum-ҳо код — ҳарду аз ҳамон hook.
  const sourceOptions = dictionaries.data.leadSources
    .filter((row) => row.is_active)
    .map((row) => ({ value: row.id, label: row.name }));
  const teamOptions = dictionaries.data.salesTeams
    .filter((row) => row.is_active)
    .map((row) => ({ value: row.id, label: row.name }));

  return (
    <CrmForm className="stack" style={{ gap: 16 }} onSubmit={submit}>
      <CrmFormError
        message={errors.message(save.error)}
        requestId={errors.requestId(save.error)}
        fieldCount={errorCount}
      />

      <CrmFormSection title={t("crm.leads.section.contact")} description={t("crm.leads.help.contact")}>
        <LeadContactPicker
          value={values.contact}
          valueLabel={contactLabel}
          disabled={save.loading || editing}
          error={fieldError("contact")}
          onChange={(id: UUID, displayName: string) => {
            setValue("contact", id);
            setContactName(displayName);
          }}
        />
      </CrmFormSection>

      <CrmFormSection title={t("crm.leads.section.source")}>
        {text("title", t("crm.leads.field.title"), { hint: t("crm.leads.help.title"), wide: true })}
        {select("source", t("crm.leads.field.source"), sourceOptions)}
        {text("source_detail", t("crm.leads.field.sourceDetail"))}
        {text("campaign_reference", t("crm.leads.field.campaignReference"))}
        {editing ? (
          <div className="stack" style={{ gap: 4, flex: "1 1 220px" }}>
            <span style={{ fontSize: 12, color: crmColors.textMuted }}>
              {t("crm.leads.field.status")}
            </span>
            <CrmStatusBadge
              code={lead.status}
              label={dictionaries.label("LeadStatus", lead.status)}
              title={t("crm.leads.help.status")}
            />
            <span style={{ fontSize: 11, color: crmColors.textMuted }}>
              {t("crm.leads.help.status")}
            </span>
          </div>
        ) : null}
      </CrmFormSection>

      <CrmFormSection title={t("crm.leads.section.budget")}>
        {text("estimated_budget_min", t("crm.leads.field.budgetMin"), { inputMode: "decimal" })}
        {text("estimated_budget_max", t("crm.leads.field.budgetMax"), { inputMode: "decimal" })}
        {text("currency", t("crm.leads.field.currency"), { hint: t("crm.leads.help.currency") })}
      </CrmFormSection>

      <CrmFormSection title={t("crm.leads.section.preferences")}>
        <CrmReferencePicker
          id={fieldId("preferred_project")}
          label={t("crm.leads.field.project")}
          value={values.preferred_project}
          onChange={(next) => setValue("preferred_project", next)}
          load={loadProjects}
          error={fieldError("preferred_project")}
          disabled={save.loading}
        />
        <CrmReferencePicker
          id={fieldId("preferred_unit_type")}
          label={t("crm.leads.field.unitType")}
          value={values.preferred_unit_type}
          onChange={(next) => setValue("preferred_unit_type", next)}
          load={loadUnitTypes}
          error={fieldError("preferred_unit_type")}
          disabled={save.loading}
        />
        {text("preferred_rooms_min", t("crm.leads.field.roomsMin"), { inputMode: "numeric" })}
        {text("preferred_rooms_max", t("crm.leads.field.roomsMax"), { inputMode: "numeric" })}
        {text("preferred_area_min", t("crm.leads.field.areaMin"), { inputMode: "decimal" })}
        {text("preferred_area_max", t("crm.leads.field.areaMax"), { inputMode: "decimal" })}
        {text("preferred_price_min", t("crm.leads.field.priceMin"), { inputMode: "decimal" })}
        {text("preferred_price_max", t("crm.leads.field.priceMax"), { inputMode: "decimal" })}
        {text("preferred_floor_min", t("crm.leads.field.floorMin"), { inputMode: "numeric" })}
        {text("preferred_floor_max", t("crm.leads.field.floorMax"), { inputMode: "numeric" })}
        {text("preferred_location", t("crm.leads.field.location"), { wide: true })}
        {text("preferred_features", t("crm.leads.field.features"), {
          hint: t("crm.leads.help.features"),
          wide: true,
        })}
      </CrmFormSection>

      <CrmFormSection title={t("crm.leads.section.financing")}>
        {select(
          "purchase_timeline",
          t("crm.leads.field.purchaseTimeline"),
          dictionaries.options("PurchaseTimeline")
        )}
        {select(
          "financing_type",
          t("crm.leads.field.financingType"),
          dictionaries.options("FinancingType")
        )}
      </CrmFormSection>

      <CrmFormSection title={t("crm.leads.section.assignment")}>
        {select("priority", t("crm.leads.field.priority"), dictionaries.options("LeadPriority"))}
        {select("temperature", t("crm.leads.field.temperature"), dictionaries.options("LeadTemperature"))}
        {select("team", t("crm.leads.field.team"), teamOptions)}
        {text("score", t("crm.leads.field.score"), {
          hint: t("crm.leads.help.score"),
          inputMode: "numeric",
        })}
      </CrmFormSection>

      <CrmFormSection title={t("crm.leads.section.followUp")}>
        {text("next_follow_up_at", t("crm.leads.field.nextFollowUp"), {
          hint: t("crm.leads.help.nextFollowUp"),
          type: "datetime-local",
        })}
      </CrmFormSection>

      <div className="row" style={{ gap: 8 }}>
        <button type="submit" className="crm-focusable" disabled={save.loading}>
          {save.loading ? t("crm.common.saving") : t("crm.common.save")}
        </button>
        <button type="button" className="crm-focusable" onClick={cancel} disabled={save.loading}>
          {t("crm.common.cancel")}
        </button>
        {dirty ? (
          <span style={{ fontSize: 12, color: crmColors.textMuted }}>
            {t("crm.common.unsavedChanges")}
          </span>
        ) : null}
      </div>

      {showConflict ? (
        <CrmVersionConflictDialog
          error={save.error}
          hasUnsavedChanges={dirty}
          onReload={() => {
            setShowConflict(false);
            onReload?.();
          }}
          onDismiss={() => setShowConflict(false)}
        />
      ) : null}
    </CrmForm>
  );
}

export default LeadForm;

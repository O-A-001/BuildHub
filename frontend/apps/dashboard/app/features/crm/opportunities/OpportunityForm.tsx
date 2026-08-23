"use client";

// Формаи deal — ЯК компонент барои «сохтан» ва «таҳрир».
//
// ЧАРО ЯК КОМПОНЕНТ. Маҷмӯи майдонҳо якхела аст ва ду нусха дер ё зуд аз ҳам
// ҷудо мешуданд (майдони нав дар яке пайдо мешуд, дар дигаре не). Фарқ танҳо
// дар қиматҳои ибтидоӣ ва матни тугма аст — маҳз онҳо prop мебошанд.
//
// ЧӢ ДАР ФОРМА НЕСТ ВА НАБОЯД БОШАД: `stage`, `status`, `won_at`, `lost_at`,
// `lost_reason`, `external_reference`. Онҳо `read_only` мебошанд ва танҳо аз
// амалҳои ҷудогона (`change-stage`, `mark-won`, `mark-lost`) тағйир меёбанд.
// Гузоштани онҳо ба форма маънои онро мебуд, ки «бастани» deal ба таҳрири
// хомӯшона табдил меёбад.
//
// ЧАҲОР ЧИЗ, ки формаро аз «майдонҳо + тугма» фарқ мекунад:
//   1. огоҳии тағйироти НИГОҲ НАДОШТА — ҳам ҳангоми бастани таб (`beforeunload`)
//      ва ҳам ҳангоми пахши «Бекор»;
//   2. хатои СЕРВЕР дар назди худи майдон (`fieldErrors`), на танҳо дар боло;
//   3. ҳимояи submit-и дукарата — тугма баста мешавад ВА `useCrmMutation` дар
//      сатҳи саҳифа қулфи фаврӣ дорад;
//   4. фокус ба хулосаи хато баъди рад шудани валидатсия — вагарна корбари
//      клавиатурӣ намедонад, ки чаро чизе нашуд.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "../../../locale";
import {
  CrmConfirmDialog,
  CrmForm,
  crmColors,
  panelStyle,
  useCrmDictionaries,
  useCrmError,
} from "../shared";
import { OPPORTUNITY_ENUMS } from "./constants";
import { FieldShell, fieldAria } from "./FormField";
import {
  isOpportunityFormDirty,
  validateOpportunityForm,
  type OpportunityFormErrors,
  type OpportunityFormValues,
} from "./formModel";

export interface OpportunityFormProps {
  mode: "create" | "edit";
  initial: OpportunityFormValues;
  pending: boolean;
  /** Хатои ХОМи mutation — маҳаллисозӣ дар дохили ҳамин компонент мешавад. */
  error: unknown;
  onSubmit: (values: OpportunityFormValues) => void;
  onCancel: () => void;
}

const GRID: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
  gap: 16,
};

export function OpportunityForm({
  mode,
  initial,
  pending,
  error,
  onSubmit,
  onCancel,
}: OpportunityFormProps) {
  const { t } = useLocale();
  const dictionaries = useCrmDictionaries();
  const crmError = useCrmError();

  const [values, setValues] = useState<OpportunityFormValues>(initial);
  const [localErrors, setLocalErrors] = useState<OpportunityFormErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);

  const summaryRef = useRef<HTMLParagraphElement | null>(null);

  // Қиматҳои ибтидоӣ баъди боркунии объект меоянд (саҳифаи таҳрир аввал `null`
  // дорад). Форма то он лаҳза холӣ буд — онро як маротиба пур мекунем.
  const initialKey = JSON.stringify(initial);
  useEffect(() => {
    setValues(initial);
    setLocalErrors({});
    setSubmitted(false);
    // Танҳо мазмун муҳим аст, на identity-и объект.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialKey]);

  const dirty = useMemo(() => isOpportunityFormDirty(initial, values), [initial, values]);

  // Огоҳии браузер ҳангоми бастани таб бо тағйироти нигоҳ надошта.
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      // Браузерҳои муосир матни худро нишон медиҳанд; муҳим танҳо `returnValue`.
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const serverFieldErrors = useMemo(() => crmError.fieldErrors(error), [crmError, error]);
  const serverMessage = error === null || error === undefined ? "" : crmError.message(error);

  const errorFor = useCallback(
    (field: keyof OpportunityFormValues): string | undefined => {
      const local = localErrors[field];
      if (local !== undefined) return t(local);
      return serverFieldErrors[field];
    },
    [localErrors, serverFieldErrors, t]
  );

  const set = useCallback(
    (field: keyof OpportunityFormValues, value: string) => {
      setValues((previous) => ({ ...previous, [field]: value }));
      // Хатои маҳаллии ҳамин майдон баъди таҳрир маънои худро гум мекунад.
      setLocalErrors((previous) => {
        if (previous[field] === undefined) return previous;
        const next = { ...previous };
        delete next[field];
        return next;
      });
    },
    []
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (pending) return;
    const found = validateOpportunityForm(values);
    setLocalErrors(found);
    setSubmitted(true);
    if (Object.keys(found).length > 0) {
      // Фокус ба хулоса — корбари клавиатурӣ бояд ФАВРАН сабабро бишнавад.
      summaryRef.current?.focus();
      return;
    }
    onSubmit(values);
  };

  const requestCancel = (): void => {
    if (dirty) {
      setLeaveOpen(true);
      return;
    }
    onCancel();
  };

  const hasLocalErrors = Object.keys(localErrors).length > 0;
  const showSummary = (submitted && hasLocalErrors) || serverMessage !== "";

  const priorityOptions = dictionaries.options(OPPORTUNITY_ENUMS.priority);
  const discountOptions = dictionaries.options(OPPORTUNITY_ENUMS.discountType);
  const teams = dictionaries.data.salesTeams.filter((team) => team.is_active);

  const submitLabel = mode === "create" ? t("crm.common.create") : t("crm.common.save");

  return (
    <>
      <CrmForm onSubmit={handleSubmit} style={{ display: "grid", gap: 20 }}>
        <p
          ref={summaryRef}
          tabIndex={-1}
          role={showSummary ? "alert" : undefined}
          aria-live="polite"
          style={{
            margin: 0,
            color: crmColors.danger,
            fontWeight: 600,
            minHeight: showSummary ? undefined : 0,
          }}
        >
          {submitted && hasLocalErrors
            ? t("crm.validation.fixBeforeSave")
            : serverMessage !== ""
              ? serverMessage
              : ""}
        </p>

        <fieldset disabled={pending} style={{ ...panelStyle, border: `1px solid ${crmColors.border}` }}>
          <legend style={{ padding: "0 6px", fontWeight: 700 }}>
            {t("crm.opportunities.sectionMain")}
          </legend>
          <div style={GRID}>
            <FieldShell
              id="op-contact"
              label={t("crm.opportunities.fieldContact")}
              help={t("crm.opportunities.fieldContactHelp")}
              error={errorFor("contact")}
              required
            >
              <input
                {...fieldAria("op-contact", {
                  field: "contact",
                  help: t("crm.opportunities.fieldContactHelp"),
                  error: errorFor("contact"),
                  required: true,
                })}
                type="text"
                value={values.contact}
                onChange={(event) => set("contact", event.target.value)}
              />
            </FieldShell>

            <FieldShell
              id="op-lead"
              label={t("crm.opportunities.fieldLead")}
              help={t("crm.opportunities.fieldLeadHelp")}
              error={errorFor("lead")}
            >
              <input
                {...fieldAria("op-lead", {
                  field: "lead",
                  help: t("crm.opportunities.fieldLeadHelp"),
                  error: errorFor("lead"),
                })}
                type="text"
                value={values.lead}
                onChange={(event) => set("lead", event.target.value)}
              />
            </FieldShell>

            <FieldShell
              id="op-title"
              label={t("crm.opportunities.fieldTitle")}
              help={t("crm.opportunities.fieldTitleHelp")}
              error={errorFor("title")}
            >
              <input
                {...fieldAria("op-title", {
                  field: "title",
                  help: t("crm.opportunities.fieldTitleHelp"),
                  error: errorFor("title"),
                })}
                type="text"
                maxLength={255}
                value={values.title}
                onChange={(event) => set("title", event.target.value)}
              />
            </FieldShell>

            <FieldShell
              id="op-priority"
              label={t("crm.opportunities.fieldPriority")}
              error={errorFor("priority")}
            >
              <select
                {...fieldAria("op-priority", { error: errorFor("priority") , field: "priority" })}
                value={values.priority}
                onChange={(event) => set("priority", event.target.value)}
              >
                <option value="">{t("crm.common.notSet")}</option>
                {priorityOptions.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </FieldShell>

            <FieldShell
              id="op-team"
              label={t("crm.opportunities.fieldSalesTeam")}
              error={errorFor("sales_team")}
            >
              <select
                {...fieldAria("op-team", { error: errorFor("sales_team") , field: "sales_team" })}
                value={values.sales_team}
                onChange={(event) => set("sales_team", event.target.value)}
              >
                <option value="">{t("crm.common.notSet")}</option>
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </FieldShell>
          </div>
        </fieldset>

        <fieldset disabled={pending} style={{ ...panelStyle, border: `1px solid ${crmColors.border}` }}>
          <legend style={{ padding: "0 6px", fontWeight: 700 }}>
            {t("crm.opportunities.sectionValue")}
          </legend>
          <div style={GRID}>
            <FieldShell
              id="op-value"
              label={t("crm.opportunities.fieldEstimatedValue")}
              help={t("crm.opportunities.fieldEstimatedValueHelp")}
              error={errorFor("estimated_value")}
            >
              <input
                {...fieldAria("op-value", {
                  field: "estimated_value",
                  help: t("crm.opportunities.fieldEstimatedValueHelp"),
                  error: errorFor("estimated_value"),
                })}
                type="text"
                inputMode="decimal"
                value={values.estimated_value}
                onChange={(event) => set("estimated_value", event.target.value)}
              />
            </FieldShell>

            <FieldShell
              id="op-currency"
              label={t("crm.opportunities.fieldCurrency")}
              help={t("crm.opportunities.fieldCurrencyHelp")}
              error={errorFor("currency")}
            >
              <input
                {...fieldAria("op-currency", {
                  field: "currency",
                  help: t("crm.opportunities.fieldCurrencyHelp"),
                  error: errorFor("currency"),
                })}
                type="text"
                maxLength={3}
                value={values.currency}
                onChange={(event) => set("currency", event.target.value)}
              />
            </FieldShell>

            <FieldShell
              id="op-probability"
              label={t("crm.opportunities.fieldProbability")}
              help={t("crm.opportunities.fieldProbabilityHelp")}
              error={errorFor("probability_percent")}
            >
              <input
                {...fieldAria("op-probability", {
                  field: "probability_percent",
                  help: t("crm.opportunities.fieldProbabilityHelp"),
                  error: errorFor("probability_percent"),
                })}
                type="text"
                inputMode="numeric"
                value={values.probability_percent}
                onChange={(event) => set("probability_percent", event.target.value)}
              />
            </FieldShell>

            <FieldShell
              id="op-offered"
              label={t("crm.opportunities.fieldOfferedPrice")}
              error={errorFor("offered_price")}
            >
              <input
                {...fieldAria("op-offered", { error: errorFor("offered_price") , field: "offered_price" })}
                type="text"
                inputMode="decimal"
                value={values.offered_price}
                onChange={(event) => set("offered_price", event.target.value)}
              />
            </FieldShell>

            <FieldShell
              id="op-discount-type"
              label={t("crm.opportunities.fieldDiscountType")}
              error={errorFor("discount_type")}
            >
              <select
                {...fieldAria("op-discount-type", { error: errorFor("discount_type") , field: "discount_type" })}
                value={values.discount_type}
                onChange={(event) => set("discount_type", event.target.value)}
              >
                <option value="">{t("crm.common.notSet")}</option>
                {discountOptions.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </FieldShell>

            <FieldShell
              id="op-discount-value"
              label={t("crm.opportunities.fieldDiscountValue")}
              error={errorFor("discount_value")}
            >
              <input
                {...fieldAria("op-discount-value", { error: errorFor("discount_value") , field: "discount_value" })}
                type="text"
                inputMode="decimal"
                value={values.discount_value}
                onChange={(event) => set("discount_value", event.target.value)}
              />
            </FieldShell>

            <FieldShell
              id="op-final-price"
              label={t("crm.opportunities.fieldFinalPrice")}
              error={errorFor("final_offered_price")}
            >
              <input
                {...fieldAria("op-final-price", { error: errorFor("final_offered_price") , field: "final_offered_price" })}
                type="text"
                inputMode="decimal"
                value={values.final_offered_price}
                onChange={(event) => set("final_offered_price", event.target.value)}
              />
            </FieldShell>
          </div>
        </fieldset>

        <fieldset disabled={pending} style={{ ...panelStyle, border: `1px solid ${crmColors.border}` }}>
          <legend style={{ padding: "0 6px", fontWeight: 700 }}>
            {t("crm.opportunities.sectionPlanning")}
          </legend>
          <div style={GRID}>
            <FieldShell
              id="op-close-date"
              label={t("crm.opportunities.fieldExpectedCloseDate")}
              error={errorFor("expected_close_date")}
            >
              <input
                {...fieldAria("op-close-date", { error: errorFor("expected_close_date") , field: "expected_close_date" })}
                type="date"
                value={values.expected_close_date}
                onChange={(event) => set("expected_close_date", event.target.value)}
              />
            </FieldShell>

            <FieldShell
              id="op-next-action"
              label={t("crm.opportunities.fieldNextAction")}
              help={t("crm.opportunities.fieldNextActionHelp")}
              error={errorFor("next_action")}
            >
              <input
                {...fieldAria("op-next-action", {
                  field: "next_action",
                  help: t("crm.opportunities.fieldNextActionHelp"),
                  error: errorFor("next_action"),
                })}
                type="text"
                maxLength={255}
                value={values.next_action}
                onChange={(event) => set("next_action", event.target.value)}
              />
            </FieldShell>

            <FieldShell
              id="op-next-action-at"
              label={t("crm.opportunities.fieldNextActionAt")}
              error={errorFor("next_action_at")}
            >
              <input
                {...fieldAria("op-next-action-at", { error: errorFor("next_action_at") , field: "next_action_at" })}
                type="datetime-local"
                value={values.next_action_at}
                onChange={(event) => set("next_action_at", event.target.value)}
              />
            </FieldShell>
          </div>
        </fieldset>

        <fieldset disabled={pending} style={{ ...panelStyle, border: `1px solid ${crmColors.border}` }}>
          <legend style={{ padding: "0 6px", fontWeight: 700 }}>
            {t("crm.opportunities.sectionRelations")}
          </legend>
          <div style={GRID}>
            <FieldShell
              id="op-project"
              label={t("crm.opportunities.fieldProject")}
              error={errorFor("primary_project")}
            >
              <input
                {...fieldAria("op-project", { error: errorFor("primary_project") , field: "primary_project" })}
                type="text"
                value={values.primary_project}
                onChange={(event) => set("primary_project", event.target.value)}
              />
            </FieldShell>

            <FieldShell
              id="op-unit"
              label={t("crm.opportunities.fieldUnit")}
              error={errorFor("primary_unit")}
            >
              <input
                {...fieldAria("op-unit", { error: errorFor("primary_unit") , field: "primary_unit" })}
                type="text"
                value={values.primary_unit}
                onChange={(event) => set("primary_unit", event.target.value)}
              />
            </FieldShell>
          </div>
        </fieldset>

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <button type="submit" className="bh-btn crm-focusable" data-variant="primary" disabled={pending}>
            {pending ? t("crm.common.saving") : submitLabel}
          </button>
          <button
            type="button"
            className="crm-focusable"
            disabled={pending}
            onClick={requestCancel}
          >
            {t("crm.common.cancel")}
          </button>
          {dirty ? (
            <span style={{ color: crmColors.textMuted, fontSize: 12 }}>
              {t("crm.common.unsavedChanges")}
            </span>
          ) : null}
        </div>
      </CrmForm>

      <CrmConfirmDialog
        open={leaveOpen}
        danger
        title={t("crm.common.unsavedChangesTitle")}
        message={t("crm.common.confirmDiscard")}
        confirmLabel={t("crm.common.leaveWithoutSaving")}
        cancelLabel={t("crm.common.stayOnPage")}
        onConfirm={() => {
          setLeaveOpen(false);
          onCancel();
        }}
        onCancel={() => setLeaveOpen(false)}
      />
    </>
  );
}

export default OpportunityForm;

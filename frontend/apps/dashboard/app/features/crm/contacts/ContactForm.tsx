"use client";

// Формаи ягонаи сохтан ва таҳрири контакт.
//
// ЧАРО ЯК КОМПОНЕНТ БАРОИ ҲАРДУ РЕҶА. Майдонҳо, қоидаҳо ва матни ёрирасон
// айнан якхелаанд; танҳо се чиз фарқ мекунад — метод (`create`/`update`),
// `expected_version` ва рафтори баъди муваффақият. Ду нусхаи ҷудогона зуд ё дер
// аз ҳам дур мешуданд (майдони нав дар яке илова мешуд ва дар дигаре не).
//
// *** СЕ ҚАРОРИ ҲАЛКУНАНДА ***
//
// 1. МАЙДОНҲОИ НИҚОБШУДА ҲЕҶ ГОҲ ФИРИСТОДА НАМЕШАВАНД. Агар корбар иҷозати
//    `crm_contact.view_sensitive` надошта бошад, сервер ба ҷои телефон
//    «+992•••••6161» медиҳад. Гузоштани ин сатр ба форма ва баргардонидани он
//    ба `PATCH` маънои НЕСТ КАРДАНИ рақами воқеӣ дар база мебуд. Барои ҳамин
//    чунин майдонҳо read-only render мешаванд ва аз бадан комилан хориҷ
//    мегарданд (`sensitiveHidden`).
//
// 2. ДУБЛИКАТ ХАТО НЕСТ, БАЛКИ САВОЛ АСТ. Сервер 409 `duplicate_contact` бо
//    рӯйхати номзадҳо медиҳад. Форма онро ҳамчун огоҳии амалӣ нишон медиҳад:
//    истинод ба контакти мавҷуда + имкони «ба ҳар ҳол созед» (танҳо бо иҷозат).
//
// 3. ҲОЛАТ ҲАМААШ САТР АСТ. `<input>` ба ҳар ҳол сатр медиҳад; табдил ба рақам,
//    сана ва `null` ЯК бор — дар лаҳзаи сохтани бадан.

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { ContactDetail, ContactWriteBody } from "@buildhub/types";
import { CONTACT_VIEW_SENSITIVE_PERMISSION } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmCheckbox,
  CrmField,
  CrmForm,
  CrmFormError,
  CrmFormSection,
  CrmReferencePicker,
  CrmSelect,
  CrmVersionConflictDialog,
  controlStyle,
  crmColors,
  loadCompanyUsers,
  useCrmDictionaries,
  useCrmError,
  useCrmMutation,
  useFieldIds,
  useFormState,
  useUnsavedGuard,
} from "../shared";
import { CONTACT_PERMISSIONS, contactRoutes } from "./constants";
import { duplicateCandidates, duplicateForcePermission } from "./duplicates";

/**
 * Ҳолати матнии форма — ҳар майдон сатр ё парчам.
 *
 * `type`, на `interface`: `useFormState<T extends Record<string, string|boolean>>`
 * талаб мекунад, ки тип index signature дошта бошад, ва TypeScript онро танҳо ба
 * alias-и типи объект медиҳад — ҳамон қоидае, ки барои филтрҳо кор мекунад.
 */
type ContactFormValues = {
  contact_type: string;
  first_name: string;
  last_name: string;
  middle_name: string;
  display_name: string;
  organization_name: string;
  tax_id: string;
  registration_number: string;
  primary_phone: string;
  secondary_phone: string;
  email: string;
  preferred_language: string;
  country: string;
  region: string;
  city: string;
  district: string;
  address: string;
  birth_date: string;
  gender: string;
  document_reference: string;
  notes: string;
  marketing_consent: boolean;
  personal_data_consent: boolean;
  consent_source: string;
  consent_at: string;
  is_vip: boolean;
  is_blacklisted: boolean;
  blacklist_reason: string;
  assigned_to: string;
  is_active: boolean;
};

const EMPTY_VALUES: ContactFormValues = {
  contact_type: "",
  first_name: "",
  last_name: "",
  middle_name: "",
  display_name: "",
  organization_name: "",
  tax_id: "",
  registration_number: "",
  primary_phone: "",
  secondary_phone: "",
  email: "",
  preferred_language: "",
  country: "",
  region: "",
  city: "",
  district: "",
  address: "",
  birth_date: "",
  gender: "",
  document_reference: "",
  notes: "",
  marketing_consent: false,
  personal_data_consent: false,
  consent_source: "",
  consent_at: "",
  is_vip: false,
  is_blacklisted: false,
  blacklist_reason: "",
  assigned_to: "",
  is_active: true,
};

/**
 * `ISODateTime` -> қимати `<input type="datetime-local">`.
 *
 * Майдони браузер сонияҳо ва минтақаро қабул намекунад, бинобар ин сатр то
 * дақиқа бурида мешавад. Табдили баръакс дар `datetimeToIso`.
 */
function isoToLocalInput(value: string | null): string {
  if (value === null || value === "") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => `${part}`.padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

/** Қимати `datetime-local` -> ISO бо сонияҳо (сервер шакли ISO-и пурра мехоҳад). */
function localInputToIso(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  return trimmed.length === 16 ? `${trimmed}:00` : trimmed;
}

function valuesOf(contact: ContactDetail | null): ContactFormValues {
  if (contact === null) return EMPTY_VALUES;
  return {
    contact_type: contact.contact_type,
    first_name: contact.first_name,
    last_name: contact.last_name,
    middle_name: contact.middle_name,
    display_name: contact.display_name,
    organization_name: contact.organization_name,
    tax_id: contact.tax_id,
    registration_number: contact.registration_number,
    // Майдонҳои ҳассос ҳатто ҳангоми ниқоб пур мешаванд: онҳо read-only
    // намоиш дода мешаванд, то корбар қимати мавҷударо БУБИНАД. Ба бадан онҳо
    // ба ҳар ҳол намеафтанд — ниг. `sensitiveHidden`.
    primary_phone: contact.primary_phone,
    secondary_phone: contact.secondary_phone,
    email: contact.email,
    preferred_language: contact.preferred_language,
    country: contact.country,
    region: contact.region,
    city: contact.city,
    district: contact.district,
    address: contact.address,
    birth_date: contact.birth_date ?? "",
    gender: contact.gender,
    document_reference: contact.document_reference,
    notes: contact.notes,
    marketing_consent: contact.marketing_consent,
    personal_data_consent: contact.personal_data_consent,
    consent_source: contact.consent_source,
    consent_at: isoToLocalInput(contact.consent_at),
    is_vip: contact.is_vip,
    is_blacklisted: contact.is_blacklisted,
    blacklist_reason: contact.blacklist_reason,
    assigned_to: contact.assigned_to ?? "",
    is_active: contact.is_active,
  };
}

export interface ContactFormProps {
  /** `null` = сохтани контакти нав. */
  contact: ContactDetail | null;
  /** Пас аз муваффақият — сатри ТОЗАИ сервер дода мешавад. */
  onSaved: (saved: ContactDetail) => void;
  /** Бекор кардан (масалан бозгашт ба рӯйхат). */
  onCancel: () => void;
  /** Маълумотро аз нав мегирад — барои ҳалли ихтилофи версия. */
  onReload?: () => void;
  /**
   * Ҳолати дохили формаи ДИГАР (масалан, LeadForm). `<form>` дар дохили
   * `<form>` HTML-и беэътибор аст: рӯйдоди submit-и тугмаи тамос ба формаи
   * берунӣ мебаромад ва ҳарду форма якбора «сабт» мешуданд (чени зинда:
   * lead-и холӣ «Форма хато дорад» мегирифт, тамос сохта намешуд). Дар ин
   * ҳолат ҷои `<form>` як `<div>` меояд ва тугма submit-и оддӣ намекунад.
   */
  embedded?: boolean;
}

export function ContactForm({ contact, onSaved, onCancel, onReload, embedded = false }: ContactFormProps) {
  const { client, hasPermission } = useAuth();
  const { t } = useLocale();
  const dictionaries = useCrmDictionaries();
  const errors = useCrmError();
  const fieldId = useFieldIds();

  const editing = contact !== null;
  const { values, setValue, reset, dirty } = useFormState<ContactFormValues>(valuesOf(contact));
  const [force, setForce] = useState(false);
  const [showConflict, setShowConflict] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const { confirmLeave } = useUnsavedGuard(dirty);

  // Ҳангоми боркунии контакт (ё гузариш ба контакти дигар) форма аз нав пур
  // мешавад ва «ифлосӣ» аз нав ҳисоб мегардад.
  const contactId = contact?.id ?? null;
  const contactVersion = contact?.row_version ?? null;
  useEffect(() => {
    reset(valuesOf(contact));
    setForce(false);
    setSubmitted(false);
    // `contact` дар ҳар render объекти нав аст; муҳим ID ва версияи он.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contactId, contactVersion]);

  /**
   * Майдонҳои ҳассос дар реҷаи ниқоб.
   *
   * Дар сохтани контакти НАВ ҳеҷ чиз ниқоб нест — қимат аз худи корбар меояд.
   */
  const sensitiveHidden = editing && contact.sensitive_masked;
  const canSeeSensitive = hasPermission(CONTACT_VIEW_SENSITIVE_PERMISSION);

  const save = useCrmMutation<[ContactWriteBody], ContactDetail>(
    (body) =>
      editing
        ? client.crm.contacts.update(contact.id, body, contact.row_version)
        : client.crm.contacts.create(body),
    {
      onSuccess: (saved) => {
        reset(valuesOf(saved));
        onSaved(saved);
      },
      onStale: () => setShowConflict(true),
    }
  );

  const serverFields = errors.fieldErrors(save.error);
  const duplicates = duplicateCandidates(save.error);
  const forcePermission = duplicateForcePermission(save.error) ?? CONTACT_PERMISSIONS.merge;
  const canForce = hasPermission(forcePermission);

  /**
   * Санҷиши МАҲАЛЛӢ — танҳо барои огоҳии фаврӣ.
   *
   * Ин такрори қоидаи бизнес НЕСТ: ҳамон се шарт дар serializer санҷида
   * мешаванд ва қарори ниҳоӣ аз они сервер аст. Ин ҷо онҳо танҳо барои он
   * ҳастанд, ки корбар пеш аз рафтуомади шабака хаторо бубинад.
   */
  const validate = useCallback((): Record<string, string> => {
    const result: Record<string, string> = {};
    const isCompany = values.contact_type === "company";
    if (isCompany && values.organization_name.trim() === "") {
      result.organization_name = t("crm.contacts.error.organizationRequired");
    }
    if (!isCompany && values.first_name.trim() === "" && values.last_name.trim() === "") {
      result.first_name = t("crm.contacts.error.nameRequired");
    }
    if (values.is_blacklisted && values.blacklist_reason.trim() === "") {
      result.blacklist_reason = t("crm.contacts.error.blacklistReasonRequired");
    }
    return result;
  }, [t, values]);

  // Хатоҳо танҳо БАЪДИ аввалин кӯшиши нигоҳ доштан намоён мешаванд.
  const localErrors = useMemo(() => (submitted ? validate() : {}), [submitted, validate]);

  const fieldError = (name: string): string | undefined => localErrors[name] ?? serverFields[name];
  const errorCount = Object.keys({ ...localErrors, ...serverFields }).length;

  const buildBody = (): ContactWriteBody => {
    const body: ContactWriteBody = {
      contact_type: values.contact_type,
      first_name: values.first_name.trim(),
      last_name: values.last_name.trim(),
      middle_name: values.middle_name.trim(),
      display_name: values.display_name.trim(),
      organization_name: values.organization_name.trim(),
      tax_id: values.tax_id.trim(),
      registration_number: values.registration_number.trim(),
      secondary_phone: values.secondary_phone.trim(),
      preferred_language: values.preferred_language,
      country: values.country.trim(),
      region: values.region.trim(),
      city: values.city.trim(),
      district: values.district.trim(),
      address: values.address.trim(),
      birth_date: values.birth_date === "" ? null : values.birth_date,
      gender: values.gender,
      marketing_consent: values.marketing_consent,
      personal_data_consent: values.personal_data_consent,
      consent_source: values.consent_source.trim(),
      consent_at: localInputToIso(values.consent_at),
      is_vip: values.is_vip,
      is_blacklisted: values.is_blacklisted,
      blacklist_reason: values.blacklist_reason.trim(),
      assigned_to: values.assigned_to.trim() === "" ? null : values.assigned_to.trim(),
      is_active: values.is_active,
    };

    // Майдонҳои ҳассос танҳо он гоҳ, ки қимати ВОҚЕИИ онҳо дар даст аст.
    if (!sensitiveHidden) {
      body.primary_phone = values.primary_phone.trim();
      body.email = values.email.trim();
      body.document_reference = values.document_reference.trim();
      body.notes = values.notes;
    }

    // `contact_type`-и холӣ маънои «пешфарзи сервер» дорад — онро нафиристем,
    // вагарна DRF сатри холиро ҳамчун қимати нодурусти enum рад мекунад.
    if (body.contact_type === "") delete body.contact_type;
    if (body.preferred_language === "") delete body.preferred_language;
    if (body.gender === "") delete body.gender;

    if (force) body.force = true;
    return body;
  };

  const submitNow = () => {
    setSubmitted(true);
    // Санҷиш маҳз ин ҷо ТАКРОР иҷро мешавад: `localErrors` дар клики АВВАЛ ҳанӯз
    // холӣ аст (`submitted === false`), ва такя ба он маълумоти ошкоро
    // нодурустро ба сервер мефиристод.
    if (Object.keys(validate()).length > 0) return;
    void save.mutate(buildBody());
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitNow();
  };

  const cancel = () => {
    if (!confirmLeave()) return;
    onCancel();
  };

  const typeOptions = dictionaries.options("ContactType");
  const languageOptions = dictionaries.options("PreferredLanguage");
  const genderOptions = dictionaries.options("Gender");

  const text = (
    name: keyof ContactFormValues,
    label: string,
    options: { hint?: string; required?: boolean; type?: string; readOnly?: boolean; wide?: boolean } = {}
  ) => {
    const id = fieldId(String(name));
    const raw = values[name];
    const value = typeof raw === "string" ? raw : "";
    return (
      <CrmField
        label={label}
        htmlFor={id}
        hint={options.hint}
        error={fieldError(String(name))}
        required={options.required}
        wide={options.wide}
      >
        {({ describedBy, invalid, required: needed }) => (
          <input
            id={id}
            data-testid={`crm-contact-${String(name)}`}
            type={options.type ?? "text"}
            className="crm-focusable"
            value={value}
            readOnly={options.readOnly}
            disabled={save.loading || options.readOnly === true}
            aria-describedby={describedBy}
            aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
            onChange={(event) => setValue(name, event.target.value as ContactFormValues[typeof name])}
            style={controlStyle(invalid)}
          />
        )}
      </CrmField>
    );
  };

  const select = (
    name: keyof ContactFormValues,
    label: string,
    options: readonly { value: string; label: string }[],
    hint?: string
  ) => {
    const id = fieldId(String(name));
    const raw = values[name];
    const value = typeof raw === "string" ? raw : "";
    return (
      <CrmField label={label} htmlFor={id} hint={hint} error={fieldError(String(name))}>
        {({ describedBy, invalid, required: needed }) => (
          <CrmSelect
            id={id}
            testId={`crm-contact-${String(name)}`}
            value={value}
            options={options}
            onChange={(next) => setValue(name, next as ContactFormValues[typeof name])}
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

  const sensitiveHint = sensitiveHidden ? t("crm.permissions.sensitiveHiddenHint") : undefined;

  const content = (
    <>
      <CrmFormError
        message={errors.message(save.error)}
        requestId={errors.requestId(save.error)}
        fieldCount={errorCount}
      />

      {duplicates.length > 0 ? (
        <section
          aria-live="polite"
          style={{
            border: `1px solid ${crmColors.borderStrong}`,
            borderRadius: 8,
            padding: "10px 14px",
            background: crmColors.surfaceMuted,
          }}
        >
          <p style={{ margin: 0, fontWeight: 600 }}>{t("crm.contacts.duplicate.title")}</p>
          <p style={{ margin: "2px 0 8px", fontSize: 12, color: crmColors.textMuted }}>
            {t("crm.contacts.duplicate.hint")}
          </p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {duplicates.map((candidate) => (
              <li key={candidate.id} style={{ fontSize: 13 }}>
                <Link href={contactRoutes.detail(candidate.id)} className="crm-focusable">
                  {candidate.display_name === "" ? candidate.id : candidate.display_name}
                </Link>
                {candidate.matched_on.length > 0 ? (
                  <span style={{ color: crmColors.textMuted }}>
                    {" — "}
                    {t("crm.contacts.duplicate.matchedOn")}:{" "}
                    {candidate.matched_on
                      .map((reason) =>
                        reason === "phone"
                          ? t("crm.contacts.duplicate.match.phone")
                          : reason === "email"
                            ? t("crm.contacts.duplicate.match.email")
                            : reason
                      )
                      .join(", ")}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          <div style={{ marginTop: 8 }}>
            {canForce ? (
              <CrmCheckbox
                id={fieldId("force")}
                testId="crm-contact-force"
                checked={force}
                onChange={setForce}
                label={t("crm.contacts.duplicate.force")}
                hint={t("crm.contacts.duplicate.forceHint")}
                disabled={save.loading}
              />
            ) : (
              <p style={{ margin: 0, fontSize: 12, color: crmColors.danger }}>
                {t("crm.contacts.duplicate.forceDenied")}
              </p>
            )}
          </div>
        </section>
      ) : null}

      <CrmFormSection title={t("crm.contacts.section.basic")}>
        {select("contact_type", t("crm.contacts.field.contactType"), typeOptions)}
        {text("first_name", t("crm.contacts.field.firstName"), {
          required: values.contact_type !== "company",
        })}
        {text("last_name", t("crm.contacts.field.lastName"))}
        {text("middle_name", t("crm.contacts.field.middleName"))}
        {text("organization_name", t("crm.contacts.field.organizationName"), {
          required: values.contact_type === "company",
        })}
        {text("display_name", t("crm.contacts.field.displayName"), {
          hint: t("crm.contacts.help.displayName"),
        })}
        {text("tax_id", t("crm.contacts.field.taxId"))}
        {text("registration_number", t("crm.contacts.field.registrationNumber"))}
      </CrmFormSection>

      <CrmFormSection title={t("crm.contacts.section.phones")}>
        {text("primary_phone", t("crm.contacts.field.primaryPhone"), {
          hint: sensitiveHint ?? t("crm.contacts.help.primaryPhone"),
          type: "tel",
          readOnly: sensitiveHidden,
        })}
        {text("secondary_phone", t("crm.contacts.field.secondaryPhone"), {
          hint: t("crm.contacts.help.secondaryPhone"),
          type: "tel",
        })}
      </CrmFormSection>

      <CrmFormSection title={t("crm.contacts.section.emails")}>
        {text("email", t("crm.contacts.field.email"), {
          hint: sensitiveHint ?? t("crm.contacts.help.email"),
          type: "email",
          readOnly: sensitiveHidden,
        })}
        {select("preferred_language", t("crm.contacts.field.preferredLanguage"), languageOptions)}
      </CrmFormSection>

      <CrmFormSection title={t("crm.contacts.section.address")}>
        {text("country", t("crm.contacts.field.country"))}
        {text("region", t("crm.contacts.field.region"))}
        {text("city", t("crm.contacts.field.city"))}
        {text("district", t("crm.contacts.field.district"))}
        {text("address", t("crm.contacts.field.address"), { wide: true })}
      </CrmFormSection>

      <CrmFormSection title={t("crm.contacts.section.extra")}>
        {text("birth_date", t("crm.contacts.field.birthDate"), { type: "date" })}
        {select("gender", t("crm.contacts.field.gender"), genderOptions)}
        {text("document_reference", t("crm.contacts.field.documentReference"), {
          hint: sensitiveHint ?? t("crm.contacts.help.documentReference"),
          readOnly: sensitiveHidden,
        })}
        <CrmCheckbox
          id={fieldId("is_vip")}
          testId="crm-contact-is_vip"
          checked={values.is_vip}
          onChange={(next) => setValue("is_vip", next)}
          label={t("crm.contacts.field.isVip")}
          disabled={save.loading}
        />
        <CrmCheckbox
          id={fieldId("is_blacklisted")}
          testId="crm-contact-is_blacklisted"
          checked={values.is_blacklisted}
          onChange={(next) => setValue("is_blacklisted", next)}
          label={t("crm.contacts.field.isBlacklisted")}
          disabled={save.loading}
        />
        {text("blacklist_reason", t("crm.contacts.field.blacklistReason"), {
          hint: t("crm.contacts.help.blacklistReason"),
          required: values.is_blacklisted,
          wide: true,
        })}
      </CrmFormSection>

      <CrmFormSection title={t("crm.contacts.section.consent")} description={t("crm.contacts.help.consent")}>
        <CrmCheckbox
          id={fieldId("marketing_consent")}
          testId="crm-contact-marketing_consent"
          checked={values.marketing_consent}
          onChange={(next) => setValue("marketing_consent", next)}
          label={t("crm.contacts.field.marketingConsent")}
          disabled={save.loading}
        />
        <CrmCheckbox
          id={fieldId("personal_data_consent")}
          testId="crm-contact-personal_data_consent"
          checked={values.personal_data_consent}
          onChange={(next) => setValue("personal_data_consent", next)}
          label={t("crm.contacts.field.personalDataConsent")}
          disabled={save.loading}
        />
        {text("consent_source", t("crm.contacts.field.consentSource"))}
        {text("consent_at", t("crm.contacts.field.consentAt"), { type: "datetime-local" })}
      </CrmFormSection>

      <CrmFormSection title={t("crm.contacts.section.assignment")}>
        <CrmReferencePicker
          id={fieldId("assigned_to")}
          testId="crm-contact-assigned_to"
          label={t("crm.contacts.field.assignedTo")}
          value={values.assigned_to}
          onChange={(next) => setValue("assigned_to", next)}
          load={loadCompanyUsers}
          hint={t("crm.contacts.help.assignedTo")}
          error={fieldError("assigned_to")}
          disabled={save.loading}
        />
        <CrmCheckbox
          id={fieldId("is_active")}
          testId="crm-contact-is_active"
          checked={values.is_active}
          onChange={(next) => setValue("is_active", next)}
          label={t("crm.contacts.field.isActive")}
          disabled={save.loading}
        />
      </CrmFormSection>

      <CrmFormSection title={t("crm.contacts.section.notes")}>
        <CrmField
          label={t("crm.contacts.field.notes")}
          htmlFor={fieldId("notes")}
          hint={sensitiveHint ?? t("crm.contacts.help.notes")}
          error={fieldError("notes")}
          wide
        >
          {({ describedBy, invalid, required: needed }) => (
            <textarea
              id={fieldId("notes")}
              data-testid="crm-contact-notes"
              className="crm-focusable"
              rows={4}
              value={values.notes}
              readOnly={sensitiveHidden}
              disabled={save.loading || sensitiveHidden}
              aria-describedby={describedBy}
              aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
              onChange={(event) => setValue("notes", event.target.value)}
              style={controlStyle(invalid)}
            />
          )}
        </CrmField>
      </CrmFormSection>

      {sensitiveHidden && !canSeeSensitive ? (
        <p style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
          {t("crm.permissions.sensitiveHidden")}
        </p>
      ) : null}

      <div className="row" style={{ gap: 8 }}>
        <button
          type={embedded ? "button" : "submit"}
          className="crm-focusable"
          disabled={save.loading}
          onClick={embedded ? submitNow : undefined}
        >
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
    </>
  );

  // Дохили формаи дигар — бе `<form>`; мустақил — ҳамон CrmForm-и пештара.
  return embedded ? (
    // Тамға лозим нест: LeadContactPicker худи бахшро аллакай номгузорӣ мекунад.
    <div className="stack" style={{ gap: 16 }}>
      {content}
    </div>
  ) : (
    <CrmForm className="stack" style={{ gap: 16 }} onSubmit={submit}>
      {content}
    </CrmForm>
  );
}

export default ContactForm;

"use client";

// Ҷараёни ПУРРАи муттаҳидсозии контактҳо.
//
// Се қадам, ва ҳар кадом сабаби худро дорад:
//   1. ИНТИХОБИ МАНБАЪ. Аввал номзадҳои автоматӣ (`.../duplicates/`) нишон дода
//      мешаванд — маҳз онҳо дар 90% ҳолат дурустанд; ҷустуҷӯи дастӣ дар паҳлӯ
//      мемонад, зеро оператор баъзан дубликатеро медонад, ки телефон ва почтаи
//      он фарқ мекунад.
//   2. МУҚОИСАИ МАЙДОНҲО. Ҳар майдони `MERGEABLE_FIELDS` ду қимат дорад ва
//      корбар ғолибро интихоб мекунад. Майдонҳои ЯКХЕЛА қасдан хомӯш карда
//      мешаванд: интихоб дар онҳо маъно надорад ва танҳо диққатро мепарешонад.
//   3. ТАСДИҚ. Сабаб ҲАТМист (қарордоди сервер) ва ҲАРДУ `row_version`
//      фиристода мешаванд.
//
// *** ЧАРО ҲАРДУ ВЕРСИЯ ***
// Муттаҳидсозӣ ДУ сатрро тағйир медиҳад. Агар танҳо версияи ҳадаф фиристода
// мешуд, тағйири ҳамзамони МАНБАЪ хомӯшона гум мешуд. Сервер ҳардуро дар
// дохили як transaction бо тартиби устувори қулф месанҷад (ниг.
// `services_contacts.merge_contacts`).
//
// Пешнамоиши истинодҳо аз шумораи ВОҚЕИИ lead-ҳои манбаъ сохта мешавад
// (`GET /crm/leads/?contact=<source>&page_size=1` -> `count`). Endpoint-и
// «ҳисоби ҳамаи истинодҳо» дар backend вуҷуд надорад — ниг. ҳисоботи ниҳоӣ.

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  ContactDetail,
  ContactListItem,
  ContactMergeBody,
  ContactMergeSide,
  ContactMergeableField,
} from "@buildhub/types";
import { CONTACT_MERGEABLE_FIELDS } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmDataTable,
  CrmEmptyState,
  CrmErrorState,
  CrmField,
  CrmLoadingState,
  CrmSearchInput,
  controlStyle,
  crmColors,
  useCrmError,
  useCrmMutation,
  useCrmQuery,
  useFieldIds,
  type CrmColumn,
} from "../shared";
import { useContact, useContactDuplicates } from "./hooks";

/** Майдони муқоиса бо ду қимати ТАЙЁРИ намоиш. */
interface MergeRow {
  field: ContactMergeableField;
  label: string;
  target: string;
  source: string;
  identical: boolean;
}

/** Қимати як майдон ҳамчун матн — бе `any` ва бе cast-и васеъ. */
function fieldText(contact: ContactDetail, field: ContactMergeableField): string {
  const value: unknown = contact[field];
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "1" : "0";
  return String(value);
}

export interface ContactMergeDialogProps {
  /** Контакти ҲАДАФ — маҳз ба он манбаъ ҳамроҳ мешавад. */
  target: ContactDetail;
  onClose: () => void;
  /** Пас аз муваффақият — ҳадафи НАВШУДА дода мешавад. */
  onMerged: (merged: ContactDetail) => void;
}

export function ContactMergeDialog({ target, onClose, onMerged }: ContactMergeDialogProps) {
  const { client } = useAuth();
  const { t } = useLocale();
  const errors = useCrmError();
  const fieldId = useFieldIds();

  const [sourceId, setSourceId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [choices, setChoices] = useState<Partial<Record<ContactMergeableField, ContactMergeSide>>>({});
  const [reason, setReason] = useState("");
  const [reasonTouched, setReasonTouched] = useState(false);

  const duplicates = useContactDuplicates(target.id, sourceId === null);
  const sourceQuery = useContact(sourceId);
  const source = sourceQuery.data;

  // Ҷустуҷӯи дастии манбаъ — танҳо вақте ки корбар воқеан менависад.
  const searchQuery = useCrmQuery(
    () => client.crm.contacts.list({ search: search.trim(), page: 1, page_size: 10 }),
    { enabled: sourceId === null && search.trim().length >= 2, deps: [search] }
  );

  /** Шумораи ВОҚЕИИ lead-ҳои манбаъ — пешнамоиши истинодҳо. */
  const sourceLeads = useCrmQuery(
    () => {
      if (sourceId === null) return Promise.reject(new Error("source is not selected"));
      return client.crm.leads.list({ contact: sourceId, page: 1, page_size: 1 });
    },
    { enabled: sourceId !== null, deps: [sourceId] }
  );

  const merge = useCrmMutation<[ContactMergeBody], ContactDetail>(
    (body) => client.crm.contacts.merge(target.id, body),
    { onSuccess: (merged) => onMerged(merged) }
  );

  // Ҳангоми иваз шудани манбаъ интихоби майдонҳо бемаъно мешавад.
  useEffect(() => setChoices({}), [sourceId]);

  const labels: Readonly<Record<ContactMergeableField, string>> = useMemo(
    () => ({
      contact_type: t("crm.contacts.field.contactType"),
      first_name: t("crm.contacts.field.firstName"),
      last_name: t("crm.contacts.field.lastName"),
      middle_name: t("crm.contacts.field.middleName"),
      organization_name: t("crm.contacts.field.organizationName"),
      tax_id: t("crm.contacts.field.taxId"),
      registration_number: t("crm.contacts.field.registrationNumber"),
      primary_phone: t("crm.contacts.field.primaryPhone"),
      secondary_phone: t("crm.contacts.field.secondaryPhone"),
      email: t("crm.contacts.field.email"),
      preferred_language: t("crm.contacts.field.preferredLanguage"),
      country: t("crm.contacts.field.country"),
      region: t("crm.contacts.field.region"),
      city: t("crm.contacts.field.city"),
      district: t("crm.contacts.field.district"),
      address: t("crm.contacts.field.address"),
      birth_date: t("crm.contacts.field.birthDate"),
      gender: t("crm.contacts.field.gender"),
      document_reference: t("crm.contacts.field.documentReference"),
      notes: t("crm.contacts.field.notes"),
      marketing_consent: t("crm.contacts.field.marketingConsent"),
      personal_data_consent: t("crm.contacts.field.personalDataConsent"),
      consent_source: t("crm.contacts.field.consentSource"),
      consent_at: t("crm.contacts.field.consentAt"),
      is_vip: t("crm.contacts.field.isVip"),
      is_blacklisted: t("crm.contacts.field.isBlacklisted"),
      blacklist_reason: t("crm.contacts.field.blacklistReason"),
      assigned_to: t("crm.contacts.field.assignedTo"),
    }),
    [t]
  );

  const rows: MergeRow[] = useMemo(() => {
    if (source === null) return [];
    return CONTACT_MERGEABLE_FIELDS.map((field) => {
      const targetText = fieldText(target, field);
      const sourceText = fieldText(source, field);
      return {
        field,
        label: labels[field],
        target: targetText,
        source: sourceText,
        identical: targetText === sourceText,
      };
    });
  }, [labels, source, target]);

  const sameContact = sourceId === target.id;
  const reasonMissing = reason.trim() === "";

  const submit = () => {
    if (source === null || sameContact || reasonMissing) {
      setReasonTouched(true);
      return;
    }
    void merge.mutate({
      source_id: source.id,
      expected_version: target.row_version,
      expected_source_version: source.row_version,
      field_choices: choices,
      reason: reason.trim(),
    });
  };

  const candidateColumns: ReadonlyArray<CrmColumn<ContactListItem>> = [
    {
      key: "display_name",
      header: t("crm.contacts.column.name"),
      render: (row) => row.display_name,
    },
    { key: "primary_phone", header: t("crm.contacts.column.phone"), render: (row) => row.primary_phone },
    { key: "email", header: t("crm.contacts.column.email"), render: (row) => row.email, hideOnMobile: true },
    {
      key: "pick",
      header: t("crm.common.select"),
      render: (row) => (
        <button
          type="button"
          className="crm-focusable"
          // Манбаъ `<select>` нест — он натиҷаи ҷустуҷӯ аст. Локатор ба ҳар
          // номзад бо ID-и ВОҚЕИИ он мебандад.
          data-testid={`crm-merge-source_id-option-${row.id}`}
          disabled={row.id === target.id}
          onClick={() => setSourceId(row.id)}
        >
          {row.id === target.id ? t("crm.contacts.merge.sameContact") : t("crm.common.select")}
        </button>
      ),
    },
  ];

  const candidates = sourceId === null ? (searchQuery.data?.results ?? duplicates.data?.results ?? []) : [];
  const candidatesLoading = duplicates.loading || searchQuery.loading;
  const candidatesError = duplicates.error ?? searchQuery.error;

  return (
    <div
      // Рӯйпӯши ошкоро (на `<dialog>`): диалог мазмуни ДАРОЗ дорад ва бояд дар
      // дохили худ ҳаракат кунад; `showModal()` бошад дар jsdom вуҷуд надорад ва
      // тестро ба фолбэк маҷбур мекард. Esc ин ҷо дастӣ коркард мешавад.
      role="dialog"
      aria-modal="true"
      aria-label={t("crm.contacts.merge.title")}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !merge.loading) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        background: crmColors.overlay,
        display: "grid",
        placeItems: "center",
        padding: 16,
        zIndex: 50,
      }}
    >
      <div
        className="stack"
        style={{
          gap: 12,
          background: crmColors.surface,
          borderRadius: 12,
          padding: 20,
          width: "min(880px, 100%)",
          maxHeight: "90vh",
          overflowY: "auto",
        }}
      >
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <div className="stack" style={{ gap: 2 }}>
            <h2 style={{ margin: 0, fontSize: 17 }}>{t("crm.contacts.merge.title")}</h2>
            <p style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
              {t("crm.contacts.merge.intro")}
            </p>
          </div>
          <button type="button" className="crm-focusable" onClick={onClose} disabled={merge.loading}>
            {t("crm.common.close")}
          </button>
        </div>

        {/* --- Қадами 1: интихоби манбаъ --- */}
        <section aria-label={t("crm.contacts.merge.step.source")} className="stack" style={{ gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: 14 }}>{t("crm.contacts.merge.step.source")}</h3>

          {sourceId === null ? (
            <>
              <CrmSearchInput
                value={search}
                onChange={setSearch}
                label={t("crm.contacts.merge.searchSource")}
                placeholder={t("crm.contacts.searchPlaceholder")}
                showLabel
              />
              {candidatesError !== null ? (
                <CrmErrorState compact message={errors.message(candidatesError)} />
              ) : (
                <CrmDataTable<ContactListItem>
                  columns={candidateColumns}
                  rows={candidates}
                  rowKey={(row) => row.id}
                  loading={candidatesLoading}
                  caption={t("crm.contacts.merge.searchSource")}
                  emptyTitle={t("crm.contacts.merge.noCandidates")}
                  filtered={search.trim() !== ""}
                />
              )}
            </>
          ) : (
            <div className="row" style={{ gap: 8, alignItems: "center" }}>
              <span style={{ fontWeight: 600 }}>{t("crm.contacts.merge.sourceSelected")}:</span>
              <span>{source === null ? t("crm.common.loading") : source.display_name}</span>
              <button
                type="button"
                className="crm-focusable"
                onClick={() => setSourceId(null)}
                disabled={merge.loading}
              >
                {t("crm.contacts.merge.changeSource")}
              </button>
            </div>
          )}

          {sameContact ? (
            <p role="alert" style={{ margin: 0, color: crmColors.danger, fontSize: 13 }}>
              {t("crm.contacts.merge.sameContact")}
            </p>
          ) : null}
        </section>

        {/* --- Қадами 2: муқоисаи майдонҳо --- */}
        {sourceId !== null && !sameContact ? (
          <section aria-label={t("crm.contacts.merge.step.fields")} className="stack" style={{ gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 14 }}>{t("crm.contacts.merge.step.fields")}</h3>

            {sourceQuery.loading ? <CrmLoadingState variant="panel" /> : null}
            {sourceQuery.error !== null ? (
              <CrmErrorState compact message={errors.message(sourceQuery.error)} onRetry={sourceQuery.reload} />
            ) : null}

            {source !== null ? (
              <>
                <div className="row" style={{ gap: 8 }}>
                  <button
                    type="button"
                    className="crm-focusable"
                    onClick={() => setChoices({})}
                    disabled={merge.loading}
                  >
                    {t("crm.contacts.merge.chooseAllTarget")}
                  </button>
                  <button
                    type="button"
                    className="crm-focusable"
                    disabled={merge.loading}
                    onClick={() => {
                      const next: Partial<Record<ContactMergeableField, ContactMergeSide>> = {};
                      for (const row of rows) if (!row.identical) next[row.field] = "source";
                      setChoices(next);
                    }}
                  >
                    {t("crm.contacts.merge.chooseAllSource")}
                  </button>
                </div>

                <div className="crm-table-wrap">
                  <table className="crm-table">
                    <caption style={{ captionSide: "top", textAlign: "left", fontSize: 12 }}>
                      {t("crm.contacts.merge.step.fields")}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">{t("crm.contacts.merge.field")}</th>
                        <th scope="col">{t("crm.contacts.merge.target")}</th>
                        <th scope="col">{t("crm.contacts.merge.source")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => {
                        const side = choices[row.field] ?? "target";
                        const name = `merge-${row.field}`;
                        return (
                          <tr key={row.field}>
                            <th scope="row" style={{ textAlign: "left", fontWeight: 500 }}>
                              {row.label}
                            </th>
                            <td>
                              <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                                <input
                                  type="radio"
                                  name={name}
                                  className="crm-focusable"
                                  checked={side === "target"}
                                  disabled={row.identical || merge.loading}
                                  aria-label={`${row.label}: ${t("crm.contacts.merge.useTarget")}`}
                                  onChange={() =>
                                    setChoices((previous) => {
                                      const next = { ...previous };
                                      delete next[row.field];
                                      return next;
                                    })
                                  }
                                />
                                <span>{row.target === "" ? t("crm.common.notSet") : row.target}</span>
                              </label>
                            </td>
                            <td>
                              <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                                <input
                                  type="radio"
                                  name={name}
                                  className="crm-focusable"
                                  checked={side === "source"}
                                  disabled={row.identical || merge.loading}
                                  aria-label={`${row.label}: ${t("crm.contacts.merge.useSource")}`}
                                  onChange={() =>
                                    setChoices((previous) => ({ ...previous, [row.field]: "source" }))
                                  }
                                />
                                <span>
                                  {row.identical
                                    ? t("crm.contacts.merge.identical")
                                    : row.source === ""
                                      ? t("crm.common.notSet")
                                      : row.source}
                                </span>
                              </label>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}
          </section>
        ) : null}

        {/* --- Қадами 3: пешнамоиш ва тасдиқ --- */}
        {source !== null && !sameContact ? (
          <section aria-label={t("crm.contacts.merge.step.confirm")} className="stack" style={{ gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 14 }}>{t("crm.contacts.merge.step.confirm")}</h3>

            <div
              style={{
                border: `1px solid ${crmColors.border}`,
                borderRadius: 8,
                padding: "8px 12px",
                background: crmColors.surfaceMuted,
              }}
            >
              <p style={{ margin: 0, fontWeight: 600, fontSize: 13 }}>
                {t("crm.contacts.merge.references")}
              </p>
              <p style={{ margin: "2px 0 6px", fontSize: 12, color: crmColors.textMuted }}>
                {t("crm.contacts.merge.referencesHint")}
              </p>
              <p style={{ margin: 0, fontSize: 13 }}>
                {t("crm.contacts.merge.leadsCount")}:{" "}
                {sourceLeads.loading ? t("crm.common.loading") : (sourceLeads.data?.count ?? 0)}
              </p>
            </div>

            <CrmField
              label={t("crm.contacts.merge.reason")}
              htmlFor={fieldId("reason")}
              required
              error={
                reasonTouched && reasonMissing
                  ? t("crm.validation.reasonRequired")
                  : errors.fieldErrors(merge.error).reason
              }
            >
              {({ describedBy, invalid, required: needed }) => (
                <input
                  id={fieldId("reason")}
                  data-testid="crm-merge-reason"
                  type="text"
                  className="crm-focusable"
                  value={reason}
                  disabled={merge.loading}
                  aria-describedby={describedBy}
                  aria-required={needed ? true : undefined}
            aria-invalid={invalid ? true : undefined}
                  onChange={(event) => setReason(event.target.value)}
                  onBlur={() => setReasonTouched(true)}
                  style={controlStyle(invalid)}
                />
              )}
            </CrmField>

            <p style={{ margin: 0, fontSize: 12, color: crmColors.danger }}>
              {t("crm.contacts.merge.warning")}
            </p>

            {merge.error !== null ? (
              <CrmErrorState
                compact
                message={errors.message(merge.error)}
                requestId={errors.requestId(merge.error)}
              />
            ) : null}

            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="crm-focusable"
                data-testid="crm-action-merge-confirm"
                onClick={submit}
                disabled={merge.loading || reasonMissing}
              >
                {merge.loading ? t("crm.common.submitInProgress") : t("crm.contacts.merge.confirm")}
              </button>
              <button type="button" className="crm-focusable" onClick={onClose} disabled={merge.loading}>
                {t("crm.common.cancel")}
              </button>
            </div>
          </section>
        ) : null}

        {sourceId === null && !candidatesLoading && candidates.length === 0 && candidatesError === null ? (
          <CrmEmptyState compact title={t("crm.contacts.merge.noCandidates")} />
        ) : null}
      </div>
    </div>
  );
}

export default ContactMergeDialog;

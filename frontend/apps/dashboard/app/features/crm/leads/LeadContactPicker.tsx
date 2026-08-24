"use client";

// Интихоби тамос барои lead: мавҷуда ЁЕ сохтани нав дар ҷои худ.
//
// ЧАРО САБТИ НАВ МАҲЗ БО `ContactForm`. Формаи алоҳидаи «сабуки» тамос ду
// сарчашмаи ҳақиқат месохт: қоидаи «шахс -> ном ё насаб», огоҳии дубликат,
// нормализатсияи телефон ва майдонҳои ҳассос бояд дар ҳарду ҷо такрор мешуданд
// ва зуд ё дер аз ҳам дур мешуданд. Ин ҷо ҲАМОН компонент истифода мешавад,
// бинобар ин ҷараёни дубликат ва валидатсия ройгон меояд.
//
// Тамоси нав ФАВРАН дар сервер сохта мешавад (на «якҷоя бо lead»): backend
// endpoint-и якҷоя надорад, ва сохтани lead бе `contact` ғайриимкон аст.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { ContactDetail, ContactListItem, UUID } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmEmptyState,
  CrmErrorState,
  CrmSearchInput,
  crmColors,
  useCrmError,
  useCrmQuery,
} from "../shared";
import { CONTACT_PERMISSIONS } from "../contacts/constants";
import { ContactForm } from "../contacts/ContactForm";

export interface LeadContactPickerProps {
  /** ID-и тамоси интихобшуда ё сатри холӣ. */
  value: string;
  /** Номи тамоси интихобшуда (агар маълум бошад) — то дархости иловагӣ нашавад. */
  valueLabel?: string;
  onChange: (contactId: UUID, displayName: string) => void;
  error?: string | undefined;
  disabled?: boolean;
}

export function LeadContactPicker({
  value,
  valueLabel,
  onChange,
  error,
  disabled = false,
}: LeadContactPickerProps) {
  const { client, hasPermission } = useAuth();
  const { t } = useLocale();
  const errors = useCrmError();

  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);

  const canCreate = hasPermission(CONTACT_PERMISSIONS.create);
  const term = search.trim();

  const results = useCrmQuery(
    () => client.crm.contacts.list({ search: term, page: 1, page_size: 8 }),
    { enabled: value === "" && !creating && term.length >= 2, deps: [term] }
  );

  const rows: ContactListItem[] = results.data?.results ?? [];

  if (value !== "") {
    return (
      <div className="stack" style={{ gap: 4, flex: "1 1 100%" }}>
        <span style={{ fontSize: 12, color: crmColors.textMuted }}>
          {t("crm.leads.contact.selected")}
        </span>
        <div className="row" style={{ gap: 8, alignItems: "center" }}>
          {/*
            Вақте ном ҳанӯз нарасидааст, UUID-и ХОМ нишон дода НАМЕШАВАД: он ба
            корбар ҳеҷ маъно надорад ва ба ҷои ном танҳо садо мемонд. То
            расидани ном матни фаҳмои «бор шуда истодааст» меистад.
          */}
          <strong>
            {valueLabel === undefined || valueLabel === ""
              ? t("crm.common.loading")
              : valueLabel}
          </strong>
          <button
            type="button"
            className="crm-focusable"
            disabled={disabled}
            onClick={() => onChange("", "")}
          >
            {t("crm.leads.contact.change")}
          </button>
        </div>
        {error !== undefined ? (
          <span role="alert" style={{ fontSize: 12, color: crmColors.danger }}>
            {error}
          </span>
        ) : null}
      </div>
    );
  }

  if (creating) {
    return (
      <section
        aria-label={t("crm.leads.contact.create")}
        className="stack"
        style={{
          gap: 8,
          flex: "1 1 100%",
          border: `1px solid ${crmColors.border}`,
          borderRadius: 8,
          padding: 12,
        }}
      >
        <p style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
          {t("crm.leads.contact.createHint")}
        </p>
        <ContactForm
          contact={null}
          embedded
          onSaved={(saved: ContactDetail) => {
            setCreating(false);
            onChange(saved.id, saved.display_name);
          }}
          onCancel={() => setCreating(false)}
        />
      </section>
    );
  }

  return (
    // `data-testid` дар худи гурӯҳ: тамос `<select>` нест (ҳазорҳо сатр), пас
    // локатор ба ГУРӮҲ мебандад ва ҳар вариант коди худро мегирад.
    <div className="stack" data-testid="crm-lead-contact" style={{ gap: 8, flex: "1 1 100%" }}>
      <CrmSearchInput
        value={search}
        onChange={setSearch}
        label={t("crm.leads.contact.search")}
        placeholder={t("crm.contacts.searchPlaceholder")}
        showLabel
        disabled={disabled}
      />

      {results.error !== null ? (
        <CrmErrorState compact message={errors.message(results.error)} onRetry={results.reload} />
      ) : null}

      {term.length >= 2 && !results.loading && rows.length === 0 && results.error === null ? (
        <CrmEmptyState compact variant="noResults" title={t("crm.leads.contact.noResults")} />
      ) : null}

      {rows.length > 0 ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 4 }}>
          {rows.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className="crm-focusable"
                data-testid={`crm-lead-contact-option-${row.id}`}
                disabled={disabled}
                onClick={() => onChange(row.id, row.display_name)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  padding: "6px 8px",
                  borderRadius: 8,
                  border: `1px solid ${crmColors.border}`,
                  background: crmColors.surface,
                  cursor: "pointer",
                }}
              >
                <span style={{ fontWeight: 600 }}>{row.display_name}</span>
                {row.primary_phone === "" ? null : (
                  <span style={{ color: crmColors.textMuted }}> — {row.primary_phone}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {canCreate ? (
        <div>
          <button
            type="button"
            className="crm-focusable"
            disabled={disabled}
            onClick={() => setCreating(true)}
          >
            {t("crm.leads.contact.create")}
          </button>
        </div>
      ) : null}

      {error !== undefined ? (
        <span role="alert" style={{ fontSize: 12, color: crmColors.danger }}>
          {error}
        </span>
      ) : null}
    </div>
  );
}

export default LeadContactPicker;

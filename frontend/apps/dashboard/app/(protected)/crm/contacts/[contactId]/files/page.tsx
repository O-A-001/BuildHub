"use client";

// Файлҳои контакт.
//
// *** ЧАРО `CrmAttachmentPanel`, НА `CrmFileUploader`-и ХОМ ***
// Боркунандаи хом танҳо ҷараёни боркуниро медонад (presign -> PUT ба MinIO ->
// complete) ва он чизеро нишон медиҳад, ки маҳз дар ҳамин сессия бор шуд.
// Замимаҳои ҚАБЛӢ дар он умуман нестанд, яъне корбар пас аз навсозии саҳифа
// ҳуҷҷатҳои худро гум мекард. Панели домени `attachments` рӯйхати ВОҚЕИИ
// `GET /crm/attachments/?contact=<id>`-ро бо саҳифабандӣ, боргирии кӯтоҳумр,
// бойгонӣ/барқарор ва гейти иҷозат дорад — ва он ҳамон боркунандаро дар дохили
// худ дорад. Ду нусхаи як экран лозим нест.
//
// *** ВОРИДОТИ BARREL ЯК ТАЪСИРИ ПАҲЛӮӢ ДОРАД ***
// `features/crm/attachments` ҳангоми бор шудан `./transport`-ро низ иҷро
// мекунад ва ҳамон ҷо transport-и боркунӣ ба реестри `CrmFileUploader` баста
// мешавад. Ин ҳолати ИНТИЗОРШАВАНДА аст ва маҳз ҳамин боиси он мешавад, ки
// боркунӣ дар ин саҳифа бе ягон танзими иловагӣ кор кунад.
//
// *** ЧАРО ГЕЙТИ ИҶОЗАТ ДАР ИН САҲИФА, НА ТАНҲО ДАР ПАНЕЛ ***
// Панел гейти дохилии худро дорад, вале он ПАС аз `useCrmQuery` кор мекунад:
// компонент ҳатто ҳангоми набудани `crm_attachment.view` як дархост мефиристад,
// ки ҳатман 403 мегирад. Ин ҷо панел УМУМАН mount намешавад — яъне дархост
// намеравад ва корбар ба ҷои хатои шабака матни возеҳи «дастрасӣ нест»-ро
// мебинад. Санҷиши ҳақиқӣ ба ҳар ҳол дар сервер аст.
//
// *** ЧАРО РӮЙХАТИ НАВЪҲО ИН ҶО МАҲДУД АСТ ***
// Панел бе `attachmentType` ҲАМАИ навъҳои `CRMAttachmentType`-ро пешниҳод
// мекунад, аз ҷумла `reservation_form` ва `price_offer`, ки ба ҳуҷҷати як
// КОНТАКТ маъно надоранд. Ин ҷо зермаҷмӯи он рӯйхати устувори backend гузошта
// шудааст — ин на қоидаи бизнес аст ва на enum-и ихтироъшуда: ҳар код дар
// `CRM_ATTACHMENT_TYPES` вуҷуд дорад ва матни он аз `crm.files.type.*` меояд.

import { useState } from "react";
import { useParams } from "next/navigation";
import type { CrmAttachmentType } from "@buildhub/types";
import { useLocale } from "../../../../../locale";
import {
  CrmField,
  CrmPermissionGuard,
  CrmSelect,
  crmColors,
  useFieldIds,
} from "../../../../../features/crm/shared";
import {
  CrmAttachmentPanel,
  isCrmAttachmentType,
} from "../../../../../features/crm/attachments";
import { useContact } from "../../../../../features/crm/contacts/hooks";
import { CONTACT_ATTACHMENT_VIEW, ContactShell } from "../ContactShell";

/** Кодҳои `CRMAttachmentType`, ки ба контакт маъно доранд. */
const CONTACT_ATTACHMENT_TYPES: readonly CrmAttachmentType[] = [
  "identity_reference",
  "customer_document",
  "application",
  "photo",
  "other",
];

/** Навъи пешфарзи ҳуҷҷати контакт. */
const DEFAULT_ATTACHMENT_TYPE: CrmAttachmentType = "customer_document";

export default function CrmContactFilesPage() {
  const params = useParams();
  const { t } = useLocale();
  const fieldId = useFieldIds();

  const rawId = params.contactId;
  const contactId = typeof rawId === "string" ? rawId : (rawId?.[0] ?? "");

  const contactQuery = useContact(contactId);
  const [attachmentType, setAttachmentType] = useState<CrmAttachmentType>(
    DEFAULT_ATTACHMENT_TYPE
  );

  return (
    <ContactShell
      contactId={contactId}
      contact={contactQuery.data}
      loading={contactQuery.loading}
      error={contactQuery.error}
      onRetry={contactQuery.reload}
      active="files"
    >
      <CrmPermissionGuard permission={CONTACT_ATTACHMENT_VIEW} compact>
        <section className="stack" style={{ gap: 12 }} aria-label={t("crm.contacts.tab.files")}>
          <p style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
            {t("crm.contacts.files.hint")}
          </p>

          <CrmField label={t("crm.files.type")} htmlFor={fieldId("attachment_type")}>
            {({ describedBy, invalid }) => (
              <CrmSelect
                id={fieldId("attachment_type")}
                value={attachmentType}
                // `<select>` танҳо аз рӯйхати худи мо қимат медиҳад, вале
                // муҳофиз типро БЕ `as` танг мекунад.
                onChange={(value) => {
                  if (isCrmAttachmentType(value)) setAttachmentType(value);
                }}
                describedBy={describedBy}
                invalid={invalid}
                options={CONTACT_ATTACHMENT_TYPES.map((code) => ({
                  value: code,
                  label: t(`crm.files.type.${code}`),
                }))}
              />
            )}
          </CrmField>

          <CrmAttachmentPanel
            target={{ contact: contactId }}
            attachmentType={attachmentType}
            title={t("crm.contacts.files.title")}
            allowConfidential
          />
        </section>
      </CrmPermissionGuard>
    </ContactShell>
  );
}

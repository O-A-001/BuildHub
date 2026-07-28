"use client";

// Сохтани lead-и нав.
//
// Агар суроға `?contact=<id>` дошта бошад (гузариш аз саҳифаи контакт), тамос
// пешакӣ интихоб мешавад ва номи он бо ЯК дархости воқеӣ гирифта мешавад — на
// аз суроға, зеро дар URL танҳо идентификатор аст ва нишон додани UUID-и хом ба
// корбар ҳеҷ маъно надорад.

import { useSearchParams, useRouter } from "next/navigation";
import type { ContactRef } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { CrmPageHeader, CrmPermissionGuard } from "../../../../features/crm/shared";
import { useContact } from "../../../../features/crm/contacts/hooks";
import { LEAD_PERMISSIONS, leadRoutes } from "../../../../features/crm/leads/constants";
import { LeadForm } from "../../../../features/crm/leads/LeadForm";

export default function NewCrmLeadPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useLocale();

  const contactId = searchParams.get("contact") ?? "";
  const preset = useContact(contactId === "" ? null : contactId);

  const initialContact: ContactRef | null =
    preset.data === null
      ? null
      : {
          id: preset.data.id,
          display_name: preset.data.display_name,
          contact_type: preset.data.contact_type,
        };

  return (
    <CrmPermissionGuard permission={LEAD_PERMISSIONS.create}>
      <div className="stack" style={{ gap: 16 }}>
        <CrmPageHeader
          title={t("crm.leads.newTitle")}
          backHref={leadRoutes.list}
          backLabel={t("crm.leads.backToList")}
          breadcrumbs={[
            { key: "list", label: t("crm.leads.title"), href: leadRoutes.list },
            { key: "new", label: t("crm.leads.newTitle") },
          ]}
        />
        <LeadForm
          lead={null}
          initialContact={initialContact}
          onSaved={(saved) => router.push(leadRoutes.detail(saved.id))}
          onCancel={() => router.push(leadRoutes.list)}
        />
      </div>
    </CrmPermissionGuard>
  );
}

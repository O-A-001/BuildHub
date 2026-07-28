"use client";

// Таҳрири контакт.
//
// `expected_version` аз худи объекти БОРШУДА гирифта мешавад — маҳз он чизе,
// ки корбар дар экран мебинад. Агар дар ин фосила касе контактро тағйир диҳад,
// сервер 409 `stale_version` медиҳад ва `ContactForm` диалоги ихтилофро
// мекушояд. Ин ҷо ҳеҷ чиз такрор намешавад.

import { useParams, useRouter } from "next/navigation";
import { useLocale } from "../../../../../locale";
import { CrmPermissionGuard } from "../../../../../features/crm/shared";
import { ContactForm } from "../../../../../features/crm/contacts/ContactForm";
import { CONTACT_PERMISSIONS, contactRoutes } from "../../../../../features/crm/contacts/constants";
import { useContact } from "../../../../../features/crm/contacts/hooks";
import { ContactShell } from "../ContactShell";

export default function EditCrmContactPage() {
  const params = useParams();
  const router = useRouter();
  const { t } = useLocale();

  const rawId = params.contactId;
  const contactId = typeof rawId === "string" ? rawId : (rawId?.[0] ?? "");
  const query = useContact(contactId);

  return (
    <ContactShell
      contactId={contactId}
      contact={query.data}
      loading={query.loading}
      error={query.error}
      onRetry={query.reload}
      active="edit"
      title={t("crm.contacts.editTitle")}
    >
      <CrmPermissionGuard permission={CONTACT_PERMISSIONS.update} compact>
        <ContactForm
          contact={query.data}
          onSaved={() => router.push(contactRoutes.detail(contactId))}
          onCancel={() => router.push(contactRoutes.detail(contactId))}
          onReload={query.reload}
        />
      </CrmPermissionGuard>
    </ContactShell>
  );
}

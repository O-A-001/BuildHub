"use client";

// Сохтани контакти нав.
//
// Тамоми мантиқ дар `ContactForm` аст; вазифаи саҳифа — гейти иҷозат, сарлавҳа
// ва он чи баъди муваффақият рӯй медиҳад (гузариш ба саҳифаи контакти нав).

import { useRouter } from "next/navigation";
import { useLocale } from "../../../../locale";
import { CrmPageHeader, CrmPermissionGuard } from "../../../../features/crm/shared";
import { ContactForm } from "../../../../features/crm/contacts/ContactForm";
import { CONTACT_PERMISSIONS, contactRoutes } from "../../../../features/crm/contacts/constants";

export default function NewCrmContactPage() {
  const router = useRouter();
  const { t } = useLocale();

  return (
    <CrmPermissionGuard permission={CONTACT_PERMISSIONS.create}>
      <div className="stack" style={{ gap: 16 }}>
        <CrmPageHeader
          title={t("crm.contacts.newTitle")}
          backHref={contactRoutes.list}
          backLabel={t("crm.contacts.backToList")}
          breadcrumbs={[
            { key: "list", label: t("crm.contacts.title"), href: contactRoutes.list },
            { key: "new", label: t("crm.contacts.newTitle") },
          ]}
        />
        <ContactForm
          contact={null}
          onSaved={(saved) => router.push(contactRoutes.detail(saved.id))}
          onCancel={() => router.push(contactRoutes.list)}
        />
      </div>
    </CrmPermissionGuard>
  );
}

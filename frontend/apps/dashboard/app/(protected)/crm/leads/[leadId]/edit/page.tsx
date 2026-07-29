"use client";

// Таҳрири lead.
//
// `status` дар форма НЕСТ (қарордоди `LeadWriteSerializer`) — тағйири он аз
// саҳифаи тафсилот тавассути `allowed-actions` иҷро мешавад.

import { useParams, useRouter } from "next/navigation";
import { useLocale } from "../../../../../locale";
import { CrmPermissionGuard } from "../../../../../features/crm/shared";
import { LEAD_PERMISSIONS, leadRoutes } from "../../../../../features/crm/leads/constants";
import { LeadForm } from "../../../../../features/crm/leads/LeadForm";
import { useLead } from "../../../../../features/crm/leads/hooks";
import { LeadShell } from "../LeadShell";

export default function EditCrmLeadPage() {
  const params = useParams();
  const router = useRouter();
  const { t } = useLocale();

  const rawId = params.leadId;
  const leadId = typeof rawId === "string" ? rawId : (rawId?.[0] ?? "");
  const query = useLead(leadId);

  return (
    <LeadShell
      leadId={leadId}
      lead={query.data}
      loading={query.loading}
      error={query.error}
      onRetry={query.reload}
      active="edit"
      title={t("crm.leads.editTitle")}
    >
      <CrmPermissionGuard permission={LEAD_PERMISSIONS.update} compact>
        <LeadForm
          lead={query.data}
          onSaved={() => router.push(leadRoutes.detail(leadId))}
          onCancel={() => router.push(leadRoutes.detail(leadId))}
          onReload={query.reload}
        />
      </CrmPermissionGuard>
    </LeadShell>
  );
}

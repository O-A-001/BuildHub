"use client";

// Саҳифаи воридоти CRM — `/crm/import`.
//
// Саҳифа ҳолати ЯГОНАИ job-ро нигоҳ медорад ва онро ба ду ҷузъ медиҳад:
// ҷодугар (қадамҳо) ва таърих (ҷадвали job-ҳо). Ҳолат маҳз ин ҷост, зеро ҳарду
// ҷузъ ба он даст мерасонанд: таърих job-ро мекушояд, ҷодугар онро пеш мебарад.
//
// Дастрасӣ: ҳадди ақал ЯКЕ аз ду иҷозат
// (`services_imports.IMPORT_PERMISSIONS`) — маҳз ҳамон шарте, ки реестри
// навигатсия барои ин банд эълон кардааст.

import { useState } from "react";
import type { CrmImportJob } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmPageHeader } from "../../../features/crm/shared";
import { CrmPermissionGuard } from "../../../features/crm/shared/stateful";
import {
  CRM_IMPORT_PERMISSIONS,
  CrmImportHistory,
  CrmImportWizard,
} from "../../../features/crm/imports";

export default function CrmImportPage() {
  const { t } = useLocale();
  const [job, setJob] = useState<CrmImportJob | null>(null);

  return (
    <CrmPermissionGuard
      anyOf={[CRM_IMPORT_PERMISSIONS.contacts, CRM_IMPORT_PERMISSIONS.leads]}
      message={t("crm.permissions.cannotImport")}
    >
      <div className="stack" style={{ gap: 24 }}>
        <CrmPageHeader title={t("crm.imports.title")} subtitle={t("crm.imports.subtitle")} />
        <CrmImportWizard job={job} onJobChange={setJob} />
        <CrmImportHistory activeJobId={job?.id ?? null} onOpen={setJob} />
      </div>
    </CrmPermissionGuard>
  );
}

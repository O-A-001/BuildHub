"use client";

// Саҳифаи содироти CRM — `/crm/exports`.
//
// Ду блок: формаи сохтани job ва рӯйхати job-ҳои ХУДИи корбар. Рақами
// `refreshToken` ягона пайванди байни онҳост: баъди сохтани job рӯйхат бояд
// тоза шавад, вале форма набояд ба рӯйхат вобаста бошад.
//
// Дастрасӣ: ҳадди ақал ЯКЕ аз гейтҳои `services_exports.EXPORT_GATES` — ҳамон
// шарте, ки реестри навигатсия барои ин банд эълон кардааст. Санҷиши ПУРРА (ду
// иҷозат барои opportunity/activity/showing) дар худи форма аст, зеро он аз
// домени интихобшуда вобаста мебошад.

import { useState } from "react";
import { useLocale } from "../../../locale";
import { CrmPageHeader } from "../../../features/crm/shared";
import { CrmPermissionGuard } from "../../../features/crm/shared/stateful";
import { CrmExportForm, CrmExportHistory } from "../../../features/crm/exports";

/** Кодҳое, ки ҳар яке ба танҳоӣ ҳадди ақал як доменро мекушоянд. */
const ANY_EXPORT_PERMISSION = [
  "crm_lead.export",
  "crm_contact.export",
  "reservation.export",
];

export default function CrmExportsPage() {
  const { t } = useLocale();
  const [refreshToken, setRefreshToken] = useState(0);

  return (
    <CrmPermissionGuard
      anyOf={ANY_EXPORT_PERMISSION}
      message={t("crm.permissions.cannotExport")}
    >
      <div className="stack" style={{ gap: 24 }}>
        <CrmPageHeader
          title={t("crm.imports.export.title")}
          subtitle={t("crm.imports.export.subtitle")}
        />
        <CrmExportForm onCreated={() => setRefreshToken((token) => token + 1)} />
        <CrmExportHistory refreshToken={refreshToken} />
      </div>
    </CrmPermissionGuard>
  );
}

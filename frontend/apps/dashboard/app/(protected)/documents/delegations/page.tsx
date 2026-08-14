"use client";

// Саҳифаи ДЕЛЕГАТСИЯ — `/documents/delegations` (Phase 13). Танҳо ЯК
// `export default`, ниг. эзоҳи `../page.tsx`.
//
// Гейт `approval.delegate_manage` аст — маънои «ман супоришҳои ХУДРО супорида
// метавонам». Иҷозати дуюм (`approval.delegate_for_others`) дар ХУДИ саҳифа
// санҷида мешавад ва майдони «делегатор»-ро мекушояд: он коди хеле пурқувват
// аст ва набудани он набояд тамоми саҳифаро бандад.

import { DOCUMENT_PERMISSIONS, DocumentGuard } from "../../../features/documents/shared";
import { DocumentDelegationsView } from "../../../features/documents/views/delegations-view";

export default function DocumentsDelegationsPage() {
  return (
    <DocumentGuard code={DOCUMENT_PERMISSIONS.delegateManage}>
      <DocumentDelegationsView />
    </DocumentGuard>
  );
}

"use client";

// Саҳифаи САБАДи тасдиқ — `/documents/approvals` (Phase 13). Танҳо ЯК
// `export default`, ниг. эзоҳи `../page.tsx`.
//
// Гейт `approval.inbox_view` аст. Он ТАНҲО дари вурудро мекушояд: ҳар банди
// сабад илова бар он аз `InboxKind.view_permission`-и навъи ХУДАШ мегузарад ва
// қарор аз `decide_permission` — ҳамаи ин дар сервер.

import { DOCUMENT_PERMISSIONS, DocumentGuard } from "../../../features/documents/shared";
import { DocumentApprovalsView } from "../../../features/documents/views/approvals-view";

export default function DocumentsApprovalsPage() {
  return (
    <DocumentGuard code={DOCUMENT_PERMISSIONS.inboxView}>
      <DocumentApprovalsView />
    </DocumentGuard>
  );
}

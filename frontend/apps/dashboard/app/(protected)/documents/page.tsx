"use client";

// Саҳифаи ФЕҲРИСТи маркази ҳуҷҷат — `/documents` (Phase 13).
//
// *** ТАНҲО ЯК `export default` ***
// Ҳар export-и иловагӣ дар файли `page.tsx` сохти `next build`-ро мешиканад
// («page … does not match the required types»), ва `tsc --noEmit` инро
// НАМЕБИНАД — хато танҳо дар build мебарояд. Аз ин рӯ ҳар константа ва ҳар
// компонент дар `features/documents/**` мемонанд.
//
// Гейт `document.register_view` аст — ҳамон коде, ки
// `DocumentRegistryViewSet.required_permissions` талаб мекунад. Дарвозаи ПЛАН
// НЕСТ: маркази ҳуҷҷат рӯи ҳамаи модулҳо кор мекунад (ниг. `shared/guard.tsx`).

import { DOCUMENT_PERMISSIONS, DocumentGuard } from "../../features/documents/shared";
import { DocumentRegistryView } from "../../features/documents/views/registry-view";

export default function DocumentsRegistryPage() {
  return (
    <DocumentGuard code={DOCUMENT_PERMISSIONS.registerView}>
      <DocumentRegistryView />
    </DocumentGuard>
  );
}

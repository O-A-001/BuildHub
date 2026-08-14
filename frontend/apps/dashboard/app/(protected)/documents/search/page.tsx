"use client";

// Саҳифаи ҶУСТУҶӮ — `/documents/search` (Phase 13). Танҳо ЯК `export default`,
// ниг. эзоҳи `../page.tsx`.
//
// Гейт `document.search` аст, на `document.register_view`: `DocumentSearchView`
// дар backend иҷозати ҶУДО талаб мекунад ва throttle-и худро дорад. Корбаре, ки
// феҳристро мебинад, вале иҷозати ҷустуҷӯ надорад, ин ҷо паёми возеҳ мегирад,
// на 403-и холӣ.

import { DOCUMENT_PERMISSIONS, DocumentGuard } from "../../../features/documents/shared";
import { DocumentSearchView } from "../../../features/documents/views/search-view";

export default function DocumentsSearchPage() {
  return (
    <DocumentGuard code={DOCUMENT_PERMISSIONS.search}>
      <DocumentSearchView />
    </DocumentGuard>
  );
}

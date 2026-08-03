// Route-и «Мазмуни сайти оммавӣ» (Phase 4.12).
//
// Ҳамон намунаи `settings/website/homepage/page.tsx`: route танҳо компонентро
// васл мекунад, тамоми мантиқ дар `features/public-content` мемонад.

import { ContentCmsPage } from "../../features/public-content/ContentCmsPage";

export default function PublicContentRoute() {
  return <ContentCmsPage />;
}

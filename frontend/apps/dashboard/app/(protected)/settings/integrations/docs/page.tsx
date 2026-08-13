"use client";

// Саҳифаи ҳуҷҷати API (Phase 12) — танҳо ЯК `export default`.
//
// Дарвоза `integration.view` аст, на `manage_*`: ҳуҷҷат сирр надорад ва ҳар
// касе, ки интегратсияҳоро мебинад, бояд битавонад тарзи пайвастшавиро хонад.

import { IntegrationGuard } from "../../../../features/integrations/shared";
import { IntegrationDocsView } from "../../../../features/integrations/views/docs-view";

export default function IntegrationDocsPage() {
  return (
    <IntegrationGuard>
      <IntegrationDocsView />
    </IntegrationGuard>
  );
}

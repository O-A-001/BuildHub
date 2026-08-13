"use client";

// Саҳифаи калидҳои API (Phase 12) — танҳо ЯК `export default`, ниг. эзоҳи
// `../page.tsx`.

import {
  INTEGRATION_PERMISSIONS,
  IntegrationGuard,
} from "../../../../features/integrations/shared";
import { IntegrationApiKeysView } from "../../../../features/integrations/views/api-keys-view";

export default function IntegrationApiKeysPage() {
  return (
    // ХОНИШ низ маҳз `manage_api_keys`-ро мегирад — ниг. эзоҳи
    // `INTEGRATION_PERMISSIONS`: рӯйхати калидҳо харитаи интегратсияҳои ширкат
    // аст ва `ApiKeyViewSet.list` ҳамин иҷозатро талаб мекунад.
    <IntegrationGuard code={INTEGRATION_PERMISSIONS.manageApiKeys}>
      <IntegrationApiKeysView />
    </IntegrationGuard>
  );
}

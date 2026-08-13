"use client";

// Саҳифаи webhook-ҳо (Phase 12) — танҳо ЯК `export default`, ниг. эзоҳи
// `../page.tsx`.

import {
  INTEGRATION_PERMISSIONS,
  IntegrationGuard,
} from "../../../../features/integrations/shared";
import { IntegrationWebhooksView } from "../../../../features/integrations/views/webhooks-view";

export default function IntegrationWebhooksPage() {
  return (
    <IntegrationGuard code={INTEGRATION_PERMISSIONS.manageWebhooks}>
      <IntegrationWebhooksView />
    </IntegrationGuard>
  );
}

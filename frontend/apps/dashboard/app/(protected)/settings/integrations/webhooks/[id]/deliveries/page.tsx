"use client";

// Журнали таҳвили як webhook-endpoint (Phase 12) — танҳо ЯК `export default`.
//
// *** ЧАРО `useParams`, НА PROP-и `params` ***
// Дар Next 15 `params`-и саҳифа Promise аст ва компоненти клиентӣ онро бо
// `use()` кушода метавонад, вале ҳамаи саҳифаҳои динамикии ин лоиҳа
// (`buildings/[buildingId]/**`) аллакай `useParams` истифода мебаранд. Ду
// намунаи параллел дар як app маънои он мебуд, ки ҳар агент бояд ҳарду
// вариантро донад.
//
// *** ЧАРО `Suspense` ***
// Қабати рӯйхат `useQueryState` дорад, ки ба `useSearchParams` такя мекунад ва
// он дар Next марзи Suspense-ро талаб мекунад — бе он `next build` дар
// prerender-и саҳифа хато медиҳад.

import { Suspense } from "react";
import { useParams } from "next/navigation";
import {
  INTEGRATION_PERMISSIONS,
  IntegrationGuard,
  IntegrationLoadingState,
} from "../../../../../../features/integrations/shared";
import { IntegrationDeliveriesView } from "../../../../../../features/integrations/views/deliveries-view";

export default function IntegrationDeliveriesPage() {
  const params = useParams<{ id: string }>();
  const endpointId = params.id ?? "";

  return (
    // Журнал иҷозати ПАСТтар мегирад: он барои ислоҳи хато лозим аст ва
    // payload дар он аллакай ниқоб шудааст (`WebhookDeliverySerializer`).
    <IntegrationGuard code={INTEGRATION_PERMISSIONS.viewDeliveries}>
      <Suspense fallback={<IntegrationLoadingState variant="panel" rows={5} />}>
        <IntegrationDeliveriesView endpointId={endpointId} />
      </Suspense>
    </IntegrationGuard>
  );
}

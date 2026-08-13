"use client";

// Саҳифаи ҷамъбасти маркази интегратсия (Phase 12).
//
// *** ДАР ИН ФАЙЛ ТАНҲО ЯК `export default` МЕМОНАД ***
// Ҳар export-и иловагӣ (ҳатто типи ёридиҳанда) `next build`-ро бо
// «Page … does not match the required types» мешиканад ва `tsc --noEmit` онро
// НАМЕБИНАД. Ҳамаи мантиқ дар `features/integrations/views/*` зиндагӣ мекунад,
// ва ин файл танҳо дарвоза + view аст.

import { IntegrationGuard } from "../../../features/integrations/shared";
import { IntegrationsOverviewView } from "../../../features/integrations/views/overview-view";

export default function IntegrationsOverviewPage() {
  return (
    <IntegrationGuard>
      <IntegrationsOverviewView />
    </IntegrationGuard>
  );
}

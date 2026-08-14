// Ҷамъбасти маркази интегратсия — `apps/integrations/views_overview.py`
// (Phase 12, §W2-E).
//
// *** ЧАРО ЯГОНА МЕТОД ДАР ФАЙЛИ ҶУДО ***
// `providers/` ва `connections/` дар ҳамон view-и backend зиндагӣ мекунанд ва
// мавҷи баъдӣ онҳоро ба ҳамин файл илова мекунад. Гузоштани `overview` ба
// `apiKeys.ts` маънои онро дошт, ки он рӯз ду файл таҳрир мешавад ва як домен
// дар ду ҷо мешинад.

import type { IntegrationOverview } from "@buildhub/types";
import { INTEGRATIONS_OVERVIEW_ROOT, type IntegrationsHttp } from "./http";

export function createIntegrationsOverviewApi(http: IntegrationsHttp) {
  return {
    /**
     * `GET /api/v1/integrations/overview/` — `integration.view`.
     *
     * Ҷавоб як объекти ҳамвор аст, на рӯйхати саҳифабандӣ — бинобар ин `get`,
     * на `getList`: `getList` дар ин ҷо `data.results`-и ҳамеша `undefined`
     * медод ва саҳифа холӣ менамуд.
     *
     * Рақамҳо ҳеҷ гоҳ дар клиент аз нав ҳисоб намешаванд: `deliveries_24h.total`
     * ба ҷамъи майдонҳои дигар баробар НЕСТ (`dropped` сутун надорад) ва
     * «ислоҳи» он дар UI танҳо рақами дурӯғ месохт.
     */
    get: () => http.get<IntegrationOverview>(INTEGRATIONS_OVERVIEW_ROOT),
  };
}

export type IntegrationsOverviewApi = ReturnType<typeof createIntegrationsOverviewApi>;

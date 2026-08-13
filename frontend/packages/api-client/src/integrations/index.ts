// API-и МАРКАЗИ ИНТЕГРАТСИЯ (Phase 12) — калидҳои API ва webhook-ҳо.
//
// Ҳамаи роҳҳо аз ЯК реша мераванд (`/api/v1/integrations/`) — фарқ аз Phase 11,
// ки чор решаи пароканда дошт. Тести `__tests__/contract.test.ts` ҳар роҳро бо
// `apps/integrations/urls.py` муқоиса мекунад.
//
// `providers/` ва `connections/` дар §W2-E илова шуданд ва ҲОЗИР васл ҳастанд:
// endpoint-и бе мизоҷ маҳз ҳамон «имконияти истифоданашуда»-ест, ки ин лоиҳа
// онро манъ мекунад.
//
// *** САРҲАДИ БЕРУНӢ (`/api/ext/v1/`) ИН ҶО НЕСТ ***
// Он бо калиди API кушода мешавад, на бо JWT-и мизи корӣ, ва мизоҷи он
// СИСТЕМАИ БЕГОНА аст. Мизи корӣ ҳеҷ гоҳ ба он намеравад: маҳз ҳамин ҷудоӣ
// боис мешавад, ки калиди фошшуда натавонад калиди нав созад ё канали
// содироти маълумот кушояд. Саҳифаи ҳуҷҷат сарҳади беруниро ТАВСИФ мекунад,
// вале ҳеҷ дархост ба он намефиристад.

import { createIntegrationsApiKeysApi } from "./apiKeys";
import { createIntegrationsConnectionsApi } from "./connections";
import { type IntegrationsHttp } from "./http";
import { createIntegrationsOverviewApi } from "./overview";
import { createIntegrationsWebhooksApi } from "./webhooks";

export function createIntegrationsApi(http: IntegrationsHttp) {
  return {
    /** `overview/` — ҷамъбасти саҳифаи асосӣ (8 `aggregate` дар як ҷавоб). */
    overview: createIntegrationsOverviewApi(http),

    /** `providers/` ва `connections/…` — каталог ва пайвандҳои ширкат. */
    connections: createIntegrationsConnectionsApi(http),

    /** `scopes/`, `api-keys/…` — каталоги доираҳо ва давраи ҳаёти калид. */
    apiKeys: createIntegrationsApiKeysApi(http),

    /** `events/`, `webhooks/…`, `deliveries/{id}/replay/`. */
    webhooks: createIntegrationsWebhooksApi(http),
  };
}

export type IntegrationsApi = ReturnType<typeof createIntegrationsApi>;

export type { IntegrationsHttp } from "./http";
export {
  INTEGRATIONS_API_KEYS_ROOT,
  INTEGRATIONS_CONNECTIONS_ROOT,
  INTEGRATIONS_DELIVERIES_ROOT,
  INTEGRATIONS_EVENTS_ROOT,
  INTEGRATIONS_IDEMPOTENCY_HEADER,
  INTEGRATIONS_OVERVIEW_ROOT,
  INTEGRATIONS_PROVIDERS_ROOT,
  INTEGRATIONS_ROOT,
  INTEGRATIONS_SCOPES_ROOT,
  INTEGRATIONS_WEBHOOKS_ROOT,
} from "./http";
export {
  createIntegrationsConnectionsApi,
  type ConnectionListParams,
  type IntegrationsConnectionsApi,
} from "./connections";
export {
  createIntegrationsOverviewApi,
  type IntegrationsOverviewApi,
} from "./overview";
export {
  createIntegrationsApiKeysApi,
  type ApiKeyListParams,
  type IntegrationsApiKeysApi,
} from "./apiKeys";
export {
  createIntegrationsWebhooksApi,
  type IntegrationsWebhooksApi,
  type WebhookDeliveryListParams,
  type WebhookListParams,
} from "./webhooks";

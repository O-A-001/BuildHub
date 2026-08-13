// Webhook-ҳо — `apps/integrations/views_webhook.py` (Phase 12, §W1-B).
//
// *** ДУ ИҶОЗАТ, НА ЯК ***
// `integration.manage_webhooks` (хатари БАЛАНД) — рӯйхат, сохтан, тағйир,
// ротатсия, санҷиш, ҳазф. `integration.view_deliveries` (хатари ПАСТ) —
// журнали таҳвил ва такрор. Ҳатто `list` иҷозати баландро мегирад: рӯйхати
// webhook-ҳо харитаи пурраи каналҳои содироти маълумоти ширкат аст.

import type {
  Paginated,
  UUID,
  WebhookDelivery,
  WebhookDeliveryFilters,
  WebhookEndpoint,
  WebhookEndpointCreateBody,
  WebhookEndpointCreated,
  WebhookEndpointListFilters,
  WebhookEndpointUpdateBody,
  WebhookEventDefinition,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import {
  INTEGRATIONS_DELIVERIES_ROOT,
  INTEGRATIONS_EVENTS_ROOT,
  INTEGRATIONS_WEBHOOKS_ROOT,
  type IntegrationsHttp,
} from "./http";

export interface WebhookListParams extends WebhookEndpointListFilters {
  page?: number;
  page_size?: number;
}

export interface WebhookDeliveryListParams extends WebhookDeliveryFilters {
  page?: number;
  page_size?: number;
}

export function createIntegrationsWebhooksApi(http: IntegrationsHttp) {
  return {
    /**
     * `GET /api/v1/integrations/events/` — каталоги 136 рӯйдод.
     *
     * Иҷозат `integration.view`. Ҷавоб МАССИВи оддист ва бо тартиби АЛИФБОӢ
     * меояд (`event_catalog_payload`), вале UI онро аз рӯи `domain` гурӯҳбандӣ
     * мекунад — 136 сатр дар як рӯйхати ҳамвор интихобнашаванда аст.
     */
    events: () => http.get<WebhookEventDefinition[]>(INTEGRATIONS_EVENTS_ROOT),

    list: (params?: WebhookListParams) =>
      http.getList<WebhookEndpoint>(INTEGRATIONS_WEBHOOKS_ROOT, params as QueryParams),

    get: (id: UUID) => http.get<WebhookEndpoint>(`${INTEGRATIONS_WEBHOOKS_ROOT}${id}/`),

    /**
     * `POST /api/v1/integrations/webhooks/` — 201 бо сирри ХОМ.
     *
     * `idempotencyKey` ҲАТМИСТ (`@idempotent("webhook_create")`,
     * `required=True`).
     *
     * URL аз дарвозаи SSRF мегузарад ва рад шудани он `422
     * webhook_url_forbidden` бо `details.reason` медиҳад — маҳз ҳамон ҷое, ки
     * UI бояд ба ҳар сабаб паёми ҶУДО дошта бошад.
     */
    create: (body: WebhookEndpointCreateBody, idempotencyKey: string) =>
      http.post<WebhookEndpointCreated>(INTEGRATIONS_WEBHOOKS_ROOT, body, idempotencyKey),

    /**
     * `PATCH /api/v1/integrations/webhooks/{id}/` — 200.
     *
     * `expected_version` дар БАДАН меравад ва ҲАТМИСТ (`LockedVersionMixin`).
     * Ин ҷо ҳеҷ `withVersion`-и худкор нест: сохти бадан ошкор аст ва
     * даъваткунанда маҷбур мешавад `row_version`-и ВОҚЕИИ хондашударо диҳад,
     * на рақами тахминӣ.
     */
    update: (id: UUID, body: WebhookEndpointUpdateBody) =>
      http.patch<WebhookEndpoint>(`${INTEGRATIONS_WEBHOOKS_ROOT}${id}/`, body),

    /**
     * `DELETE /api/v1/integrations/webhooks/{id}/` — 204.
     *
     * Soft-delete + партофтани навбати нотамом. `expected_version` хонда
     * НАМЕШАВАД, бинобар ин бадан фиристода намешавад.
     */
    remove: (id: UUID) => http.del(`${INTEGRATIONS_WEBHOOKS_ROOT}${id}/`),

    /**
     * `POST /api/v1/integrations/webhooks/{id}/rotate-secret/` — 200 бо сирри
     * НАВ.
     *
     * Сирри кӯҳна фавран мемирад: таҳвилҳои навбатӣ бо имзои нав меоянд ва
     * мизоҷ бояд `.env`-и худро ҳамон лаҳза нав кунад.
     */
    rotateSecret: (id: UUID) =>
      http.post<WebhookEndpointCreated>(
        `${INTEGRATIONS_WEBHOOKS_ROOT}${id}/rotate-secret/`
      ),

    /**
     * `POST /api/v1/integrations/webhooks/{id}/test/` — **202**, на 200.
     *
     * *** ЧАРО ИН ФАРҚ МУҲИМ АСТ ***
     * Ҷавоб сатри ВОҚЕИИ `WebhookDelivery`-ро бармегардонад, вале ҳолати он
     * дар ҳамон лаҳза одатан `pending` мебошад: task ҳанӯз ба worker
     * нарасидааст. Яъне «фиристода шуд» ДУРӮҒ мебуд — таҳвил танҳо ба навбат
     * гузошта шудааст. UI маҳз ҳаминро мегӯяд ва баъд рӯйхати таҳвилҳоро нав
     * мекунад.
     */
    test: (id: UUID) =>
      http.post<WebhookDelivery>(`${INTEGRATIONS_WEBHOOKS_ROOT}${id}/test/`),

    /**
     * `GET /api/v1/integrations/webhooks/{id}/deliveries/` —
     * `integration.view_deliveries`.
     *
     * Филтрҳо: `status` ва `event_code` (view онҳоро ДАСТӢ мехонад — ниг.
     * шарҳи `deliveries`-и `WebhookEndpointViewSet`). Ҳар параметри дигар
     * хомӯшона сарфи назар мешавад, бинобар ин UI танҳо ҳамин дуро мефиристад.
     */
    deliveries: (id: UUID, params?: WebhookDeliveryListParams) =>
      http.getList<WebhookDelivery>(
        `${INTEGRATIONS_WEBHOOKS_ROOT}${id}/deliveries/`,
        params as QueryParams
      ),

    /**
     * `POST /api/v1/integrations/deliveries/{id}/replay/` — 201.
     *
     * Таҳвили НАВ месозад; сатри кӯҳна тағйир НАМЕЁБАД (`replay_of_id`
     * занҷирро нигоҳ медорад). Барои таҳвили ҳанӯз дар навбат ё endpoint-и
     * хомӯш `422 webhook_replay_not_allowed` мебарояд.
     */
    replay: (deliveryId: UUID) =>
      http.post<WebhookDelivery>(
        `${INTEGRATIONS_DELIVERIES_ROOT}${deliveryId}/replay/`
      ),
  };
}

export type IntegrationsWebhooksApi = ReturnType<typeof createIntegrationsWebhooksApi>;

// Калидҳои API — `apps/integrations/views_api_key.py` (Phase 12, §W0-A).
//
// *** ЧАРО `update` НЕСТ ***
// Калид ТАҲРИР НАМЕШАВАД ва `ApiKeyViewSet` умуман `partial_update` надорад.
// Ивази доира ё мӯҳлат маънои онро дошт, ки ҳамон сирри кӯҳна ҳуқуқи НАВ
// мегирад — ва аудити «ин калид чӣ карда метавонист?» ба таърихи тағйирот
// вобаста мешуд. Ба ҷои он ду амали ошкор ҳаст: `revoke` ва `rotate`.
// `DELETE` низ вуҷуд надорад: сатр барои аудит зинда мемонад.

import type {
  ApiKey,
  ApiKeyCreateBody,
  ApiKeyCreated,
  ApiKeyListFilters,
  ApiKeyRevokeBody,
  IntegrationScopeDefinition,
  Paginated,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import {
  INTEGRATIONS_API_KEYS_ROOT,
  INTEGRATIONS_SCOPES_ROOT,
  type IntegrationsHttp,
} from "./http";

export interface ApiKeyListParams extends ApiKeyListFilters {
  page?: number;
  page_size?: number;
}

export function createIntegrationsApiKeysApi(http: IntegrationsHttp) {
  return {
    /**
     * `GET /api/v1/integrations/scopes/` — реестри доираҳо барои UI.
     *
     * Иҷозат `integration.view` (на `manage_api_keys`): каталог сирр надорад
     * ва саҳифаи ҳуҷҷат низ онро мехонад. Ҷавоб МАССИВи оддист — ҳеҷ
     * пагинатсия.
     */
    scopes: () => http.get<IntegrationScopeDefinition[]>(INTEGRATIONS_SCOPES_ROOT),

    /**
     * `GET /api/v1/integrations/api-keys/` — `integration.manage_api_keys`.
     *
     * ХОНИШ ҳам маҳз иҷозати ИДОРАро мегирад, на `integration.view`: ҳатто
     * рӯйхати калидҳо (ном, доира, кай истифода шуд) харитаи пурраи
     * интегратсияҳои ширкат аст.
     */
    list: (params?: ApiKeyListParams) =>
      http.getList<ApiKey>(INTEGRATIONS_API_KEYS_ROOT, params as QueryParams),

    get: (id: UUID) => http.get<ApiKey>(`${INTEGRATIONS_API_KEYS_ROOT}${id}/`),

    /**
     * `POST /api/v1/integrations/api-keys/` — 201 бо сатри ХОМИ калид.
     *
     * `idempotencyKey` ҲАТМИСТ: view `@idempotent("api_key_create")` дорад ва
     * дар он `required=True`. Бе сарлавҳа ҷавоб `400 idempotency_key_missing`
     * мешавад — ва ин қасдан аст, зеро такрори шабакавӣ як эътимодномаи ДУЮМи
     * доимӣ месохт.
     *
     * Ҷавоб ягона ҷоест, ки `key`-и хом бармегардад. Ҳамон дархостро такрор
     * кардан ҳамон ҷавобро медиҳад (record-и идемпотентӣ), вале сирр дар база
     * ҳеҷ гоҳ нест — он аз кэши ҷавоб меояд ва пас аз TTL нопадид мешавад.
     */
    create: (body: ApiKeyCreateBody, idempotencyKey: string) =>
      http.post<ApiKeyCreated>(INTEGRATIONS_API_KEYS_ROOT, body, idempotencyKey),

    /**
     * `POST /api/v1/integrations/api-keys/{id}/revoke/` — 200.
     *
     * Гузариш якҷониба аст: калиди бекоршуда ҳеҷ гоҳ эҳё намешавад. Сабаб
     * ихтиёрист (`ApiKeyRevokeSerializer.reason` пешфарзи сатри холӣ дорад),
     * вале UI онро ҲАТМӢ мекунад — журнали холии «кӣ чаро кушт» бефоида аст.
     */
    revoke: (id: UUID, body: ApiKeyRevokeBody = {}) =>
      http.post<ApiKey>(`${INTEGRATIONS_API_KEYS_ROOT}${id}/revoke/`, body),

    /**
     * `POST /api/v1/integrations/api-keys/{id}/rotate/` — 201 бо калиди НАВ.
     *
     * Калиди кӯҳна ФАВРАН мемирад (сервер онро дар ҳамон транзаксия бекор
     * мекунад) ва калиди нав `rotated_from_id`-ро мегирад. Ин ҷо
     * `@idempotent` НЕСТ — сарлавҳа фиристода намешавад, вагарна он хомӯшона
     * сарфи назар мешуд ва хонанда фикр мекард, ки ҳимоя ҳаст.
     */
    rotate: (id: UUID) =>
      http.post<ApiKeyCreated>(`${INTEGRATIONS_API_KEYS_ROOT}${id}/rotate/`),
  };
}

export type IntegrationsApiKeysApi = ReturnType<typeof createIntegrationsApiKeysApi>;

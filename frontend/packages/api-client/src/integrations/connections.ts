// Provider-ҳо ва пайвандҳои ширкат — `apps/integrations/views_overview.py`
// (Phase 12, §W2-E).
//
// *** ДУ ИҶОЗАТИ ҶУДО ДАР ЯК ЗАХИРА ***
// `list`/`retrieve` → `integration.view`; `create`/`partial_update`/`destroy`
// → `integration.manage`. Ин марз қасдан аст: директор бояд битавонад бинад,
// ки интегратсияҳо зиндаанд, бе он ки ҳуқуқи тағйир додани онҳоро гирад.
//
// *** ҲОЛАТ ҲИСОБ МЕШАВАД, НА ЭЪЛОН ***
// Ҷавоб се майдони ҳолат дорад (`status`, `requested_status`, `status_reason`)
// ва мизоҷ ҳеҷ гоҳ якеро аз дигаре ҳисоб намекунад — ниг. типи
// `CompanyIntegration`.

import type {
  CompanyIntegration,
  CompanyIntegrationCreateBody,
  CompanyIntegrationListFilters,
  CompanyIntegrationUpdateBody,
  Paginated,
  ProviderDefinition,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import {
  INTEGRATIONS_CONNECTIONS_ROOT,
  INTEGRATIONS_PROVIDERS_ROOT,
  type IntegrationsHttp,
} from "./http";

export interface ConnectionListParams extends CompanyIntegrationListFilters {
  page?: number;
  page_size?: number;
}

export function createIntegrationsConnectionsApi(http: IntegrationsHttp) {
  return {
    /**
     * `GET /api/v1/integrations/providers/` — `integration.view`.
     *
     * Ҷавоб МАССИВи оддист (`APIView`, бе пагинатсия) ва тартиби он тартиби
     * РЕЕСТР аст, на алифбоӣ: webhook аввал меистад, зеро вай роҳи зудтарин ба
     * натиҷа мебарад ва UI онро якум нишон медиҳад.
     */
    providers: () => http.get<ProviderDefinition[]>(INTEGRATIONS_PROVIDERS_ROOT),

    /** `GET /api/v1/integrations/connections/` — `integration.view`. */
    list: (params?: ConnectionListParams) =>
      http.getList<CompanyIntegration>(
        INTEGRATIONS_CONNECTIONS_ROOT,
        params as QueryParams
      ),

    get: (id: UUID) =>
      http.get<CompanyIntegration>(`${INTEGRATIONS_CONNECTIONS_ROOT}${id}/`),

    /**
     * `POST /api/v1/integrations/connections/` — 201, `integration.manage`.
     *
     * `idempotencyKey` ҲАТМИСТ (`@idempotent("integration_connection_create")`).
     *
     * Ду хатои маъмул ва ҳарду ҷудо: `provider_code`-и ношинос `422`
     * (`reason: "unknown_provider"`), такрори provider `409`
     * (`reason: "duplicate"`) — дуюмӣ маънои «сатри мавҷударо таҳрир кун»-ро
     * дорад, на «баданро ислоҳ кун».
     */
    create: (body: CompanyIntegrationCreateBody, idempotencyKey: string) =>
      http.post<CompanyIntegration>(INTEGRATIONS_CONNECTIONS_ROOT, body, idempotencyKey),

    /**
     * `PATCH /api/v1/integrations/connections/{id}/` — 200, `integration.manage`.
     *
     * `expected_version` дар БАДАН меравад ва ҲАТМИСТ (`LockedVersionMixin`);
     * версияи кӯҳна `409` медиҳад. `provider_code` тағйирнопазир аст ва дар
     * бадан умуман вуҷуд надорад.
     */
    update: (id: UUID, body: CompanyIntegrationUpdateBody) =>
      http.patch<CompanyIntegration>(`${INTEGRATIONS_CONNECTIONS_ROOT}${id}/`, body),

    /**
     * `DELETE /api/v1/integrations/connections/{id}/` — 204, `integration.manage`.
     *
     * Soft-delete. Калидҳо ва endpoint-ҳо ДАСТ НАМЕХӮРАНД: пайванд танҳо
     * эъломияи танзимот аст, на соҳиби объектҳои корӣ. `expected_version`
     * хонда намешавад, бинобар ин бадан фиристода намешавад.
     */
    remove: (id: UUID) => http.del(`${INTEGRATIONS_CONNECTIONS_ROOT}${id}/`),
  };
}

export type IntegrationsConnectionsApi = ReturnType<typeof createIntegrationsConnectionsApi>;

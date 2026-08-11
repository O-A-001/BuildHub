// Профили худи муштарӣ — `GET/PATCH /portal/me/` (Phase 9.1).

import type { CustomerPortalMe, CustomerPortalMeUpdateBody } from "@buildhub/types";
import { PORTAL_ROOT, type CustomerPortalHttp } from "./http";

const ME = `${PORTAL_ROOT}me/`;

export function createPortalMeApi(http: CustomerPortalHttp) {
  return {
    /** Профил + танзимоти огоҳинома + шумораи объектҳо. */
    get(): Promise<CustomerPortalMe> {
      return http.get<CustomerPortalMe>(ME);
    },

    /**
     * Забон ва огоҳиномаҳо — ЯГОНА бахши таҳриршавандаи профил.
     *
     * *** ЧАРО ИН ҶО `expectedVersion` НЕСТ ***
     * `PortalMeUpdateSerializer` онро эълон НАКАРДААСТ: view худаш
     * `profile.bump_version()` мекунад ва ҳеҷ `lock_and_check` намегузарад.
     * Илова кардани майдони эълоннашуда ба бадан чизе тағйир намедод, вале
     * дар код ваъдаи дурӯғи «ин ҷо optimistic locking ҳаст» месохт.
     *
     * Бадани ХОЛӢ 400 мегирад (`validate` -и serializer) — саҳифа бояд
     * танҳо ҳангоми тағйири воқеӣ фиристад.
     */
    patch(body: CustomerPortalMeUpdateBody): Promise<CustomerPortalMe> {
      return http.patch<CustomerPortalMe>(ME, body);
    },
  };
}

export type PortalMeApi = ReturnType<typeof createPortalMeApi>;

// API-и портали муштарӣ (Phase 9) — ҳоло ТАНҲО auth ва `me`.
//
// Backend-и Phase 9 дар мавҷи оянда сохта мешавад; ин ҷо танҳо мизоҷ тайёр
// карда мешавад, то shell-и `apps/customer-portal` дар як ҷои марказӣ роҳҳоро
// бинад, на дар ҳар компонент `fetch`-и дастӣ.

import type {
  CustomerPortalActivateBody,
  CustomerPortalLoginBody,
  CustomerPortalMe,
  CustomerPortalRefreshResponse,
  CustomerPortalSessionResponse,
} from "@buildhub/types";
import { PORTAL_ROOT, type CustomerPortalHttp } from "./http";

export function createCustomerPortalApi(http: CustomerPortalHttp) {
  return {
    /** `POST /portal/auth/login/` — cookie-и `bh_portal_refresh` мегузорад. */
    login: (body: CustomerPortalLoginBody) =>
      http.post<CustomerPortalSessionResponse>(`${PORTAL_ROOT}auth/login/`, body),

    /**
     * `POST /portal/auth/refresh/` — бадан ХОЛӢ аст: токени refresh дар
     * cookie-и HttpOnly меравад ва браузер онро худаш мефиристад
     * (`credentials: "include"` дар `ApiClient`).
     */
    refresh: () =>
      http.post<CustomerPortalRefreshResponse>(`${PORTAL_ROOT}auth/refresh/`, {}),

    /** `POST /portal/auth/logout/` — cookie-и refresh-ро дар сервер мекушад. */
    logout: () => http.post<void>(`${PORTAL_ROOT}auth/logout/`, {}),

    /**
     * `POST /portal/auth/activate/` — token аз истиноди SMS + пароли нав.
     * Дар ҷавоб ҳамон session-и вуруд меояд, бинобар ин харидор пас аз
     * фаъолсозӣ бори дуюм вуруд намекунад.
     */
    activate: (body: CustomerPortalActivateBody) =>
      http.post<CustomerPortalSessionResponse>(`${PORTAL_ROOT}auth/activate/`, body),

    /** `GET /portal/me/` — профил + ширкат + ҷамъбасти кӯтоҳ. */
    me: () => http.get<CustomerPortalMe>(`${PORTAL_ROOT}me/`),
  };
}

export type CustomerPortalApi = ReturnType<typeof createCustomerPortalApi>;

export type { CustomerPortalHttp } from "./http";
export { PORTAL_ROOT } from "./http";

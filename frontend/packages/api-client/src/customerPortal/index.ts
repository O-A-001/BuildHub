// API-и домени портали муштарӣ (Phase 9.1–9.2).
//
// Ду сарҳад дар як домен:
//   * `login`/`activate`/`refresh`/`logout`/`me`/`properties` — он чи
//     МУШТАРӢ мебинад (`/portal/…`, `IsCustomerMembership`);
//   * `staff.*` — мизи кории КОРМАНД (`/customers/…`, RBAC-и `customers.*`).
//
// Ҳарду аз ЯК seam мегузаранд, вале ҳеҷ гоҳ дар як саҳифа истифода
// намешаванд: `apps/customer-portal` танҳо гурӯҳи аввалро даъват мекунад.

import type {
  CustomerPortalActivateBody,
  CustomerPortalLoginBody,
  CustomerPortalRefreshResponse,
  CustomerPortalSessionResponse,
} from "@buildhub/types";
import { PORTAL_ROOT, type CustomerPortalHttp } from "./http";
import { createPortalMeApi } from "./me";
import { createPortalPropertiesApi } from "./properties";
import { createStaffCustomerPortalApi } from "./staff";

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
     * `POST /portal/auth/activate/` — token аз истиноди даъват + пароли нав.
     * Дар ҷавоб ҳамон session-и вуруд меояд, бинобар ин харидор пас аз
     * фаъолсозӣ бори дуюм вуруд намекунад.
     */
    activate: (body: CustomerPortalActivateBody) =>
      http.post<CustomerPortalSessionResponse>(`${PORTAL_ROOT}auth/activate/`, body),

    /** `GET/PATCH /portal/me/` — профил, забон ва огоҳиномаҳо. */
    me: createPortalMeApi(http),

    /** `GET /portal/properties/` ва `…/{id}/` — «квартираҳои ман». */
    properties: createPortalPropertiesApi(http),

    /** Мизи кории корманд — `/customers/…`. */
    staff: createStaffCustomerPortalApi(http),
  };
}

export type CustomerPortalApi = ReturnType<typeof createCustomerPortalApi>;

export type { CustomerPortalHttp } from "./http";
export { PORTAL_ROOT, STAFF_ROOT } from "./http";
export { createPortalMeApi, type PortalMeApi } from "./me";
export { createPortalPropertiesApi, type PortalPropertiesApi } from "./properties";
export {
  createStaffCustomerPortalApi,
  createStaffCustomerPropertiesApi,
  createStaffCustomersApi,
  type StaffCustomerPortalApi,
} from "./staff";

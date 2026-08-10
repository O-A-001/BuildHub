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
import {
  createPortalBalanceApi,
  createPortalContractsApi,
  createPortalDocumentsApi,
  createPortalInstallmentsApi,
  createPortalPaymentProofsApi,
  createPortalPaymentsApi,
} from "./billing";
import { PORTAL_ROOT, type CustomerPortalHttp } from "./http";
import { createPortalMeApi } from "./me";
import { createPortalProgressApi } from "./progress";
import { createPortalPropertiesApi } from "./properties";
import { createPortalNotificationsApi, createPortalRequestsApi } from "./requests";
import { createStaffCustomerPortalApi } from "./staff";
import { createPortalUploadsApi } from "./uploads";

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

    /** `GET /portal/contracts/` — «шартномаҳои ман» (9.3). */
    contracts: createPortalContractsApi(http),

    /** `GET /portal/documents/` + `…/download/` — ҳуҷҷатҳои дастрас (9.3). */
    documents: createPortalDocumentsApi(http),

    /** `GET /portal/installments/` — нақша + ҷадвал + ҷамъбаст (9.4). */
    installments: createPortalInstallmentsApi(http),

    /** `GET /portal/payments/` + `…/receipt/` — таърихи пардохт (9.5). */
    payments: createPortalPaymentsApi(http),

    /** `GET/POST /portal/payment-proofs/` — ЯГОНА амали навиштани муштарӣ. */
    paymentProofs: createPortalPaymentProofsApi(http),

    /** `GET /portal/balance/` — тавозун аз СЕРВЕР (§42). */
    balance: createPortalBalanceApi(http),

    /** `GET /portal/progress/` — лентаи навсозиҳои сохтмон (9.6). */
    progress: createPortalProgressApi(http),

    /** `/portal/requests/` — дархостҳо ва мукотиба (9.7). */
    requests: createPortalRequestsApi(http),

    /** `/portal/notifications/` — огоҳиномаҳои in-app (9.7, §117). */
    notifications: createPortalNotificationsApi(http),

    /**
     * `/portal/uploads/` — presign/complete-и файли МУШТАРӢ.
     *
     * Ягона роҳи боркунӣ дар портал: backend файлро бо `uploaded_by` ва
     * `category` месанҷад, бинобар ин роҳи кормандии `/files/` дигар кор
     * намекунад.
     */
    uploads: createPortalUploadsApi(http),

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
export {
  createPortalBalanceApi,
  createPortalContractsApi,
  createPortalDocumentsApi,
  createPortalInstallmentsApi,
  createPortalPaymentProofsApi,
  createPortalPaymentsApi,
  type PortalBalanceApi,
  type PortalContractsApi,
  type PortalDocumentsApi,
  type PortalInstallmentsApi,
  type PortalPaymentProofsApi,
  type PortalPaymentsApi,
} from "./billing";
export { createPortalProgressApi, type PortalProgressApi } from "./progress";
export {
  createPortalNotificationsApi,
  createPortalRequestsApi,
  type PortalNotificationsApi,
  type PortalRequestsApi,
} from "./requests";
export {
  createStaffProgressPublicationsApi,
  type StaffProgressPublicationsApi,
} from "./staffProgress";
export { createStaffRequestsApi, type StaffRequestsApi } from "./staffRequests";
export { createPortalUploadsApi, type PortalUploadsApi } from "./uploads";
export {
  createStaffContractsApi,
  createStaffDocumentsApi,
  createStaffInstallmentPlansApi,
  createStaffPaymentProofsApi,
  createStaffPaymentsApi,
  type StaffContractsApi,
  type StaffDocumentsApi,
  type StaffInstallmentPlansApi,
  type StaffPaymentProofsApi,
  type StaffPaymentsApi,
} from "./staffBilling";

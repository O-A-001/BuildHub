// Мизи кории КОРМАНД: дархостҳои муштарӣ — `/customers/requests/`
// (Phase 9.7).
//
// *** ҲАМОН СЕ ҚОИДА ***
// иҷозат барои ҳар action (`customers.view` барои хониш,
// `customers.manage_requests` барои навиштан), `expected_version` барои ҳар
// mutation, ва `DELETE` = soft-delete бо версия.
//
// *** ЧАРО `messages` ВЕРСИЯ НАМЕБАРАД ***
// `CustomerRequestMessageCreateSerializer` танҳо `body` ва `files` дорад:
// паём сатри НАВ месозад ва сатри мавҷударо тағйир намедиҳад. Ҳамин қоида
// дар `read` низ кор мекунад — он ҳисобкунакҳоро дар service нав мекунад.

import type {
  Paginated,
  StaffCustomerRequest,
  StaffRequestAssignBody,
  StaffRequestCreateBody,
  StaffRequestFilters,
  StaffRequestMessage,
  StaffRequestMessageCreateBody,
  StaffRequestStatusHistory,
  StaffRequestTransitionBody,
  StaffRequestUpdateBody,
  UUID,
} from "@buildhub/types";
import { STAFF_ROOT, type CustomerPortalHttp } from "./http";

const REQUESTS = `${STAFF_ROOT}requests/`;

function requestPath(requestId: UUID): string {
  return `${REQUESTS}${requestId}/`;
}

export function createStaffRequestsApi(http: CustomerPortalHttp) {
  return {
    list(params?: StaffRequestFilters): Promise<Paginated<StaffCustomerRequest>> {
      return http.getList<StaffCustomerRequest>(REQUESTS, { ...params });
    },

    get(requestId: UUID): Promise<StaffCustomerRequest> {
      return http.get<StaffCustomerRequest>(requestPath(requestId));
    },

    /**
     * Дархост аз номи муштарӣ (занг, вохӯрӣ, мактуб).
     *
     * Маҳдудияти шабонарӯзии §56 ба ин роҳ ТААЛЛУҚ НАДОРАД — он худсарпоии
     * порталро мебандад, на кори корманд.
     */
    create(body: StaffRequestCreateBody): Promise<StaffCustomerRequest> {
      return http.post<StaffCustomerRequest>(REQUESTS, body);
    },

    update(
      requestId: UUID,
      body: StaffRequestUpdateBody,
      expectedVersion: number
    ): Promise<StaffCustomerRequest> {
      return http.patch<StaffCustomerRequest>(
        requestPath(requestId),
        http.withVersion(body, expectedVersion)
      );
    },

    remove(requestId: UUID, expectedVersion: number): Promise<void> {
      return http.del(requestPath(requestId), http.withVersion({}, expectedVersion));
    },

    /** `GET …/messages/` — мукотибаи пурра (бо `read_by_*_at`). */
    messages(requestId: UUID): Promise<Paginated<StaffRequestMessage>> {
      return http.getList<StaffRequestMessage>(`${requestPath(requestId)}messages/`, {});
    },

    /** `POST …/messages/` — ҷавоби корманд ба МУШТАРӢ. */
    sendMessage(
      requestId: UUID,
      body: StaffRequestMessageCreateBody
    ): Promise<StaffRequestMessage> {
      return http.post<StaffRequestMessage>(`${requestPath(requestId)}messages/`, body);
    },

    /** `POST …/read/` — паёмҳои муштарӣ хондашуда мешаванд. */
    read(requestId: UUID): Promise<StaffCustomerRequest> {
      return http.post<StaffCustomerRequest>(`${requestPath(requestId)}read/`, {});
    },

    /** `POST …/assign/` — `assigned_to: null` таъинотро мегирад. */
    assign(
      requestId: UUID,
      body: StaffRequestAssignBody,
      expectedVersion: number
    ): Promise<StaffCustomerRequest> {
      return http.post<StaffCustomerRequest>(
        `${requestPath(requestId)}assign/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** `POST …/transition/` — матритсаи гузариш дар backend аст. */
    transition(
      requestId: UUID,
      body: StaffRequestTransitionBody,
      expectedVersion: number
    ): Promise<StaffCustomerRequest> {
      return http.post<StaffCustomerRequest>(
        `${requestPath(requestId)}transition/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** `GET …/history/` — таърихи APPEND-ONLY-и ҳолат. */
    history(requestId: UUID): Promise<StaffRequestStatusHistory[]> {
      return http.get<StaffRequestStatusHistory[]>(`${requestPath(requestId)}history/`);
    },
  };
}

export type StaffRequestsApi = ReturnType<typeof createStaffRequestsApi>;

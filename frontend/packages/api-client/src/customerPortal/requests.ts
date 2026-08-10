// Дархостҳо ва огоҳиномаҳои портали МУШТАРӢ (Phase 9.7) — `/portal/…`.
//
// *** ЧАРО ҲЕҶ `update`/`remove` НЕСТ ***
// `PortalRequestViewSet.http_method_names` = `["get", "post", "head",
// "options"]`. Паёми фиристодашуда таърих аст ва таҳрири он маънои иваз
// кардани матнеро дошт, ки корманд аллакай дида истодааст. Бекор кардан амали
// ОШКОРИ `cancel/` мебошад ва танҳо аз ҳолати `open` мегузарад (матритсаи
// `CUSTOMER_TRANSITIONS` дар backend аст — ин ҷо ТАКРОР намешавад).
//
// *** ДУ ҚАБАТИ МАҲДУДИЯТ ДАР BACKEND ***
// `throttle_scope_map` сатили лаҳзавӣ ва `check_rate_limit` ҳадди КОРИИ
// шабонарӯзӣ (§56). Ҳарду 429 бо коди домении `customer_request_rate_limited`
// медиҳанд — UI бояд маҳз ҳамин кодро ба ҷумлаи фаҳмо табдил диҳад, на ба
// «хатои номаълум».
//
// *** ОГОҲИНОМА: КАЛИД `payload` АСТ ***
// Дар ҷавоб майдони маълумот `payload` ном дорад, на `data` (`data` номи
// захирашудаи DRF аст). Ниг. `packages/types/src/customerPortal/notification.ts`.

import type {
  CreateMessageBody,
  CreateRequestBody,
  CustomerRequestCancelBody,
  CustomerRequestDetail,
  CustomerRequestFilters,
  CustomerRequestListItem,
  CustomerRequestMessage,
  NotificationReadAllResult,
  Paginated,
  PortalNotification,
  PortalNotificationFilters,
  UnreadCount,
  UUID,
} from "@buildhub/types";
import { PORTAL_ROOT, type CustomerPortalHttp } from "./http";

const REQUESTS = `${PORTAL_ROOT}requests/`;
const NOTIFICATIONS = `${PORTAL_ROOT}notifications/`;

function requestPath(requestId: UUID): string {
  return `${REQUESTS}${requestId}/`;
}

/** `/portal/requests/` — рӯйхат, сохтан, мукотиба, бекор кардан. */
export function createPortalRequestsApi(http: CustomerPortalHttp) {
  return {
    list(params?: CustomerRequestFilters): Promise<Paginated<CustomerRequestListItem>> {
      return http.getList<CustomerRequestListItem>(REQUESTS, { ...params });
    },

    get(requestId: UUID): Promise<CustomerRequestDetail> {
      return http.get<CustomerRequestDetail>(requestPath(requestId));
    },

    /**
     * Сохтани дархости нав. `expected_version` НЕСТ — сатр ҳанӯз вуҷуд
     * надорад.
     *
     * Дар ҳолати гузаштан аз ҳадди шабонарӯзӣ backend 429 бо
     * `customer_request_rate_limited` медиҳад.
     */
    create(body: CreateRequestBody): Promise<CustomerRequestDetail> {
      return http.post<CustomerRequestDetail>(REQUESTS, body);
    },

    /** `GET …/{id}/messages/` — мукотиба бо тартиби `created_at`. */
    messages(requestId: UUID): Promise<Paginated<CustomerRequestMessage>> {
      return http.getList<CustomerRequestMessage>(`${requestPath(requestId)}messages/`, {});
    },

    /** `POST …/{id}/messages/` — паёми нав (+ замимаҳои аллакай боршуда). */
    sendMessage(requestId: UUID, body: CreateMessageBody): Promise<CustomerRequestMessage> {
      return http.post<CustomerRequestMessage>(`${requestPath(requestId)}messages/`, body);
    },

    /**
     * `POST …/{id}/read/` — ҳамаи паёмҳои корманд хондашуда мешаванд.
     *
     * Бадан НАДОРАД: `read` ҳолати сатрро иваз намекунад ва версия намегирад
     * (backend `expected_version`-ро эълон накардааст).
     */
    read(requestId: UUID): Promise<CustomerRequestDetail> {
      return http.post<CustomerRequestDetail>(`${requestPath(requestId)}read/`, {});
    },

    /**
     * `POST …/{id}/cancel/` — ЯГОНА гузариши муштарӣ ва танҳо аз `open`.
     * Версия ҲАТМист: ин mutation-и сатри versioned аст.
     */
    cancel(
      requestId: UUID,
      body: CustomerRequestCancelBody,
      expectedVersion: number
    ): Promise<CustomerRequestDetail> {
      return http.post<CustomerRequestDetail>(
        `${requestPath(requestId)}cancel/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

/** `/portal/notifications/` — огоҳиномаҳои ХУДИ корбар (§117). */
export function createPortalNotificationsApi(http: CustomerPortalHttp) {
  return {
    list(params?: PortalNotificationFilters): Promise<Paginated<PortalNotification>> {
      return http.getList<PortalNotification>(NOTIFICATIONS, { ...params });
    },

    /**
     * `GET …/unread-count/` — рақам аз СЕРВЕР.
     *
     * Роҳи собит аст ва DRF онро ПЕШ аз route-и `{pk}` мегузорад
     * (`detail=False`), бинобар ин «unread-count» ҳеҷ гоҳ ҳамчун ID хонда
     * намешавад.
     */
    unreadCount(): Promise<UnreadCount> {
      return http.get<UnreadCount>(`${NOTIFICATIONS}unread-count/`);
    },

    /** `POST …/{id}/read/` — як огоҳинома. */
    read(notificationId: UUID): Promise<PortalNotification> {
      return http.post<PortalNotification>(`${NOTIFICATIONS}${notificationId}/read/`, {});
    },

    /** `POST …/read-all/` — ҳама; ҷавоб шумораи сатрҳои тағйирёфта аст. */
    readAll(): Promise<NotificationReadAllResult> {
      return http.post<NotificationReadAllResult>(`${NOTIFICATIONS}read-all/`, {});
    },
  };
}

export type PortalRequestsApi = ReturnType<typeof createPortalRequestsApi>;
export type PortalNotificationsApi = ReturnType<typeof createPortalNotificationsApi>;

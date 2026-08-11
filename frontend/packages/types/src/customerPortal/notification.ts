// Огоҳиномаҳои in-app-и портали муштарӣ (Phase 9.7, §117).
//
// *** САРЧАШМАИ ҲАҚИҚАТ ***
// `backend/apps/portal/serializers_portal_request.py`
// (`PortalNotificationSerializer`, `PortalNotificationCountSerializer`,
// `PortalNotificationReadAllSerializer`) ва
// `backend/apps/notifications/models.py` (`Notification.Status`).
//
// *** ДОМИ КАЛИД: `payload`, НА `data` ***
// Дар ҷавоби портал майдони маълумот `payload` ном дорад. Сабаб дар худи
// backend навишта шудааст: `data` номи ЗАХИРАШУДАИ `serializers.Serializer`
// мебошад (`serializer.data`) ва майдони ҳамном қарордоди синфи асосиро
// мепӯшонд — ҳамон доми `PortalFloorRefSerializer.label`. Ҳар кӯшиши хондани
// `notification.data` дар frontend `undefined` медиҳад.
//
// *** ЧАРО `body` НЕСТ ***
// `portal.notifications` матни озодро ҳамеша холӣ мегузорад: он метавонист
// ёддошти дохилӣ ё сабаби рад дошта бошад. Ба муштарӣ танҳо `title`-и
// СТАТИКИИ рӯйдод меравад ва тафсилот аз REST-и муҳофизатшуда гирифта
// мешавад.

import type { ISODateTime, UUID } from "../index";

/**
 * Ҳолати огоҳинома — `Notification.Status` (танҳо ду қимат).
 *
 * ТАРТИБ ҳамон тартиби Python аст.
 */
export const PORTAL_NOTIFICATION_STATUSES = ["unread", "read"] as const;

export type PortalNotificationStatus = (typeof PORTAL_NOTIFICATION_STATUSES)[number];

/**
 * Як огоҳиномаи in-app — `PortalNotificationSerializer`.
 *
 * `type` коди рӯйдод аст (`portal.progress.updated`, `portal.request.replied`
 * ва ғ.) ва ҳеҷ гоҳ ба экран намебарояд: он танҳо барои интихоби нишона ва
 * истиноди дохилӣ истифода мешавад. Матн ҳамеша `title`-и тарҷумашуда ё
 * худи `title`-и сервер аст.
 */
export interface PortalNotification {
  id: UUID;
  type: string;
  title: string;
  status: PortalNotificationStatus;
  created_at: ISODateTime;
  read_at: ISODateTime | null;
  /**
   * Маълумоти ҳамроҳ — калид `payload` аст, на `data` (ниг. эзоҳи модул).
   *
   * Мазмуни он аз `scrub_notification_data` мегузарад: танҳо калидҳои
   * бехатар ва ID-ҳо (`*_id`/`*_ids`) мемонанд. Ҳеҷ гоҳ маблағ, ном ё матни
   * дохилӣ дар он нест — вале UI ҳам набояд онро хом чоп кунад.
   */
  payload: Record<string, unknown>;
}

/**
 * Ҷавоби `GET /portal/notifications/unread-count/` —
 * `PortalNotificationCountSerializer`.
 *
 * Шумора аз СЕРВЕР меояд: клиент рӯйхатро намешуморад, вагарна саҳифаи дуюм
 * рақами дигар медод (§42).
 */
export interface UnreadCount {
  count: number;
}

/**
 * Ҷавоби `POST /portal/notifications/read-all/` —
 * `PortalNotificationReadAllSerializer`.
 *
 * `updated` шумораи сатрҳои ВОҚЕАН тағйирёфта аст. Пас аз ин амал шумораи
 * хонданашуда сифр мешавад — экран онро аз нав НАМЕПУРСАД, балки ҳамон
 * сифрро мегузорад.
 */
export interface NotificationReadAllResult {
  updated: number;
}

/** Филтрҳои `GET /portal/notifications/` (`filterset_fields`-и viewset). */
export interface PortalNotificationFilters {
  status?: PortalNotificationStatus;
  /** Коди рӯйдод (`portal.request.replied` ва ғ.). */
  type?: string;
  /** ТАНҲО `created_at` (бо `-` барои тартиби баръакс). */
  ordering?: string;
  page?: number;
  page_size?: number;
}

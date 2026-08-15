// API-и МАРКАЗИ ОГОҲИНОМА (Phase 14) — рӯйхат, хондан, танзимот ва реестри
// каналҳо.
//
// Тести `__tests__/contract.test.ts` ҳар роҳ ва ҳар рӯйхатро бо
// `backend/apps/notifications/*.py` муқоиса мекунад.
//
// *** ИН ДОМЕН ОГОҲИНОМАИ ПОРТАЛРО ИВАЗ НАМЕКУНАД ***
// `client.customerPortal.notifications` сарҳади МУШТАРИИ берунист
// (`/api/v1/portal/notifications/`) ва он `unread-count/` ва `read-all/`-и
// ХУДРО дорад. Ин ҷо сарҳади КОРМАНДи дохилист (`/api/v1/notifications/`) ва
// он ду сарҳадро НАДОРАД — фарқ дар docstring-и ҳар метод ошкоро навишта
// шудааст, то касе онҳоро як хел нашуморад.

import type {
  Notification,
  NotificationChannelRegistry,
  NotificationFilterCapability,
  NotificationListFilters,
  NotificationPreference,
  NotificationPreferenceUpsertBody,
  Paginated,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { createMessageBulkApi } from "./bulk";
import {
  fallbackChannelRegistry,
  probeParams,
  readChannelRegistry,
  readProbe,
  readProbeError,
} from "./capability";
import {
  NOTIFICATIONS_ROOT,
  NOTIFICATION_CHANNELS_ROOT,
  NOTIFICATION_PREFERENCES_ROOT,
  notificationDetailPath,
  notificationReadPath,
  type NotificationsHttp,
} from "./http";

/**
 * Ҳадди ЯК даъвати «ҳамаро хондан».
 *
 * *** ЧАРО ҲАД ЛОЗИМ АСТ ***
 * Backend сарҳади `read-all/` НАДОРАД (ниг. `markAllRead`), бинобар ин мизоҷ
 * ҳар сатрро ҷудогона мехонад. Бе ҳад корбари сесадсатра сесад дархости
 * баробар мефиристод ва throttle-и ширкатро барои ҳамаи ҳамкорон мебаст.
 * Ҳадди 100 як саҳифаи калон аст ва такрори тугма боқимондаро мегирад — тугма
 * ҳамон рақами боқимондаро низ нишон медиҳад.
 */
export const NOTIFICATIONS_MARK_ALL_LIMIT = 100;

/** Натиҷаи «ҳамаро хондан» — ҳамеша ОШКОР, ҳеҷ гоҳ `void`. */
export interface NotificationsMarkAllResult {
  /** Чанд сатр воқеан хонда шуд. */
  marked: number;
  /** Чанд сатр аз ҳад берун монд; `0` = ҳамааш гирифта шуд. */
  skipped: number;
}

export function createNotificationsApi(http: NotificationsHttp) {
  /**
   * Ҷавоби санҷиши қобилият — як бор дар як instance ҳисоб мешавад.
   *
   * КЭШИ INSTANCE, на модул: кэши модулӣ байни ду тест зинда мемонд ва тести
   * дуюм ҳолати тести якумро мерос мегирифт. `ApiClient` як instance дар як
   * барнома дорад, бинобар ин фарқи амалӣ нест.
   */
  let capability: Promise<NotificationFilterCapability> | null = null;

  const filterCapability = (): Promise<NotificationFilterCapability> => {
    if (capability === null) {
      capability = http
        .getList<Notification>(NOTIFICATIONS_ROOT, probeParams())
        .then(readProbe, readProbeError);
    }
    return capability;
  };

  const list = (params?: NotificationListFilters): Promise<Paginated<Notification>> =>
    http.getList<Notification>(NOTIFICATIONS_ROOT, params as QueryParams);

  return {
    /**
     * `GET /api/v1/notifications/` — огоҳиномаҳои ХУДИ корбар.
     *
     * Сарҳад `filter(recipient=request.user)` мекунад, яъне ҳатто соҳиби
     * ширкат огоҳиномаи каси дигарро намебинад. Иҷозат `notification.view`.
     *
     * *** ФИЛТРҲО МЕТАВОНАНД НАДИДА ГИРИФТА ШАВАНД ***
     * `status` ва `type` ба сарҳад фиристода мешаванд, вале `views.py` ҳоло
     * `filterset_fields` надорад ва DRF параметри ношиносро хомӯшона мепартояд.
     * Пеш аз ваъда додани филтр ҳатман `filterCapability()` даъват шавад.
     */
    list,

    /** `GET /api/v1/notifications/{id}/`. */
    get: (id: string): Promise<Notification> =>
      http.get<Notification>(notificationDetailPath(id)),

    /**
     * `POST /api/v1/notifications/{id}/read/` — сатри навшударо бармегардонад.
     *
     * Такрор безарар аст (`services.mark_read` идемпотент аст), вале калиди
     * ихтиёрӣ ҳамоно фиристода мешавад: ҳалқаи «ҳамаро хондан» аз ҳамин метод
     * сохта мешавад ва такрори шабакавии он даҳҳо дархости беҳударо медод.
     */
    read: (id: string, idempotencyKey?: string): Promise<Notification> =>
      http.post<Notification>(notificationReadPath(id), undefined, idempotencyKey),

    /**
     * «Ҳамаро хондан» — ҲАЛҚАИ МИЗОҶ, на як сарҳад.
     *
     * *** ҚАРЗИ ОШКОР ***
     * `NotificationViewSet` ягона амали `read`-и ЯК сатрро дорад; сарҳади
     * `read-all/` дар `urls.py` НЕСТ (портал онро дорад, кабинети корманд —
     * не). То он рӯз мизоҷ сатрҳоро худаш мехонад.
     *
     * *** ЧАРО ID-ҳо АЗ ДАЪВАТКУНАНДА МЕОЯНД ***
     * Ҳалқа набояд худаш қарор гирад, ки «ҳама» чист: саҳифа аллакай медонад,
     * оё филтри `status` кор мекунад ва кадом сатрҳо нохондаанд. Функсияи
     * бе аргумент маҷбур мешуд рӯйхатро аз нав хонад ва дар ҳолати
     * филтри НАКОРА ҳамаи сатрҳои ХОНДАШУДАро низ дубора мехонд.
     *
     * Хатои ЯК сатр ҳалқаро НАМЕШИКАНАД: як 404-и сатри нестшуда набояд
     * боқимондаро нохонда монад. Рақами `marked` ҳамеша ҳақиқатро мегӯяд.
     */
    markAllRead: async (
      ids: readonly string[],
      limit: number = NOTIFICATIONS_MARK_ALL_LIMIT
    ): Promise<NotificationsMarkAllResult> => {
      const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0;
      const batch = ids.slice(0, safeLimit);
      let marked = 0;
      for (const id of batch) {
        try {
          await http.post<Notification>(notificationReadPath(id));
          marked += 1;
        } catch {
          // Сатри нестшуда ё дархости ноком — ҳалқа давом мекунад.
        }
      }
      return { marked, skipped: Math.max(0, ids.length - batch.length) };
    },

    /**
     * Оё сарҳад филтри `status`-ро воқеан мехонад?
     *
     * Натиҷа кэш мешавад — ҳолати сервер дар давоми як сессия тағйир намеёбад.
     * Ниг. `capability.ts` барои сабаби пурра.
     */
    filterCapability,

    /**
     * Шумораи огоҳиномаҳои НОХОНДА — ҲАМЕША аз сервер.
     *
     * `null` маънои «сервер ҷавоб дода наметавонад»-ро дорад ва зангӯла дар он
     * ҳолат ҲЕҶ рақам нишон намедиҳад. Ин қасдан аст: шумориши маҳаллии
     * сатрҳои саҳифаи аввал рақами дурӯғ медод (§42) — саҳифаи дуюм ва сеюм
     * дар он ҳисоб намешуданд.
     */
    unreadCount: async (): Promise<number | null> => {
      if ((await filterCapability()) !== "supported") return null;
      const page = await list({ status: "unread", page: 1, page_size: 1 });
      return Number.isFinite(page.count) ? page.count : null;
    },

    preferences: {
      /**
       * `GET /api/v1/notification-preferences/`.
       *
       * Ҷавоб объекти ҲАМВОР бо `results` аст (`APIView`-и сода, бе
       * пагинатсия) — бинобар ин `get`, на `getList`.
       */
      list: async (): Promise<NotificationPreference[]> => {
        const payload = await http.get<{ results?: NotificationPreference[] }>(
          NOTIFICATION_PREFERENCES_ROOT
        );
        return Array.isArray(payload.results) ? payload.results : [];
      },

      /**
       * `PATCH /api/v1/notification-preferences/` — upsert аз рӯи `event_type`.
       *
       * Иҷозати ҶУДО: `notification.manage_preferences` (хондан бо
       * `notification.view` мешавад).
       */
      upsert: (body: NotificationPreferenceUpsertBody): Promise<NotificationPreference> =>
        http.patch<NotificationPreference>(NOTIFICATION_PREFERENCES_ROOT, body),
    },

    /**
     * `GET /api/v1/notifications/channels/` — реестри каналҳои таҳвил.
     *
     * *** ҲЕҶ ГОҲ НАМЕПАРТОЯД ***
     * Сарҳад ҳоло вуҷуд надорад (ниг. `NOTIFICATION_CHANNELS_ROOT`) ва
     * 404-и он набояд саҳифаи танзимотро бишиканад. Ба ҷои хато реестри
     * fallback-и БАСТА бармегардад (`resolved: false`) ва UI ошкоро менависад,
     * ки ҳолати воқеии канал маълум нест. Чекбокси ваъдадиҳанда дар ҳарду
     * ҳолат кушода намешавад.
     */
    channels: async (): Promise<NotificationChannelRegistry> => {
      try {
        return readChannelRegistry(await http.get<unknown>(NOTIFICATION_CHANNELS_ROOT));
      } catch {
        return fallbackChannelRegistry();
      }
    },

    /**
     * `POST /api/v1/messages/bulk/**` — ЭЪЛОНИ ОММАВӢ (Phase 16).
     *
     * *** ЧАРО ЗЕРИ ҲАМИН ДОМЕН, ВАЛЕ БО РОҲИ ДИГАР ***
     * Партия ҳамон қабати иртибот аст (`apps.notifications`) ва ҳамон
     * `NotificationsHttp`-ро истифода мебарад, вале роҳи он `messages/` аст ва
     * иҷозати он `message.send_bulk` — на `notification.view`. Домени ҶУДОи
     * мизоҷ ин алоқаро пинҳон мекард; зерфазо онро НАМОЁН мегузорад.
     */
    bulk: createMessageBulkApi(http),
  };
}

export type NotificationsApi = ReturnType<typeof createNotificationsApi>;

export type { NotificationsHttp } from "./http";
export {
  NOTIFICATIONS_IDEMPOTENCY_HEADER,
  NOTIFICATIONS_ROOT,
  NOTIFICATION_CHANNELS_ROOT,
  NOTIFICATION_PREFERENCES_ROOT,
  notificationDetailPath,
  notificationReadPath,
} from "./http";
export {
  FALLBACK_CHANNELS,
  fallbackChannelRegistry,
  probeParams,
  readChannelRegistry,
  readProbe,
  readProbeError,
} from "./capability";
export type { MessageBulkApi } from "./bulk";
export {
  MESSAGE_BULK_EXECUTE_PATH,
  MESSAGE_BULK_PERMISSION,
  MESSAGE_BULK_PLAN_PATH,
  MessageBulkKeyRequiredError,
  createMessageBulkApi,
  readAllowedChoices,
} from "./bulk";

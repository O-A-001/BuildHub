// API-и МАРКАЗИ ОГОҲИНОМА (Phase 14) — рӯйхат, хондан, танзимот ва реестри
// каналҳо.
//
// Тести `__tests__/contract.test.ts` ҳар роҳ ва ҳар рӯйхатро бо
// `backend/apps/notifications/*.py` муқоиса мекунад.
//
// *** ИН ДОМЕН ОГОҲИНОМАИ ПОРТАЛРО ИВАЗ НАМЕКУНАД ***
// `client.customerPortal.notifications` сарҳади МУШТАРИИ берунист
// (`/api/v1/portal/notifications/`) ва он `unread-count/` ва `read-all/`-и
// ХУДРО дорад. Ин ҷо сарҳади КОРМАНДи дохилист (`/api/v1/notifications/`) —
// ва он ҳамон ду сарҳадро низ дорад, бо ҳамон калидҳои ҷавоб (`count`,
// `updated`). Нусхаи пешинаи ҳамин эзоҳ хилофи онро мегуфт ва мизоҷ ҳалқаи
// беҳударо аз ҳамон ҷумла мерос гирифт.

import type {
  Notification,
  NotificationChannelRegistry,
  NotificationFilterCapability,
  NotificationListFilters,
  NotificationPreference,
  NotificationPreferenceUpsertBody,
  NotificationReadAllResponse,
  NotificationUnreadCountResponse,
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
  NOTIFICATION_READ_ALL_PATH,
  NOTIFICATION_UNREAD_COUNT_PATH,
  notificationDetailPath,
  notificationReadPath,
  type NotificationsHttp,
} from "./http";

/**
 * Ҳадди ЯК даъвати `markAllRead(ids)` — ҲАЛҚАИ рӯйхати МУШАХХАС.
 *
 * *** ЧАРО ҲАД ҲАМОНО ЛОЗИМ АСТ ***
 * `markAllRead` акнун ягона роҳи «ҳамаро хондан» НЕСТ — барои он `readAll()`
 * ҳаст ва он ЯК дархост мезанад. Вале ҳалқа боқӣ мемонад барои ҳолати
 * «маҳз ҳамин сатрҳо» (масалан танҳо саҳифаи ҷорӣ дар барномаи майдонӣ), ва
 * он ҳамоно бе ҳад корбари сесадсатраро ба сесад дархости баробар мебурд.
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
     * `POST /api/v1/notifications/read-all/` — ЯК дархост барои ҲАМАИ нохондаҳо.
     *
     * *** ЧАРО ИН МЕТОД ПАЙДО ШУД ***
     * Тугмаи «ҳамаро хондан» ҳалқаи `markAllRead(ids)`-ро мезад: як клик =
     * даҳҳо `POST` (дар санҷиши зинда 27 дархости ҷудогона), ва ҳалқа танҳо
     * САҲИФАИ ҶОРИРО мегирифт — корбари 400-сатра тугмаро чор бор мезад.
     * Сарҳад дар `NotificationViewSet.read_all` аз рӯзи аввал буд ва як
     * `UPDATE`-и SQL мезанад.
     *
     * ИДЕМПОТЕНТ: даъвати дуюм `updated: 0` медиҳад — бе хато ва бе ивази
     * `read_at`-и қаблӣ.
     */
    readAll: (idempotencyKey?: string): Promise<NotificationReadAllResponse> =>
      http.post<NotificationReadAllResponse>(
        NOTIFICATION_READ_ALL_PATH,
        undefined,
        idempotencyKey
      ),

    /**
     * Хондани рӯйхати МУШАХХАСИ сатрҳо — ҳалқаи мизоҷ.
     *
     * *** ЧАРО ИН ҲАЛҚА БОҚӢ МОНД ***
     * `readAll()` «ҳамаи нохондаҳои ман»-ро мехонад ва маҳз ҳамон чизест, ки
     * тугмаи «ҳамаро хондан» ваъда медиҳад. Вале ҳолати «маҳз ҳамин сатрҳо»
     * (саҳифаи ҷорӣ дар барномаи майдонӣ) қарордоди ДИГАР аст ва набояд
     * хомӯшона ба «ҳама» табдил ёбад — вагарна корбар сатрҳои надидаашро
     * гум мекард.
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
     * `GET /api/v1/notifications/unread-count/` — ЯК рақам аз СЕРВЕР.
     *
     * *** ЧАРО ДИГАР АЗ РӮЙХАТ ҲИСОБ НАМЕШАВАД ***
     * Нусхаи пешина `list({status:"unread", page_size:1}).count`-ро мегирифт
     * ва пеш аз он `filterCapability()`-ро мепурсид — яъне ду дархост барои
     * як рақам, ва дар ҳолати «филтр кор намекунад» умуман `null`. Сарҳади
     * `unread-count/` ҳамон рақамро бо ЯК `COUNT` медиҳад ва аз филтри
     * `?type=`-и тасодуфан дар URL монда вобаста НЕСТ.
     *
     * `null` ҳамоно маънои «сервер ҷавоб надод»-ро дорад ва зангӯла дар он
     * ҳолат ҳеҷ рақам нишон намедиҳад — шумориши маҳаллии саҳифаи аввал
     * рақами дурӯғ медод.
     */
    unreadCount: async (): Promise<number | null> => {
      try {
        const payload = await http.get<NotificationUnreadCountResponse>(NOTIFICATION_UNREAD_COUNT_PATH);
        return Number.isFinite(payload.count) ? payload.count : null;
      } catch {
        return null;
      }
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
  NOTIFICATION_READ_ALL_PATH,
  NOTIFICATION_UNREAD_COUNT_PATH,
  NOTIFICATION_UNSUBSCRIBE_PATH,
  notificationDetailPath,
  notificationReadPath,
} from "./http";
export {
  confirmMarketingUnsubscribe,
  marketingUnsubscribe,
  unsubscribeApiBase,
} from "./public";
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

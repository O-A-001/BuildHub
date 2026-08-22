// Дарзи (seam) HTTP-и МАРКАЗИ ОГОҲИНОМА — ҳамон нақшаи `documents/http.ts`.
//
// Домен ба класси `ApiClient` вобаста НЕСТ: он танҳо ҳамин interface-и тангро
// мебинад. `ApiClient` дар constructor adapter-и сабук месозад (arrow-ҳо `this`
// -ро нигоҳ медоранд) ва онро ба `createNotificationsApi` медиҳад.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки маркази огоҳинома лозим дорад.
 *
 * *** ЧАРО ҲАМ `get` ВА ҲАМ `getList` ***
 * Ду сарҳад ҷавоби ҒАЙРИсаҳифабандӣ медиҳанд — `GET /notification-preferences/`
 * (объекти ҳамвор бо `results`, як `APIView`) ва реестри канал (массиви оддӣ).
 * Даъвати `getList` дар ҷои онҳо `data.results`-и ҳамеша `undefined` медод ва
 * саҳифаи танзимот ХОЛӢ менамуд — маҳз ҳамон камбудии `integrations/scopes/`.
 *
 * *** ЧАРО `del` БАДАН МЕГИРАД ***
 * Ҳеҷ сарҳади ҲОЗИРАи ин домен `DELETE` надорад — ва маҳз барои ҳамин имзо аз
 * рӯзи аввал бо бадан эълон мешавад. Қарордоди ЯГОНАИ лоиҳа ин аст: ҳар
 * `expected_version` аз БАДАН хонда мешавад (`parse_expected_version(
 * request.data)`), на аз query. Seam-и бе бадан аввалин mutation-и ояндаро
 * хомӯшона ба `400 expected_version_required` мебурд — ва он рӯз касе имзоро
 * дар ҳамаи даъватгоҳҳо иваз мекард.
 *
 * *** ЧАРО `post` КАЛИДИ ИДЕМПОТЕНТӢ МЕГИРАД ***
 * `POST /notifications/{id}/read/` ҳоло `@idempotent` НАДОРАД ва такрори он
 * безарар аст (`mark_read` идемпотент аст). Вале `markAllRead(ids)` ҳанӯз як
 * ҲАЛҚАИ дархостҳост (барои рӯйхати МУШАХХАС — ниг. `readAll()` барои «ҳамаи
 * нохондаҳо») ва такрори шабакавии он даҳҳо дархости беҳударо медиҳад; калиди
 * ИХТИЁРӢ ҳамон ҷоро арзон мебандад ва рӯзи васли `@idempotent` дар backend
 * ҳеҷ тағйири мизоҷ талаб намекунад.
 */
export interface NotificationsHttp {
  /** `GET`-и ҷавоби ғайрисаҳифабандӣ — танзимот ва реестри канал. */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `GET`-и рӯйхати саҳифабандишуда. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `POST` бо сарлавҳаи ИХТИЁРИИ `Idempotency-Key`. */
  post<T>(path: string, body?: unknown, idempotencyKey?: string): Promise<T>;
  patch<T>(path: string, body: unknown): Promise<T>;
  /** `DELETE` бо БАДАНи ихтиёрӣ — ниг. эзоҳи боло. */
  del(path: string, body?: unknown): Promise<void>;
}

/**
 * Решаи рӯйхат — `apps/notifications/urls.py` онро тавассути `DefaultRouter`
 * зери `notifications` сабт мекунад.
 */
export const NOTIFICATIONS_ROOT = "/notifications/";

/**
 * `GET|PATCH /api/v1/notification-preferences/`.
 *
 * *** ЧАРО ИН ЗЕРИ `notifications/` НЕСТ ***
 * `urls.py` онро ҳамчун роҳи СОБИТИ ҷудо эълон мекунад ва тартиб қасдан аст:
 * ҳар роҳи собити зери `notifications/` бо намунаи `retrieve`-и router
 * (`[^/.]+`) бархӯрд мекунад. Сатри дефис ин бархӯрдро аз реша нест мекунад.
 */
export const NOTIFICATION_PREFERENCES_ROOT = "/notification-preferences/";

/**
 * `GET /api/v1/notifications/channels/` — реестри каналҳои таҳвил.
 *
 * Роҳ ВУҶУД ДОРАД: `apps/notifications/urls.py` онро ҳамчун роҳи СОБИТ пеш аз
 * `router.urls` эълон мекунад (вагарна `retrieve` бо `pk="channels"` онро
 * мегирифт), ва `NotificationChannelListView` `channel_catalog_payload()`-ро
 * бармегардонад.
 *
 * Нокомии шабака ҳамоно ба реестри fallback-и БАСТА меафтад (`resolved:
 * false`) — то тасдиқи сервер мизоҷ ҳеҷ каналро корӣ намешуморад.
 */
export const NOTIFICATION_CHANNELS_ROOT = `${NOTIFICATIONS_ROOT}channels/`;

/**
 * `GET /api/v1/notifications/unread-count/` — ЯК рақам, бе кашидани сатрҳо.
 *
 * `@action(detail=False)`-и худи viewset аст, бинобар ин `SimpleRouter` онро
 * ПЕШ аз роҳи `retrieve` месозад ва ҳеҷ сатри ҷудо дар `urls.py` лозим нест.
 */
export const NOTIFICATION_UNREAD_COUNT_PATH = `${NOTIFICATIONS_ROOT}unread-count/`;

/**
 * `POST /api/v1/notifications/read-all/` — ЯК `UPDATE` барои ҳамаи нохондаҳо.
 *
 * *** ЧАРО ИН РОҲ МУҲИМ АСТ ***
 * Бе он мизоҷ ҳалқаи `POST …/read/` мезад: як клики корбари 400-сатра даҳҳо
 * дархости баробар медод ва throttle-и ширкатро барои ҳамаи ҳамкорон мебаст.
 * Сарҳад аз рӯзи аввал вуҷуд дошт ва матни UI хилофи онро мегуфт.
 */
export const NOTIFICATION_READ_ALL_PATH = `${NOTIFICATIONS_ROOT}read-all/`;

/**
 * `GET|POST /api/v1/notifications/unsubscribe/` — сарҳади ОММАВӢ (бе auth).
 *
 * *** ЧАРО БЕ АУТЕНТИФИКАТСИЯ ***
 * Истиноди «бекор кардани обуна» ба одаме мерасад, ки метавонад ҳеҷ ҳисоб
 * надошта бошад (контакти CRM, гирандаи рӯйхати воридотӣ). Талаби вуруд
 * маҳз ҳамон «роҳи осон ва бемонеаи даст кашидан»-ро вайрон мекард, ки қонун
 * талаб мекунад. Ҷои auth-ро токени истинод мегирад.
 */
export const NOTIFICATION_UNSUBSCRIBE_PATH = `${NOTIFICATIONS_ROOT}unsubscribe/`;

/** `POST /api/v1/notifications/{id}/read/`. */
export function notificationReadPath(id: string): string {
  return `${NOTIFICATIONS_ROOT}${id}/read/`;
}

/** `GET /api/v1/notifications/{id}/`. */
export function notificationDetailPath(id: string): string {
  return `${NOTIFICATIONS_ROOT}${id}/`;
}

/** Сарлавҳаи идемпотентӣ — ҳамон номе, ки `apps/common/idempotency.py` мехонад. */
export const NOTIFICATIONS_IDEMPOTENCY_HEADER = "Idempotency-Key";

// --- КОНВЕНСИЯИ ФАЙЛҲОИ ИН ДОМЕН -------------------------------------------
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар
//   `packages/types/src/notifications/*` ҳастанд;
// * ҳар роҳ бо `/` тамом мешавад (Django `APPEND_SLASH`) — тести contract
//   инро месанҷад;
// * ҳеҷ mutation-и ин домен `expected_version` НАМЕГИРАД: `Notification`
//   модели versioned нест ва `NotificationPreference` бо `update_or_create`
//   навишта мешавад.

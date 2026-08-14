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
 * безарар аст (`mark_read` идемпотент аст). Вале «ҳамаро хондан» як ҲАЛҚАИ
 * дархостҳост ва такрори шабакавии он даҳҳо дархости беҳударо медиҳад; калиди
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
 * *** ҚАРЗИ ОШКОР: ИН РОҲ ҲОЛО ВУҶУД НАДОРАД ***
 * `backend/apps/notifications/channels.py` реестри пурраро дорад
 * (`channel_catalog_payload()`), вале он ба ҳеҷ `APIView` васл нашудааст:
 * на дар `views.py`, на дар `urls.py` ва на дар `openapi.yaml`. То он рӯз ин
 * даъват `404` мегирад ва `createNotificationsApi().channels()` ба реестри
 * fallback-и ЭҲТИЁТӢ меафтад, ки email ва SMS-ро НОДАСТРАС эълон мекунад.
 *
 * Ин маҳз баръакси ваъдаи дурӯғ аст: то тасдиқи сервер мизоҷ ҳеҷ каналро корӣ
 * намешуморад.
 */
export const NOTIFICATION_CHANNELS_ROOT = `${NOTIFICATIONS_ROOT}channels/`;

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

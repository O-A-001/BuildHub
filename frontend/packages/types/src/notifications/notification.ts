// Сохторҳои ҷавоби МАРКАЗИ ОГОҲИНОМА (Phase 14).
//
// Ҳар interface аз serializer-и ВОҚЕӢ гирифта шудааст
// (`backend/apps/notifications/serializers.py`) ва тести қарордоди `api-client`
// калидҳои онро бо худи Python муқоиса мекунад.
//
// *** ҲЕҶ МАЙДОН `?` НЕСТ ***
// Ҳамон қоидаи Phase 2–13: майдоне, ки сервер ҲАМЕША мефиристад, дар тип низ
// ҳатмист. `?`-и «эҳтиётӣ» ҳар истеъмолкунандаро маҷбур мекард, ки ҳолати
// ғайриимконро коркард кунад — ва он ҳолат хатои ВОҚЕИИ дигарро пинҳон мекард.

import type { ISODateTime, UUID } from "../index";
import type { NotificationStatus } from "./common";

// =============================================================================
// 1. Огоҳинома
// =============================================================================

/**
 * Як сатри `GET /api/v1/notifications/`.
 *
 * *** ЧАРО `data` `Record<string, unknown>` АСТ ***
 * `Notification.data` як `JSONField`-и озод аст ва ҳар домен калидҳои ХУДРО
 * мегузорад (`request_id`, `unit_id`, `document_id`…). Типи сахт як домени
 * мушаххасро имтиёз медод ва ҳар домени нав ин файлро таҳрир мекард. Мизоҷ
 * ҳеҷ гоҳ ба калиди мушаххас БЕ санҷиш даст намерасонад — ниг.
 * `notificationTargetId`.
 */
export interface Notification {
  id: UUID;
  /** Навъи рӯйдод, масалан `membership.invited`. */
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  status: NotificationStatus;
  /** Ҳосилаи `status` — сервер онро ҳамчун майдони ҷудо мефиристад. */
  is_read: boolean;
  read_at: ISODateTime | null;
  created_at: ISODateTime;
}

/**
 * Филтрҳои рӯйхат.
 *
 * *** ОГОҲӢ: `status` ва `type` ҲОЛО ДАР BACKEND ВАСЛ НЕСТАНД ***
 * `NotificationViewSet` на `filterset_fields` дорад ва на `search_fields`.
 * Онҳо ин ҷо ҚАСДАН эълон шудаанд: сарҳад ҳамин параметрҳоро мегирад, вале
 * метавонад онҳоро НАДИДА гирад, ва мизоҷ бояд ин фарқро БИДОНАД, на тахмин
 * кунад — ниг. `NotificationFilterCapability`.
 */
export interface NotificationListFilters {
  status?: NotificationStatus | string;
  type?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}

/**
 * ID-и объекти ҳадаф аз `data`, агар он ҷо бошад.
 *
 * ФУНКСИЯИ СОФ: рӯйхат аз он қарор мегирад, ки оё сатр истинод гирад ё не.
 * Калиди `undefined`/навъи нодуруст ба `null` меафтад — сатр танҳо матн
 * мемонад ва ҳеҷ истиноди шикаста сохта намешавад.
 */
export function notificationTargetId(
  notification: Pick<Notification, "data">,
  key: string
): string | null {
  const value = notification.data[key];
  return typeof value === "string" && value !== "" ? value : null;
}

// =============================================================================
// 2. Реестри каналҳо
// =============================================================================

/**
 * Як сатри реестри канал — ҳамон шакли `channels.channel_catalog_payload()`.
 *
 * *** ЧАРО ДУ БАЙРАҚИ ҶУДО ***
 * `is_demo` ба саволи «паём ба ҷои provider ба консол меравад?» ҷавоб медиҳад,
 * `is_available` — ба саволи «дар ИН муҳит корбар онро воқеан мебинад?».
 * Дар `DEBUG` ҳарду метавонанд `true` бошанд (Mailpit мактубро нигоҳ медорад)
 * ва ин ЗИДДИЯТ НЕСТ. UI ҳар дуро ҷудо нишон медиҳад: `is_demo` сабабро
 * мефаҳмонад, `is_available` тугмаро мекушояд ё мебандад.
 */
export interface NotificationChannel {
  code: string;
  /** Калиди тарҷума (`notifications.channel.<code>.name`), на матн. */
  name_key: string;
  is_available: boolean;
  is_demo: boolean;
  /** Номи ТЕХНИКИИ роҳи таҳвил — ҳеҷ гоҳ сирр надорад. */
  provider_hint: string;
}

/**
 * Реестри канал ҲАМРОҲИ манбаи он.
 *
 * *** ЧАРО `resolved` ЛОЗИМ АСТ ***
 * Сарҳади `GET /notifications/channels/` ҳанӯз вуҷуд надорад (реестри Python
 * ҳаст, роҳ не). Мизоҷ дар чунин ҳолат ду роҳ дорад: ё канали хомӯшнашударо
 * ҲАМЧУН КОРӢ нишон диҳад (ваъдаи дурӯғ — маҳз он чизе, ки ин мавҷ мебандад),
 * ё ошкоро бигӯяд «ҳолати воқеӣ маълум нест». `resolved: false` маҳз ҳамин
 * ҷумларо ба UI мебарад.
 */
export interface NotificationChannelRegistry {
  channels: readonly NotificationChannel[];
  /** `true` = ҷавоб аз СЕРВЕР омад; `false` = fallback-и эҳтиётии мизоҷ. */
  resolved: boolean;
}

/**
 * Оё канал ба корбар ҳамчун ФАЪОЛ пешниҳод шуда метавонад?
 *
 * ЯГОНА ҷои қарор — ҳам dashboard ва ҳам портал ҳаминро даъват мекунанд.
 * Канали намоишӣ ҳеҷ гоҳ намегузарад, ҳатто агар `is_available` рост бошад:
 * `ConsoleSmsAdapter` `True` бармегардонад ва муштарӣ ҳеҷ SMS намегирад.
 */
export function isChannelOfferable(channel: NotificationChannel): boolean {
  return channel.is_available && !channel.is_demo;
}

// =============================================================================
// 3. Танзимоти огоҳинома
// =============================================================================

/**
 * Сатри `GET /api/v1/notification-preferences/`.
 *
 * `quiet_hours_*` формати `HH:MM` ё `HH:MM:SS`-и DRF `TimeField` доранд —
 * САТР, на `Date`. Табдили онҳо ба `Date` дар мизоҷ минтақаи вақтро илова
 * мекард ва тирезаи «22:00–07:00» дар браузери UTC+5 ба «17:00–02:00» табдил
 * меёфт.
 */
export interface NotificationPreference {
  id: UUID;
  event_type: string;
  in_app_enabled: boolean;
  email_enabled: boolean;
  sms_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
}

/**
 * Бадани `PATCH /api/v1/notification-preferences/`.
 *
 * *** ЧАРО `quiet_hours_*` ИХТИЁРИСТ, ВАЛЕ `null` ҚАБУЛ МЕКУНАД ***
 * `PreferenceUpsertSerializer` ду майдонро танҳо ҳангоми ОШКОРО фиристодан
 * менависад: даъвати оддии «email-ро хомӯш кун» набояд тирезаи қаблан
 * гузошташударо пок кунад. Вале `null` маънои ОШКОРИ «тирезаро бекор кун»-ро
 * дорад — бе он корбар тирезаро гузошта, дигар ҳеҷ гоҳ бекор карда наметавонист.
 */
export interface NotificationPreferenceUpsertBody {
  event_type: string;
  in_app_enabled?: boolean;
  email_enabled?: boolean;
  sms_enabled?: boolean;
  quiet_hours_start?: string | null;
  quiet_hours_end?: string | null;
}

// =============================================================================
// 4. Қобилияти филтр
// =============================================================================

/**
 * Натиҷаи санҷиши «оё сарҳад филтри `status`-ро мехонад?».
 *
 * `"unknown"` ҳолати ибтидоӣ ва ҳолати нокомии санҷиш аст — UI дар он ҳеҷ
 * ваъдаи филтр намедиҳад ва ҳеҷ рақами нохонда намесозад.
 */
export type NotificationFilterCapability = "supported" | "unsupported" | "unknown";

// =============================================================================
// 5. Ҷавобҳои амали ГУРӮҲӢ
// =============================================================================

/**
 * Ҷавоби `GET /api/v1/notifications/unread-count/`.
 *
 * *** ЧАРО ИН ТИП ЛОЗИМ ШУД ***
 * Мизоҷ рақами нохондаро аз `list({status:"unread", page_size:1}).count`
 * мегирифт — яъне як дархости рӯйхат барои як рақам, ва он танҳо вақте кор
 * мекард, ки филтри сервер дастгирӣ шавад. Сарҳади ҷудо аз рӯзи аввал вуҷуд
 * дошт (`NotificationViewSet.unread_count`) ва мизоҷ онро намедид.
 */
export interface NotificationUnreadCountResponse {
  count: number;
}

/**
 * Ҷавоби `POST /api/v1/notifications/read-all/`.
 *
 * `updated` рақами ВОҚЕИИ сатрҳои ивазшуда аст. Даъвати такрорӣ `0` медиҳад —
 * амал идемпотент аст ва хато НАМЕДИҲАД.
 */
export interface NotificationReadAllResponse {
  updated: number;
}

/**
 * Ҷавоби сарҳади ОММАВИИ `/api/v1/notifications/unsubscribe/`.
 *
 * Ҳеҷ маълумоти шахсӣ надорад ва ин қасдан аст: истинод бе auth кушода
 * мешавад ва метавонад ба даст афтад (форвард, log-и почта). Ду байрақ
 * саволи «оё истинод кор мекунад» ва «оё аллакай бекор шудааст»-ро ҷавоб
 * медиҳанд ва аз он ҳеҷ кас e-mail ё ширкатро намефаҳмад.
 */
export interface MarketingUnsubscribeStatus {
  valid: boolean;
  unsubscribed: boolean;
}

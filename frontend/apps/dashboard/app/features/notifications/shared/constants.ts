// Доимиҳои МАРКАЗИ ОГОҲИНОМА (Phase 14) — иҷозатҳо, роҳҳо, ёварони ФОРМАТ ва
// мантиқи СОФИ соатҳои хомӯшӣ.
//
// Ин файл ҲЕҶ дархост намефиристад ва ҳеҷ компонент намесозад — танҳо қиматҳои
// собит ва функсияҳои СОФ, то ҳам саҳифа ва ҳам тест онро бе дарахти React
// ворид кунанд (ҳамон нақшаи `features/documents/shared/constants.ts`).
//
// *** ҚАБАТИ ДОМЕН ТАКРОРӢ АСТ, НА МУШТАРАК ***
// Ин ҷо аз `features/documents/shared` ва `features/crm/shared` ҳеҷ чиз ворид
// намешавад. Намунаҳо такрор мешаванд, вале луғат (`notifications.*`) ва
// префикси синфҳои CSS (`bhm-`) аз они худи домен мебошанд — ҳамон қоидаи
// сарҳади Phase 5–13.
//
// *** МАРКАЗИ ОГОҲИНОМА ГЕЙТИ ПЛАН НАДОРАД ***
// Дар ин файл ҳеҷ `FEATURE_CODE` нест ва ин ҚАСДАН аст: огоҳинома ҳастаи
// маҳсул аст ва `apps/notifications/views.py` ошкоро `RequiresFeature`-ро
// эълон намекунад. Бастани зангӯла ба план маънои «бе плани молия хабари
// даъватномаро ҳам намебинӣ»-ро медошт.

import { formatDateTime, type Locale } from "@buildhub/i18n";

// =============================================================================
// 1. Иҷозатҳо
// =============================================================================
//
// Гейти UI қарори ниҳоӣ НЕСТ — сервер ҳамонро аз нав месанҷад
// (`NotificationViewSet.required_permissions`). Ин рӯйхат сарҳади НАМОИШ аст.

export const NOTIFICATION_PERMISSIONS = {
  /** Дари вуруди зангӯла, рӯйхат ва ХОНИШи танзимот. */
  view: "notification.view",
  /**
   * Тағйири танзимот — коди ҶУДО.
   *
   * `NotificationPreferenceView` ошкоро `GET`-ро бо `notification.view` ва
   * `PATCH`-ро бо ин код мебандад. Як коди умумӣ ба корбари «танҳо хониш»
   * тугмаи «Нигоҳ доштан»-и кушода медод, ки танҳо ба 403 мебурд.
   */
  managePreferences: "notification.manage_preferences",
  /**
   * Фиристодани ЭЪЛОНИ ОММАВӢ — коди `message.send_bulk` (Phase 16).
   *
   * *** ЧАРО ОИЛАИ ТАМОМАН ДИГАР (`message.*`, на `notification.*`) ***
   * `views_bulk.BULK_PERMISSION` маҳз ҳамин кодро талаб мекунад ва сатҳи он
   * дар реестри Phase 2 `high` аст. Ин ҚАСДАН аз `message.send` низ ҷудост:
   * як клик тамоми базаи харидоронро ламс мекунад, ва бо як коди умумӣ ҳар
   * агенте, ки як паём фиристода метавонист, худ ба худ имкони кампанияи
   * оммавиро мегирифт.
   *
   * Гейти UI қарори ниҳоӣ НЕСТ — `HasPermission` ҳамонро дар сервер аз нав
   * месанҷад. Ин ҷо мо танҳо саҳифаро аз дархости бемаъно нигоҳ медорем.
   */
  sendBulk: "message.send_bulk",
} as const;

export type NotificationPermission =
  (typeof NOTIFICATION_PERMISSIONS)[keyof typeof NOTIFICATION_PERMISSIONS];

// =============================================================================
// 2. Роҳҳо
// =============================================================================
//
// Ҳеҷ саҳифа сатри роҳро дастӣ намесозад: тағйири суроға дар ЯК ҷо мешавад.
//
// *** ЧАРО ТАНЗИМОТ ЗЕРИ `/settings` АСТ ***
// Он танзимоти ШАХСИИ корбар аст, на бахши корӣ, ва дар меню банди худро
// намегирад: менюи болоӣ аллакай ҳабдаҳ банд дорад. Ба он аз худи саҳифаи
// огоҳинома ва аз `/settings` мераванд.

export const notificationRoutes = {
  list: "/notifications",
  settings: "/settings/notifications",
  /**
   * Эълон ба харидорон (Phase 16).
   *
   * *** ЧАРО ЗЕРИ `/messages`, НА ЗЕРИ `/notifications` ***
   * Ҳамон ҷудоие, ки `urls.py` дар backend месозад: `/notifications` рӯйхати
   * огоҳиномаҳои ХУДИ корбар аст, партия бошад амали маркетолог бар рӯи ҳазор
   * гиранда бо иҷозати ҶУДО. Як префикс хонандаро водор мекард фикр кунад, ки
   * ин ду як бахшанд — ва корбари бе `message.send_bulk` мунтазири он мешуд,
   * ки саҳифаи «худи ман» ба ӯ кушода бошад.
   */
  announcement: "/messages/announcements",
} as const;

export type NotificationRoute = (typeof notificationRoutes)[keyof typeof notificationRoutes];

// =============================================================================
// 3. Ёварони ФОРМАТ
// =============================================================================

/** Матни холии ягона — дар ҳама ҷадвалҳо ва кортҳо айнан ҳамин аломат. */
export const EMPTY_TEXT = "—";

/**
 * Сана ВА вақт.
 *
 * Дар огоҳинома вақт аз сана муҳимтар аст: дар як рӯз даҳҳо хабар меояд ва
 * «14.08.2026»-и танҳо тартиби онҳоро намефаҳмонд.
 */
export function dateTimeText(
  locale: Locale,
  value: string | null | undefined,
  fallback: string = EMPTY_TEXT
): string {
  if (value === null || value === undefined || value === "") return fallback;
  return formatDateTime(locale, value);
}

/**
 * UUID-и версияи 4 барои сарлавҳаи `Idempotency-Key`.
 *
 * `crypto.randomUUID` дар браузерҳои ҳадафӣ ҳаст, вале дар jsdom ва дар
 * контексти ғайри-secure метавонад набошад — ва набудани он набояд амалро
 * вайрон кунад. Fallback сифати криптографӣ надорад ва ба он ниёз ҳам нест:
 * калид танҳо бояд ЯГОНА бошад, на пешгӯинашаванда.
 */
export function newIdempotencyKey(): string {
  const cryptoRef = globalThis.crypto as Crypto | undefined;
  if (cryptoRef !== undefined && typeof cryptoRef.randomUUID === "function") {
    return cryptoRef.randomUUID();
  }
  const random = () => Math.floor(Math.random() * 0x100000000).toString(16);
  return `bhm-${Date.now().toString(16)}-${random()}-${random()}`;
}

/**
 * Калидҳои `data`, ки метавонанд ID-и объекти ҳадаф бошанд — бо ТАРТИБИ
 * афзалият.
 *
 * *** ЧАРО РӮЙХАТИ ОШКОР, НА «ҳар калиди ба `_id` тамомшаванда» ***
 * `Notification.data` луғати озод аст ва ҳар домен калидҳои ХУДРО мегузорад.
 * Қоидаи «ҳар чизи ба `_id` тамомшаванда» `company_id` ва `request_id`-ро низ
 * мегирифт ва рӯйхат истиноди шикаста месохт. Рӯйхати ошкор фақат ҳамон
 * калидҳоеро мегирад, ки саҳифаи ВОҚЕИИ мақсад доранд.
 */
export const NOTIFICATION_TARGET_KEYS = [
  "document_id",
  "project_id",
  "unit_id",
  "lead_id",
  "contact_id",
  "invoice_id",
  "task_id",
] as const;

// =============================================================================
// 4. Соатҳои хомӯшӣ — мантиқи СОФ
// =============================================================================
//
// САРЧАШМА: `backend/apps/notifications/services_gate.py::in_quiet_window`.
//
// *** ЧАРО МИЗОҶ ҲАМОН МАНТИҚРО ТАКРОР МЕКУНАД ***
// Ҳисоб дар мизоҷ ҳеҷ қарореро иваз намекунад — дарвозаи ВОҚЕӢ дар сервер аст.
// Ин ҷо мантиқ танҳо барои ПЕШНАМОИШ такрор мешавад: корбар бояд пеш аз
// нигоҳ доштан бубинад, ки «22:00–07:00» шабро мепӯшонад, на аз соати 22 то
// 7-и ҲАМОН рӯз (яъне ҳеҷ вақт). Бе пешнамоиш ӯ тирезаро мегузошт, паём шабона
// мегирифт ва фикр мекард, ки танзимот кор намекунад.

/** Вақти рӯз ҳамчун шумораи дақиқаҳо аз нимишаб; `null` = вақти нодуруст. */
export function parseTimeOfDay(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value.trim() === "") return null;
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (match === null) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Дақиқаҳо -> `HH:MM`.
 *
 * Маҳз `HH:MM` (бе сония): `<input type="time">` танҳо ҳамин шаклро мефаҳмад
 * ва `TimeField`-и DRF онро бе эрод қабул мекунад. Фиристодани `HH:MM:SS`-и
 * сервер ба `value`-и input майдонро дар Firefox ХОЛӢ мегузошт.
 */
export function formatTimeOfDay(minutes: number): string {
  const safe = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

/** Қимати сервер (`HH:MM:SS`) -> қимати `<input type="time">` (`HH:MM`). */
export function timeInputValue(value: string | null | undefined): string {
  const minutes = parseTimeOfDay(value);
  return minutes === null ? "" : formatTimeOfDay(minutes);
}

/**
 * Ҳолати тирезаи соатҳои хомӯшӣ.
 *
 * Панҷ ҳолати ҶУДО, зеро ҳар яке ҷавоби ДИГАРи UI мехоҳад:
 *   * `disabled`   — ҳарду майдон холӣ: тиреза нест ва ин ХАТО нест;
 *   * `incomplete` — танҳо як канор пур аст. `PreferenceUpsertSerializer` инро
 *                    ошкоро рад мекунад («аз 22:00 то кай?»);
 *   * `invalid`    — вақти нодуруст навишта шуд;
 *   * `equal`      — оғоз == анҷом. Backend инро манъ мекунад: тирезаи
 *                    шабонарӯзӣ маънои «ҳеҷ гоҳ нафирист»-ро дошт ва як хатои
 *                    воридкунӣ ҳамаи паёмҳоро абадӣ мебаст;
 *   * `sameDay` / `overnight` — ду тирезаи ДУРУСТ. Ҷудо кардани онҳо ҳатмист:
 *                    маҳз `overnight` (22:00–07:00) ҳамон ҳолатест, ки
 *                    муқоисаи соддалавҳонаи `start <= now < end` ҳеҷ гоҳ рост
 *                    намеояд — камбудии классикӣ, ки backend онро дар
 *                    docstring-и `in_quiet_window` ҳуҷҷат мекунад.
 */
export type QuietWindowState =
  | "disabled"
  | "incomplete"
  | "invalid"
  | "equal"
  | "sameDay"
  | "overnight";

export function quietWindowState(
  start: string | null | undefined,
  end: string | null | undefined
): QuietWindowState {
  const hasStart = typeof start === "string" && start.trim() !== "";
  const hasEnd = typeof end === "string" && end.trim() !== "";

  if (!hasStart && !hasEnd) return "disabled";
  if (hasStart !== hasEnd) return "incomplete";

  const from = parseTimeOfDay(start);
  const to = parseTimeOfDay(end);
  if (from === null || to === null) return "invalid";
  if (from === to) return "equal";
  return from < to ? "sameDay" : "overnight";
}

/** Оё тирезаро нигоҳ доштан мумкин аст (сервер онро қабул мекунад)? */
export function isQuietWindowSavable(state: QuietWindowState): boolean {
  return state === "disabled" || state === "sameDay" || state === "overnight";
}

/**
 * Оё лаҳзаи додашуда дар тирезаи `[start, end)` аст.
 *
 * НУСХАИ ДАҚИҚИ `services_gate.in_quiet_window`:
 *   * фосила НИМКУШОДА аст (`>= start`, `< end`) — лаҳзаи маҳз `end` аллакай
 *     БЕРУН аст, вагарна `defer_until` ба худи ҳамон лаҳза мерасид ва паём боз
 *     ба тиреза меафтод;
 *   * `start == end` ҳамчун «тиреза НЕСТ» хонда мешавад, на «24 соат хомӯш»;
 *   * `start > end` тирезаи аз нимишаб гузаранда аст ва ДУ шоха дорад.
 */
export function inQuietWindow(
  nowMinutes: number,
  start: string | null | undefined,
  end: string | null | undefined
): boolean {
  const from = parseTimeOfDay(start);
  const to = parseTimeOfDay(end);
  if (from === null || to === null || from === to) return false;
  if (from < to) return nowMinutes >= from && nowMinutes < to;
  return nowMinutes >= from || nowMinutes < to;
}

/** Тирезаи ҷорӣ ҳамчун матни намоиш (`22:00 – 07:00`); холӣ агар набошад. */
export function quietWindowText(
  start: string | null | undefined,
  end: string | null | undefined
): string {
  const from = parseTimeOfDay(start);
  const to = parseTimeOfDay(end);
  if (from === null || to === null) return "";
  return `${formatTimeOfDay(from)} – ${formatTimeOfDay(to)}`;
}

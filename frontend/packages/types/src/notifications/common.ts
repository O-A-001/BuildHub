// Собитҳои МАРКАЗИ ОГОҲИНОМА (Phase 14) — реестрҳо, кодҳои хато ва калидсозҳо.
//
// Ҳар рӯйхати ин файл манбаи ВОҚЕИИ Python дорад ва
// `packages/api-client/src/notifications/__tests__/contract.test.ts` ҳар яке аз
// онҳоро бо худи файли backend муқоиса мекунад. Рӯйхати дастӣ ҚАСДАН аст: агар
// он аз худи backend сохта мешуд, тест кодро бо ҳамон код муқоиса мекард ва
// ҳамеша сабз мемонд.

// =============================================================================
// 1. Каналҳои таҳвил
// =============================================================================
//
// САРЧАШМА: `backend/apps/notifications/channels.py::CHANNEL_CODES`.
//
// *** ЧАРО ТАРТИБ МУҲИМ АСТ ***
// Backend тартибро ошкоро собит эълон мекунад («аз арзонтарин ва боэътимодтарин
// ба гаронтарин ва камэътимодтарин») ва UI маҳз ҳамин тартибро нишон медиҳад.
// Тартиби алифбоӣ `email`-ро пеш аз `in_app` мегузошт — яъне канали ҳамеша
// кориро пас аз канали шояд хомӯш.

export const NOTIFICATION_CHANNEL_CODES = ["in_app", "email", "sms"] as const;

export type NotificationChannelCode = (typeof NOTIFICATION_CHANNEL_CODES)[number];

/** Оё ин коди канали шинохта аст (новобаста аз дастрасии он)? */
export function isNotificationChannelCode(code: string): code is NotificationChannelCode {
  return (NOTIFICATION_CHANNEL_CODES as readonly string[]).includes(code);
}

/**
 * Калиди тарҷумаи номи канал.
 *
 * *** ЧАРО ФУНКСИЯ, НА ҶАДВАЛ ***
 * Backend ҳамин калидро дар майдони `name_key`-и ҷавоби реестр мефиристад
 * (`notifications.channel.email.name`). Агар frontend шакли ДИГАР месохт,
 * `name_key`-и сервер ба ҳеҷ тарҷума намерасид ва корбар коди хомро медид
 * (§127). Ин функсия ҳамон қоидаро дар ЯК ҷо мебандад ва тести қарордод онро
 * бо худи `channels.py` муқоиса мекунад.
 */
export function notificationChannelLabelKey(code: string): string {
  return `notifications.channel.${code}.name`;
}

// =============================================================================
// 2. Ҳолати огоҳинома
// =============================================================================
//
// САРЧАШМА: `backend/apps/notifications/models.py::Notification.Status`.

export const NOTIFICATION_STATUSES = ["unread", "read"] as const;

export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

/**
 * Қимати САНҶИШИИ филтр — ҳеҷ гоҳ ба ҳолати ВОҚЕӢ рост намеояд.
 *
 * *** ЧАРО ИН СОБИТ ВУҶУД ДОРАД ***
 * `NotificationViewSet` ҳоло на `filterset_fields` дорад, на `search_fields`.
 * DRF параметри НОШИНОСи query-ро ХОМӮШОНА партофта мефиристад — яъне
 * `?status=unread` ҳамон рӯйхати ПУРРАро бармегардонад ва `count` шумораи
 * ҲАМАИ огоҳиномаҳо мешавад, на нохондаҳо. Нишони зангӯла бо чунин рақам ба
 * корбар дурӯғ мегуфт.
 *
 * Ин қимат ба сарҳад як саволи ЯКҚИМАТА медиҳад: «оё ту филтри `status`-ро
 * умуман мехонӣ?». Агар бихонад — ҷавоб `count: 0` (ё 400) аст; агар нахонад —
 * ҳамон рӯйхати пурра бо `count > 0`. Ниг. `notifications/capability.ts`.
 */
export const NOTIFICATION_FILTER_PROBE_VALUE = "__buildhub_probe__";

// =============================================================================
// 3. Сабабҳои дарвозаи таҳвил
// =============================================================================
//
// САРЧАШМА: `backend/apps/notifications/services_gate.py::DeliveryReason`.
//
// Сатри `ALLOWED` (`""`) дар ин рӯйхат НЕСТ: он «сабаб» нест, балки набудани
// сабаб аст, ва ҷои он дар UI холист.

export const NOTIFICATION_DELIVERY_REASONS = ["channel_disabled", "quiet_hours"] as const;

export type NotificationDeliveryReason = (typeof NOTIFICATION_DELIVERY_REASONS)[number];

/**
 * `event_type`-и сатри «ҳамагонӣ» — маҳз он соатҳои хомӯшии КОРБАРро нигоҳ
 * медорад.
 *
 * САРЧАШМА: `services_gate.QUIET_HOURS_EVENT_TYPE`.
 *
 * `NotificationPreference` калиди ягонаи `(user, company, event_type)` дорад,
 * вале «шаб ба ман паём нафирист» хосияти КОРБАР аст, на хосияти навъи рӯйдод.
 * Саҳифаи танзимот тирезаро маҳз ба ҳамин сатр менависад — бе он ҳар рӯйдод
 * тирезаи ҷудои худро мегирифт ва корбар онро бист бор мегузошт.
 */
export const NOTIFICATION_QUIET_HOURS_EVENT_TYPE = "*";

// =============================================================================
// 4. Кодҳои хатои домен
// =============================================================================
//
// САРЧАШМА: блоки `# --- Phase 14: маркази иртибот ---`-и
// `backend/apps/common/api/errors.py`.
//
// Ҳамон қоидаи Phase 12–13: рӯйхат ДАСТӢ навишта мешавад ва тести қарордод
// онро бо анкери айнан ҳамон номи Python муқоиса мекунад.

export const NOTIFICATION_ERROR_CODES = [
  "message_not_found",
  "message_channel_unavailable",
  "message_consent_required",
  "message_quiet_hours",
  "message_bulk_limit_exceeded",
  "template_not_found",
  "template_render_failed",
  "automation_not_found",
  "automation_invalid_trigger",
] as const;

export type NotificationErrorCode = (typeof NOTIFICATION_ERROR_CODES)[number];

/** Оё ин коди домени маркази огоҳинома аст? */
export function isNotificationErrorCode(code: string): code is NotificationErrorCode {
  return (NOTIFICATION_ERROR_CODES as readonly string[]).includes(code);
}

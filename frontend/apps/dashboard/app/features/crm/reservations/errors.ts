// Хондани `details`-и хатоҳои ДОМЕНИИ банд.
//
// ЧАРО ИН ЛОЗИМ АСТ. `useCrmError().message(...)` паёми умумии код медиҳад
// («объект аллакай банд аст»), вале корбар бояд бидонад КАДОМ банд ва бо
// КАДОМ рақам роҳро мебандад — вагарна ягона қадами боқимонда «саҳифаро нав
// кунед» мемонад. Backend ин маълумотро дар `details` мефиристад, ва ин ҷо он
// БЕХАТАР хонда мешавад.
//
// БЕХАТАР ЯЪНЕ ЧӢ. `details` аз шабака меояд ва шакли он кафолат нест: он
// метавонад массив (`validation_error`), объект, ё `null` бошад. Ҳар хониш аз
// `unknown` мегузарад ва бо `typeof` санҷида мешавад — ҳеҷ cast, ҳеҷ `any`.
// Агар шакл ғайричашмдошт бошад, функсия `null` бармегардонад ва саҳифа паёми
// умумиро нишон медиҳад.
//
// Шаклҳои воқеӣ (аз `backend/apps/reservations/services.py`):
//   409 unit_already_reserved -> {unit_id, reservation_id, reservation_number,
//                                 reservation_status}
//   409 unit_already_reserved -> {reason: "concurrent_hold", constraint: ...}
//   409 unit_not_available    -> {unit_id, status, allowed_statuses}
//   409 reservation_conflict  -> {reason: "max_hold_exceeded", max_hours, ...}
//   409 reservation_conflict  -> {reason: "not_hold_owner", unit_id}
//   400 invalid_hold_duration -> {received} ё {requested_hours, min_hours, max_hours}
//   409 reservation_expired   -> {hold_expires_at, now, remedy: "extend"}

import { ApiClientError } from "@buildhub/api-client";

/** `details` ҳамчун объект; массив ва `null` рад мешаванд. */
function detailsObject(error: unknown): Record<string, unknown> | null {
  if (!(error instanceof ApiClientError)) return null;
  const { details } = error;
  if (details === null || details === undefined) return null;
  if (Array.isArray(details)) return null;
  return details;
}

function readString(source: Record<string, unknown>, key: string): string | null {
  const value = source[key];
  return typeof value === "string" && value !== "" ? value : null;
}

function readNumber(source: Record<string, unknown>, key: string): number | null {
  const value = source[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readStringArray(source: Record<string, unknown>, key: string): string[] {
  const value = source[key];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item !== "");
}

/**
 * Навъи ихтилоф — маҳз ӯ матни фаҳмо ва қадами навбатиро интихоб мекунад.
 *
 * `unitTaken` ва `concurrent` ҳарду коди `unit_already_reserved` доранд, вале
 * қадами навбатии онҳо ФАРҚ мекунад: дар якум банди рақиб маълум аст ва онро
 * кушода мешавад, дар дуюм танҳо «рӯйхатро нав кунед» мемонад.
 */
export type ReservationConflictKind =
  | "unitTaken"
  | "concurrent"
  | "unitNotAvailable"
  | "maxHold"
  | "duration"
  | "expired";

export interface ReservationConflictInfo {
  kind: ReservationConflictKind;
  /** Банди рақиб — танҳо барои `unitTaken`. */
  reservationId: string | null;
  reservationNumber: string | null;
  /** Ҳолати ҷории объект — барои `unitNotAvailable`. */
  unitStatus: string | null;
  /** Ҳолатҳое, ки банд карданро иҷозат медиҳанд — аз СЕРВЕР. */
  allowedStatuses: string[];
  /** Ҳадди умумии мӯҳлат бо соат — аз СЕРВЕР, ҳеҷ гоҳ аз frontend. */
  maxHours: number | null;
}

/**
 * Хатои mutation-ро ба ихтилофи фаҳмо табдил медиҳад.
 *
 * `null` маънои «ин ихтилофи домении ман нест» дорад — он гоҳ саҳифа роҳи
 * муқаррарии хаторо мегирад (`CrmErrorState` + паёми i18n).
 */
export function reservationConflictInfo(error: unknown): ReservationConflictInfo | null {
  if (!(error instanceof ApiClientError)) return null;

  const details = detailsObject(error);
  const reason = details === null ? null : readString(details, "reason");

  const base: Omit<ReservationConflictInfo, "kind"> = {
    reservationId: details === null ? null : readString(details, "reservation_id"),
    reservationNumber: details === null ? null : readString(details, "reservation_number"),
    unitStatus: details === null ? null : readString(details, "status"),
    allowedStatuses: details === null ? [] : readStringArray(details, "allowed_statuses"),
    maxHours: details === null ? null : readNumber(details, "max_hours"),
  };

  if (error.code === "unit_already_reserved") {
    // Ихтилофи ҳамзамонӣ: constraint-и база сатри дуюмро рад кард ва рақами
    // банди рақиб дар ин ҷавоб НЕСТ.
    const kind: ReservationConflictKind =
      reason === "concurrent_hold" || base.reservationId === null ? "concurrent" : "unitTaken";
    return { ...base, kind };
  }

  if (error.code === "unit_not_available") return { ...base, kind: "unitNotAvailable" };
  if (error.code === "invalid_hold_duration") return { ...base, kind: "duration" };
  if (error.code === "reservation_expired") return { ...base, kind: "expired" };

  if (error.code === "reservation_conflict" && reason === "max_hold_exceeded") {
    return { ...base, kind: "maxHold" };
  }

  return null;
}

/**
 * Оё хато мегӯяд, ки маълумоти ОБЪЕКТ кӯҳна шуд (на маълумоти банд)?
 *
 * Ҳангоми гузоштани банд `expected_version` версияи объект аст, бинобар ин
 * 409 `stale_version` ин ҷо маънои дигар дорад: «объекте, ки шумо дидед, дигар
 * ҳамон нест». Роҳи ҳал низ дигар аст — маълумоти объектро аз нав бор кардан,
 * на саҳифаи бандро.
 */
export function isUnitStaleError(error: unknown): boolean {
  if (!(error instanceof ApiClientError)) return false;
  if (error.code !== "stale_version") return false;
  const details = detailsObject(error);
  if (details === null) return false;
  return readString(details, "entity_type") === "unit";
}

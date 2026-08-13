// Сессияи дастгирӣ (impersonation) — §19,
// `GET|POST /platform/support-sessions/` ва `POST /{id}/end/`.
//
// *** ЧАРО ИН ФАЙЛ ҶУДОСТ ***
// Ин ягона ҷои тамоми лоиҳа аст, ки токени як корбар ба дасти корбари дигар
// меафтад. Ҳамон далели `backend/apps/platform_admin/views_support.py`: коди
// хатарнок бояд дар ЯК экран бошад, на дар байни шумориши ширкатҳо.

import type { ISODateTime, UUID } from "../index";

/** `SupportSessionSerializer`. */
export interface SupportSession {
  id: UUID;
  /** Super admin-и ВОҚЕӢ, ки сессияро кушод. */
  actor_id: UUID;
  /** Корбаре, ки аз номи ӯ дархостҳо мераванд. */
  target_user_id: UUID;
  company_id: UUID;
  reason: string;
  consent_ref: string;
  read_only: boolean;
  expires_at: ISODateTime;
  revoked_at: ISODateTime | null;
  ended_reason: string;
  /** Сервер ҳисоб мекунад: `revoked_at IS NULL AND expires_at > now`. */
  is_live: boolean;
  created_at: ISODateTime;
}

/**
 * Бадани кушодани сессия — `SupportSessionCreateSerializer`.
 *
 * *** СЕ ҚАРОРИ ОШКОР ***
 * 1. `reason` дар тип ҲАТМИСТ. Serializer онро `required=False` эълон
 *    мекунад, вале `services_support._validate_reason` фавран
 *    `support_session_reason_required` (422) мепартояд — «ихтиёрӣ»-и
 *    serializer доми тоза аст.
 * 2. `read_only` дар тип ҲАТМИСТ ва UI онро ҳамеша ошкоро мефиристад.
 *    Пешфарзи сервер `True` аст, вале такя ба пешфарзи ноаён барои
 *    майдоне, ки «хондан ё навиштан дар ҳисоби бегона»-ро ҳал мекунад,
 *    қобили қабул нест: ҳар дархост бояд нияти худро ошкоро гӯяд.
 * 3. `ttl_minutes` ихтиёрӣ мемонад (сервер `SUPPORT_SESSION_DEFAULT_TTL_MINUTES`
 *    мегузорад), вале UI ҳеҷ гоҳ қимати аз
 *    `SUPPORT_SESSION_MAX_TTL_MINUTES` калонтарро намефиристад.
 */
export interface SupportSessionCreateBody {
  company: UUID;
  target_user: UUID;
  reason: string;
  consent_ref?: string;
  read_only: boolean;
  ttl_minutes?: number;
}

/**
 * Ҷавоби кушодани сессия — `SupportSessionTokenSerializer`.
 *
 * *** `access`/`refresh` ДАР ИН APP ҲЕҶ ГОҲ ИСТИФОДА НАМЕШАВАНД ***
 * Консоли платформа сессияро мекушояд ва онро ҲАМИН ҶО тамом мекунад: он
 * токени ҳисоби бегонаро ба ҳолати худ намегирад ва ҳеҷ гоҳ бо он дархост
 * намефиристад. Токен барои воситаи ҷудои дастгирӣ (CLI/табчаи алоҳида)
 * пешбинӣ шудааст, ва `refresh` ба cookie-и `bh_support_refresh` бо роҳи
 * `/api/v1/platform/` меравад — браузер онро ба сарҳади кормандӣ умуман
 * намефиристад.
 *
 * Майдонҳо дар тип ҳастанд, зеро сервер онҳоро мефиристад ва пинҳон кардани
 * шакли ҷавоб дурӯғи қарордод мебуд.
 */
export interface SupportSessionToken {
  session: SupportSession;
  access: string;
  refresh: string;
  expires_at: ISODateTime;
  max_ttl_minutes: number;
}

/** Бадани `POST /support-sessions/{id}/end/` — `PlatformReasonSerializer`. */
export interface SupportSessionEndBody {
  reason?: string;
}

/** Филтрҳои `GET /platform/support-sessions/`. */
export interface SupportSessionFilters {
  company?: UUID;
  actor?: UUID;
  target_user?: UUID;
  /** `"true"` -> танҳо сессияҳои ҲОЗИР зинда. */
  live?: boolean;
  page?: number;
  page_size?: number;
}

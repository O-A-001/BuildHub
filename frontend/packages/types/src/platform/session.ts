// Сессияи КОНСОЛИ ПЛАТФОРМА (Phase 11.W4-A) — `/api/v1/platform/auth/**`
// ва `/api/v1/platform/me/`.
//
// *** ЧАРО ИН ФАЙЛ ПАЙДО ШУД ***
// То ин мавҷ типи `PlatformMe` дар ХУДИ апп-и `super-admin` мезист ва шарҳи
// он ошкоро мегуфт: «он ба ҳеҷ serializer-и backend мувофиқ нест — объект дар
// МИЗОҶ аз се манбаъ ҷамъ мешавад». Ҳоло backend ҷавоби ВОҚЕИИ `platform/me/`
// дорад (`PlatformMeSerializer`), бинобар ин тип ҷои дурусти худ — пакети
// қарордод — мегирад ва тести contract онро сатр ба сатр бо Python муқоиса
// мекунад.
//
// *** ЧАРО НАҚШ ВА ИҶОЗАТҲО АЗ СЕРВЕР МЕОЯНД, НА АЗ ҶАДВАЛИ МИЗОҶ ***
// `PLATFORM_ROLE_PERMISSIONS` (дар `./common`) нусхаи ҷадвали Python аст ва
// ҳамчун ҳимояи дуюм мемонад, вале манбаи ҲАҚИҚАТ ҳоло ҷавоби сервер аст:
// ҷадвали кӯҳнашудаи мизоҷ метавонист тугмаи «мурда» нишон диҳад ё бандеро
// пинҳон кунад, ки корбар ҳақи он дошт.

import type { ISODateTime, User } from "../index";
import type { PlatformPermissionCode, PlatformRole } from "./common";

/** Бадани `POST /api/v1/platform/auth/login/` — `PlatformLoginSerializer`. */
export interface PlatformLoginBody {
  identifier: string;
  password: string;
  /**
   * Дар serializer ихтиёрӣ, дар амал ҲАТМӢ: ҳар узви платформа бояд дастгоҳи
   * 2FA-и тасдиқшуда дошта бошад, ва барои чунин корбар вуруди бе рамз
   * `mfa_required` (401) мегирад. Форма онро ҳамеша мепурсад.
   */
  totp_code?: string;
}

/**
 * Узвияти платформа дар шакли КӮТОҲ — `PlatformMembershipInfoSerializer`.
 *
 * Ин `PlatformMembership`-и `./member` НЕСТ: он сатри ИДОРАШАВАНДА-и
 * саҳифаи «Дастаи платформа» аст (кӣ дод, кай бекор кард, чаро). Ин ҷо савол
 * дигар аст — «ман кӣ ҳастам?» — ва ҷавоб ду майдон.
 */
export interface PlatformMembershipInfo {
  role: PlatformRole;
  granted_at: ISODateTime;
}

/** `GET /api/v1/platform/me/` — `PlatformMeSerializer`. */
export interface PlatformMe {
  user: User;
  platform_membership: PlatformMembershipInfo;
  /**
   * Кодҳои `platform.*`-и ҲАМИН нақш (`PLATFORM_PERMISSIONS`-и Python).
   *
   * Онҳо бо иҷозатҳои tenant-ии `/auth/me/` ҳеҷ рабте надоранд — namespace-и
   * `platform.` маҳз барои ҳамин ҷудо аст.
   */
  permissions: PlatformPermissionCode[];
}

/**
 * Ҷавоби `POST /api/v1/platform/auth/login/` — `PlatformSessionSerializer`.
 *
 * `refresh` дар бадан ҲЕҶ ГОҲ намеояд: он танҳо дар cookie-и HttpOnly
 * `bh_platform_refresh` мезияд ва JS онро намебинад. `csrf_token` бошад бояд
 * хонда шавад — мизоҷ онро дар сарлавҳаи `X-CSRF-Token` бармегардонад.
 */
export interface PlatformSession extends PlatformMe {
  access: string;
  csrf_token: string;
}

/** Ҷавоби `POST /api/v1/platform/auth/refresh/`. */
export interface PlatformRefreshResult {
  access: string;
  csrf_token?: string;
}

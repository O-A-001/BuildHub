// Сессияи КОНСОЛИ ПЛАТФОРМА (Phase 11.W4-A) — вуруд, гардиш, хуруҷ, «ман».
//
// *** ЧАРО ИН МОДУЛ ПАЙДО ШУД ***
// То ин мавҷ backend ҳеҷ роҳи `platform/auth/` надошт ва консол маҷбур буд
// `POST /api/v1/auth/refresh/`-и КОРМАНДӢ бо cookie-и муштараки `bh_refresh`-ро
// истифода барад. Дар як браузер сессияи dashboard ва сессияи консол ЯК
// сессия буданд: баромад аз консол сессияи кормандро мекушт ва 401 дар консол
// онро барқарор мекард. Ҳоло ҳар ду тараф cookie-и ХУДРО доранд
// (`bh_platform_refresh` бо роҳи `/api/v1/platform/auth/`).
//
// *** ЧАРО `me` ДАР ҲАМИН ФАЙЛ АСТ, НА ДАР МОДУЛИ ҶУДО ***
// `GET /platform/me/` ҷавоби ҲАМОН дарвозаест, ки вуруд онро мекушояд: як
// корбар, як нақш, як маҷмӯи иҷозат. Ҷудо кардани он ду файли се-сатрӣ
// месохт ва хонанда бояд ҳарду мехонд, то бифаҳмад «сессия чист».
//
// *** ИН МОДУЛ ЧИРО ИВАЗ КАРД ***
// `apps/super-admin/app/auth.tsx` нақшро бо СЕ дархости озмоишӣ (`probeRole`)
// хулоса мекард: `members` | `audit` | `support-sessions` — ҳар кадом 403/404
// медиҳад ё не. Он ҳам гарон буд (се дархост дар ҳар логин), ҳам ХУЛОСА буд,
// на ҳақиқат: ҳар нақши нави backend шакли ҷадвалро мешикаст ва консол
// хомӯшона `role: null` мегирифт. Ҳоло нақш аз ҳамон ҷое меояд, ки дарвоза
// онро мехонад.

import type {
  PlatformLoginBody,
  PlatformMe,
  PlatformRefreshResult,
  PlatformSession,
} from "@buildhub/types";
import { PLATFORM_AUTH_ROOT, PLATFORM_ME_ROOT, type PlatformHttp } from "./http";

export function createPlatformAuthApi(http: PlatformHttp) {
  return {
    /**
     * `POST /platform/auth/login/` — сарҳади БЕ auth, throttle `platform_login`.
     *
     * Аз `login`-и кормандӣ САХТТАР маҳдуд аст: як ҳисоби платформавии
     * рабудашуда ба ҲАМАИ tenant-ҳо дастрасӣ медиҳад, на ба яктояш.
     *
     * Се коди хатои ҶУДО, ки саҳифаи вуруд бояд фарқ кунад:
     *   404 `not_found`             — ин ҳисоб узви платформа НЕСТ (мавҷудияти
     *                                 консол қасдан пинҳон мемонад);
     *   403 `platform_mfa_required` — ҳақ ҳаст, вале 2FA фаъол нашудааст;
     *   401 `mfa_required`/`otp_invalid` — рамз наомад ё нодуруст аст.
     *
     * `totp_code` ҳамеша фиристода мешавад; сатри холӣ ба `undefined` табдил
     * меёбад, то serializer майдони холиро рад накунад.
     */
    login(identifier: string, password: string, totpCode?: string): Promise<PlatformSession> {
      const body: PlatformLoginBody = { identifier, password };
      const trimmed = (totpCode ?? "").trim();
      if (trimmed !== "") body.totp_code = trimmed;
      return http.postPublic<PlatformSession>(`${PLATFORM_AUTH_ROOT}login/`, body);
    },

    /**
     * `POST /platform/auth/refresh/` — гардиш аз cookie-и `bh_platform_refresh`.
     *
     * Токен дар бадан НАМЕРАВАД: онро браузер ҳамчун cookie-и HttpOnly
     * мефиристад ва маҳз барои ҳамин сарлавҳаи `X-CSRF-Token` ҳатмист
     * (ниг. `PlatformHttp.refreshSession`).
     */
    refresh(): Promise<PlatformRefreshResult> {
      return http.refreshSession();
    },

    /**
     * `POST /platform/auth/logout/` — 204.
     *
     * ТАНҲО cookie-ҳои консол тоза мешаванд: сессияи кормандии ҳамон браузер
     * зинда мемонад. Ин ҳамон гарави ин мавҷ аст.
     */
    logout(): Promise<void> {
      return http.post<void>(`${PLATFORM_AUTH_ROOT}logout/`);
    },

    /**
     * `GET /platform/me/` — корбар + нақш + иҷозатҳо дар ЯК дархост.
     *
     * Дарвозаи он `IsPlatformStaff` аст, бинобар ин ҷавоб ҳамзамон санҷиши
     * дастрасӣ низ ҳаст: 404 = ҳақ нест, 403 `platform_mfa_required` = 2FA
     * лозим.
     */
    me(): Promise<PlatformMe> {
      return http.get<PlatformMe>(PLATFORM_ME_ROOT);
    },
  };
}

export type PlatformAuthApi = ReturnType<typeof createPlatformAuthApi>;

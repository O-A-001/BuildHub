"use client";

// Аутентификатсияи КОНСОЛИ ПЛАТФОРМА (Phase 11) — қабати ҷудогона аз
// `@buildhub/auth`.
//
// *** ЧАРО ПРОВАЙДЕРИ ҶУДОГОНА, НА `@buildhub/auth` ***
// `AuthProvider`-и кормандӣ дар атрофи TENANT сохта шудааст: `selectCompany`,
// `X-Company-ID`, `hasPermission` аз рӯи узвияти корбар дар ЯК ширкат. Консоли
// платформа мафҳуми ширкати ҷориро УМУМАН надорад — ҳамаи дархостҳои он
// cross-tenant мебошанд ва `HasPlatformPermission` (на `HasActiveCompany`)
// онҳоро дарвоза мекунад. Як `X-Company-ID`-и тасодуфан фиристодашуда
// дархостро ба tenant мебаст ва саволи «ҳамаи ширкатҳо чӣ ҳол доранд?» ба
// ҷавоби як ширкат табдил меёфт.
//
// *** МОДЕЛИ АМНИЯТӢ ***
// * `access` ТАНҲО дар хотираи модул мемонад — ҳеҷ гоҳ дар
//   localStorage/sessionStorage. Баъди навсозии саҳифа он гум мешавад ва аз
//   рӯи cookie барқарор карда мешавад (`refreshSession`);
// * `refresh` дар cookie-и HttpOnly аст ва JS онро намебинад;
// * 2FA дар форма ҲАТМИСТ: `IsPlatformStaff` дастгоҳи TOTP-и тасдиқшударо
//   талаб мекунад ва бе он ҳар дархости `/platform/**` 403
//   `platform_mfa_required` мегирад.
//
// *** ⚠ ҚАРЗИ БАРТАРАФШУДА: СЕССИЯ ДИГАР БО DASHBOARD МУШТАРАК НЕСТ ⚠ ***
// То мавҷи 11.W4-A backend барои консол ҳеҷ роҳи `auth/` надошт ва ин файл
// маҷбур буд `POST /api/v1/auth/refresh/`-и КОРМАНДӢ бо cookie-и муштараки
// `bh_refresh`-ро истифода барад. Дар як браузер сессияи dashboard ва сессияи
// консол ЯК СЕССИЯ буданд:
//   * баромад аз консол сессияи dashboard-ро низ мекушт;
//   * 401 дар консол сессияи dashboard-ро барқарор мекард.
//
// Ҳоло ҳар ду тараф сарҳади ХУДРО доранд:
//   `/api/v1/platform/auth/login|refresh|logout/` + cookie-и
//   `bh_platform_refresh` (роҳ `/api/v1/platform/auth/`) ва
//   `bh_platform_csrf` (роҳ `/api/v1/platform/`).
// Браузер cookie-и кормандиро ба ин роҳҳо УМУМАН намефиристад ва баръакс.
//
// *** ⚠ ҚАРЗИ ДУЮМИ БАРТАРАФШУДА: `probeRole` ⚠ ***
// Нақш пештар аз ШАКЛИ дастрасии endpoint-ҳо хулоса мешуд: се дархости
// озмоишӣ (`members` | `audit` | `support-sessions`) дар ҳар логин. Он ҳам
// гарон буд, ҳам ХУЛОСА буд, на ҳақиқат — ҳар нақши нави backend шакли
// ҷадвалро мешикаст ва консол хомӯшона `role: null` мегирифт. Ҳоло
// `GET /api/v1/platform/me/` нақш ва иҷозатҳоро аз ҳамон ҷое медиҳад, ки
// дарвоза онҳоро мехонад.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ApiClient, ApiClientError, type Tokens } from "@buildhub/api-client";
import {
  PLATFORM_ROLES,
  type PlatformDashboard,
  type PlatformMe as PlatformMeResponse,
  type PlatformPermissionCode,
  type PlatformRole,
  type User,
} from "@buildhub/types";

/**
 * Роҳи барқарорсозии сессия — САРҲАДИ ХУДИ КОНСОЛ.
 *
 * Ҳамон сатр дар backend роҳи cookie-и `bh_platform_refresh` низ ҳаст
 * (`PLATFORM_REFRESH_COOKIE_PATH`). Ҳар кӯчонидани он дар як тараф сессияро
 * хомӯшона мешиканад — тести қарордоди `api-client/src/platform` ҳарду
 * тарафро мебандад.
 */
export const PLATFORM_REFRESH_PATH = "/platform/auth/refresh/";

/**
 * Cookie-и хондашавандаи CSRF-и КОНСОЛ (double-submit).
 *
 * `bh_csrf`-и кормандӣ НЕ: он ба сессияи dashboard тааллуқ дорад ва
 * фиристодани он ба `/platform/auth/refresh/` танҳо 403-и гумроҳкунанда
 * медод — сервер cookie-и `bh_platform_csrf`-ро месанҷад.
 */
const CSRF_COOKIE = "bh_platform_csrf";

/** Токени дастрасӣ — танҳо дар хотира, берун аз React-state. */
let accessTokenInMemory: string | null = null;
/** Қимати CSRF барои сарлавҳаи `X-CSRF-Token`. */
let csrfTokenInMemory: string | null = null;

function readCsrfCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = new RegExp(`(?:^|;\\s*)${CSRF_COOKIE}=([^;]*)`).exec(document.cookie);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

/**
 * Нақши сервер ба нақши ШИНОХТАИ мизоҷ.
 *
 * *** ЧАРО ИН ФИЛТР МОНД, ГАРЧАНДЕ НАҚШ ҲОЛО АЗ СЕРВЕР МЕОЯД ***
 * `PlatformRole` иттиҳоди се сатри собит аст. Агар backend рӯзе нақши чорум
 * илова кунад, `me.role` сатре мешавад, ки ҳеҷ тарҷума ва ҳеҷ шарти UI онро
 * намешиносад. `null` ҳамон ҳолатро ОШКОР мекунад («нақши номаълум») ба ҷои
 * он ки саҳифа сатри хомро ҳамчун калиди тарҷума нишон диҳад. Иҷозатҳо
 * ҳамоно аз СЕРВЕР мегиранд — онҳо ба ин филтр вобаста НЕСТАНД.
 */
function knownRole(role: string): PlatformRole | null {
  return (PLATFORM_ROLES as readonly string[]).includes(role) ? (role as PlatformRole) : null;
}

/**
 * Профили оператори платформа дар ҳолати КОНСОЛ.
 *
 * Ин `PlatformMe`-и `@buildhub/types` (ҷавоби хоми `GET /platform/me/`) НЕСТ:
 * ба он снапшоти аввалини dashboard ҳамроҳ мешавад, зеро ҳамон як дархост
 * ҳам дарвозаро месанҷад ва ҳам саҳифаи асосиро пур мекунад. Типи қарордод
 * бояд МАҲЗ ҷавоби серверро тасвир кунад, бинобар ин омехтани онҳо дар
 * `packages/types` нодуруст мебуд.
 */
export interface PlatformMe {
  user: User;
  /** Нақши шинохта, ё `null` агар backend нақши нав илова карда бошад. */
  role: PlatformRole | null;
  /** Иҷозатҳои амалӣ — рӯирост аз `GET /platform/me/`. */
  permissions: readonly PlatformPermissionCode[];
  /** Снапшоти аввалини dashboard — ҳамон дархосте, ки дарвозаро санҷид. */
  dashboard: PlatformDashboard;
}

export interface PlatformAuthState {
  /** Профили оператор ё `null` (сессия нест / дастрасӣ нест / ҳанӯз номаълум). */
  me: PlatformMe | null;
  /** `true` то анҷоми кӯшиши барқарорсозии сессия ҳангоми боркунӣ. */
  loading: boolean;
  login: (identifier: string, password: string, totp: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  /** Ҳамон `ApiClient`-и муштарак — саҳифаҳо аз он истифода мебаранд. */
  client: ApiClient;
  /**
   * Оё оператор ин иҷозатро дорад.
   *
   * *** ИН ФАҚАТ БАРОИ UI АСТ ***
   * Дарвозаи ҲАҚИҚӢ `HasPlatformPermission`-и сервер мебошад. Ин функсия
   * танҳо бандҳои менюро пинҳон мекунад, то оператори `billing` ба саҳифае
   * наравад, ки ҳатман 403 медиҳад. Ҳеҷ қарори амниятӣ ба он такя намекунад
   * ва ҳар 403/404-и сервер ҳамчун паёми фаҳмо нишон дода мешавад.
   */
  hasPlatformPermission: (code: PlatformPermissionCode) => boolean;
}

const PlatformAuthContext = createContext<PlatformAuthState | null>(null);

/**
 * Хатои «дастрасӣ ба консол нест» — 404-и дарвоза ё 403-и нақш.
 *
 * `IsPlatformStaff` барои корбари бе узвияти платформа ҚАСДАН 404 мепартояд
 * (то худи мавҷудияти консол пинҳон монад), на 403. Барои саҳифаи вуруд ин
 * ҳолати ОДДӢ аст, на носозии система — ва матни он бояд ҳаминро гӯяд.
 */
function isNoAccess(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    (error.status === 404 || error.code === "platform_access_denied")
  );
}

/** Ҷавоби сервер + снапшоти dashboard -> ҳолати консол. */
function toConsoleMe(profile: PlatformMeResponse, dashboard: PlatformDashboard): PlatformMe {
  return {
    user: profile.user,
    role: knownRole(profile.platform_membership.role),
    permissions: profile.permissions,
    dashboard,
  };
}

export function PlatformAuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<PlatformMe | null>(null);
  const [loading, setLoading] = useState(true);

  const client = useMemo(
    () =>
      new ApiClient({
        // `refresh` ҳамеша null аст: он дар cookie-и HttpOnly мемонад ва
        // худи браузер онро мефиристад (`credentials: "include"`).
        getTokens: () => ({ access: accessTokenInMemory, refresh: null }),
        setTokens: (t: Tokens) => {
          accessTokenInMemory = t.access;
        },
        csrfToken: () => csrfTokenInMemory ?? readCsrfCookie(),
        refreshPath: PLATFORM_REFRESH_PATH,
        // `companyId` ҚАСДАН НЕСТ: консол tenant надорад ва `X-Company-ID`
        // дархости cross-tenant-ро ба як ширкат мебаст.
      }),
    []
  );

  const refreshMe = useCallback(async () => {
    try {
      // ДУ дархост, на шаш. `me/` корбар + нақш + иҷозатҳоро дар як ҷавоб
      // медиҳад ва ҳамзамон дарвозаро месанҷад (404 = ҳақ нест); `dashboard/`
      // снапшоти саҳифаи асосиро меорад. Онҳо ба ҳам вобаста нестанд,
      // бинобар ин параллел мераванд.
      const [profile, dashboard] = await Promise.all([
        client.platform.auth.me(),
        client.platform.dashboard.get(),
      ]);
      setMe(toConsoleMe(profile, dashboard));
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, [client]);

  // Барқарорсозии сессия ҳангоми боркунӣ: access дар хотира нест, вале
  // cookie-и refresh метавонад боқӣ монда бошад — аввал refresh, баъд me.
  useEffect(() => {
    csrfTokenInMemory = readCsrfCookie();

    let cancelled = false;
    const restore = async (): Promise<void> => {
      try {
        const session = await client.platform.auth.refresh();
        accessTokenInMemory = session.access;
        if (session.csrf_token) csrfTokenInMemory = session.csrf_token;
      } catch {
        // Cookie нест ё эътибор надорад — ҳолати ОДДИИ меҳмон, на хато.
        accessTokenInMemory = null;
        if (!cancelled) {
          setMe(null);
          setLoading(false);
        }
        return;
      }
      if (!cancelled) await refreshMe();
    };

    void restore();
    return () => {
      cancelled = true;
    };
  }, [client, refreshMe]);

  const login = useCallback(
    async (identifier: string, password: string, totp: string) => {
      // Вуруд ба сарҳади ХУДИ консол меравад: дарвоза (узвият + 2FA) ҳамон
      // ҷо кор мекунад, бинобар ин хатои «ин ҳисоб ба консол ҳақ надорад»
      // (404) ва «2FA-ро фаъол кун» (403) фавран ба даъваткунанда мерасанд —
      // саҳифаи вуруд бояд онҳоро аз «парол нодуруст» фарқ гузорад.
      const session = await client.platform.auth.login(identifier, password, totp);
      accessTokenInMemory = session.access;
      csrfTokenInMemory = session.csrf_token || readCsrfCookie();

      // Нақш ва иҷозатҳо АЛЛАКАЙ дар ҷавоби вуруд ҳастанд — ҳеҷ дархости
      // иловагӣ барои «ман кӣ ҳастам?» лозим нест. Танҳо снапшоти dashboard
      // мемонад.
      const dashboard = await client.platform.dashboard.get();
      setMe(toConsoleMe(session, dashboard));
      setLoading(false);
    },
    [client]
  );

  const logout = useCallback(async () => {
    try {
      // `POST /platform/auth/logout/` — ТАНҲО сессия ва cookie-ҳои КОНСОЛ.
      // Сессияи кормандии ҳамон браузер даст нахӯрда мемонад.
      await client.platform.auth.logout();
    } catch {
      // Сессия дар сервер аллакай мурда бошад ҳам, ҳолати маҳаллӣ бояд тоза
      // шавад — вагарна оператор дар консоли «зомбӣ» мемонд.
    } finally {
      accessTokenInMemory = null;
      csrfTokenInMemory = null;
      setMe(null);
      setLoading(false);
    }
  }, [client]);

  const hasPlatformPermission = useCallback(
    (code: PlatformPermissionCode) => me !== null && me.permissions.includes(code),
    [me]
  );

  const value = useMemo<PlatformAuthState>(
    () => ({ me, loading, login, logout, refreshMe, client, hasPlatformPermission }),
    [me, loading, login, logout, refreshMe, client, hasPlatformPermission]
  );

  return <PlatformAuthContext.Provider value={value}>{children}</PlatformAuthContext.Provider>;
}

export function usePlatformAuth(): PlatformAuthState {
  const ctx = useContext(PlatformAuthContext);
  if (!ctx) throw new Error("usePlatformAuth must be used within <PlatformAuthProvider>");
  return ctx;
}

export { isNoAccess };

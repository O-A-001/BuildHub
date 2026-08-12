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
// *** ⚠ ҚАРЗИ ОШКОР: COOKIE-И СЕССИЯ БО DASHBOARD МУШТАРАК АСТ ⚠ ***
// Backend барои консол ҳеҷ роҳи `/platform/auth/refresh/` НАДОРАД —
// `apps/platform_admin/urls.py` танҳо ҳашт роҳи домениро эълон мекунад ва
// ҳеҷ `auth/` дар байни онҳо нест (тести
// `api-client/src/platform/__tests__/contract.test.ts` ин ҳолатро САБТ
// мекунад). Cookie-и `bh_support_refresh` бо роҳи `/api/v1/platform/` ҳаст,
// вале он ба сессияи ДАСТГИРӢ (impersonation) тааллуқ дорад, на ба худи
// оператор.
//
// Оқибат: консол маҷбур аст ҳамон `/auth/refresh/`-и КОРМАНДӢ ва ҳамон
// cookie-и `bh_refresh`-ро истифода барад. Яъне дар як браузер сессияи
// dashboard ва сессияи консол ЯК СЕССИЯанд:
//   * баромад аз консол сессияи dashboard-ро низ мекушад;
//   * 401 дар консол метавонад сессияи dashboard-ро барқарор кунад.
// Ин хатари воқеии бархӯрди сессия аст. Ҳалли дуруст — роҳи
// `/platform/auth/refresh/` бо cookie-и ҷудо дар backend; то он вақт banner-и
// «Реҷаи платформа» ягона чизест, ки корбарро огоҳ мекунад.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ApiClient, ApiClientError, type Tokens } from "@buildhub/api-client";
import {
  PLATFORM_ROLE_PERMISSIONS,
  type PlatformDashboard,
  type PlatformPermissionCode,
  type PlatformRole,
  type User,
} from "@buildhub/types";

/**
 * Роҳи барқарорсозии сессия.
 *
 * ҲОЗИР ин роҳи КОРМАНДӢ аст — ниг. блоки «ҚАРЗИ ОШКОР» дар боло. Он ҳамчун
 * константаи номдор нигоҳ дошта мешавад, то рӯзи пайдо шудани
 * `/platform/auth/refresh/` як сатр иваз шавад.
 */
export const PLATFORM_REFRESH_PATH = "/auth/refresh/";

/** Cookie-и хондашавандаи CSRF-и сессияи кормандӣ (double-submit). */
const CSRF_COOKIE = "bh_csrf";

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
 * Профили оператори платформа.
 *
 * *** ЧАРО ИН ТИП ДАР `packages/types` НЕСТ ***
 * Он ба ҳеҷ serializer-и backend мувофиқ нест: сервер ҳеҷ endpoint-и
 * `platform/me/` надорад ва ин объект дар МИЗОҶ аз се манбаъ ҷамъ мешавад —
 * `/auth/me/` (корбар), санҷиши дастрасии endpoint-ҳо (нақш) ва ҷадвали
 * собити `PLATFORM_ROLE_PERMISSIONS` (иҷозатҳо). Гузоштани он дар пакети
 * қарордод маънои эълони қарордоди НАМАВҶУД мебуд.
 */
export interface PlatformMe {
  user: User;
  /** Нақши хулосашуда, ё `null` агар шакли дастрасӣ ба ҳеҷ нақш рост наояд. */
  role: PlatformRole | null;
  /** Иҷозатҳои амалӣ — аз нақш, ё аз санҷиши мустақим ҳангоми номаълумӣ. */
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

/**
 * Нақшро аз шакли дастрасии endpoint-ҳо хулоса мекунад.
 *
 * *** ЧАРО САНҶИШИ ҚОБИЛИЯТ, НА ДАРХОСТИ `me` ***
 * Backend ҳеҷ ҷавобе надорад, ки нақш ё иҷозати платформаро бигӯяд: на
 * `/platform/dashboard/`, на ягон endpoint-и дигар онро намебарорад. Ягона
 * маълумоти дастрас ҷавоби ҲАР endpoint аст, ва азбаски ҷадвали
 * `PLATFORM_PERMISSIONS` собит аст, се санҷиш нақшро ЯГОНА муайян мекунад:
 *
 *   members (company_manage) | audit (audit_view) | sessions (impersonate)
 *   ------------------------ | ------------------ | ---------------------
 *   super_admin        ҳа    |        ҳа          |         ҳа
 *   support            не    |        ҳа          |         ҳа
 *   billing            не    |        не          |         не
 *
 * Ҳар се дархост `page_size=1` мегиранд — гарони онҳо як сатр аст. Ҳар се
 * scope-и `platform_read`-и муштарак доранд, бинобар ин throttle-и
 * `platform_impersonate` (сахттарин) даст намерасад: он танҳо ба `POST`-и
 * кушодани сессия дахл дорад... `GET /support-sessions/` низ дар ҳамон scope
 * аст, вале як хониш дар як логин хатари воқеӣ надорад.
 *
 * ҚАРЗ: ин се дархост дар ҳар логин иловагианд. Endpoint-и `platform/me/`
 * ҳамаашонро бо ЯК ҷавоб иваз мекунад ва хулосаро аз тахмин ба ҳақиқат
 * мебарорад.
 */
async function probeRole(client: ApiClient): Promise<{
  role: PlatformRole | null;
  probed: PlatformPermissionCode[];
}> {
  const allowed = async (call: () => Promise<unknown>): Promise<boolean> => {
    try {
      await call();
      return true;
    } catch (error) {
      // 403/404 маънои «ҳақ нест». Ҳар хатои ДИГАР (шабака, 500) набояд
      // ҳамчун «ҳақ нест» хонда шавад — вагарна як носозии лаҳзаӣ менюи
      // super admin-ро холӣ мекард.
      if (error instanceof ApiClientError && (error.status === 403 || error.status === 404)) {
        return false;
      }
      throw error;
    }
  };

  const [canManage, canAudit, canImpersonate] = await Promise.all([
    allowed(() => client.platform.members.list({ page_size: 1 })),
    allowed(() => client.platform.audit.list({ page_size: 1 })),
    allowed(() => client.platform.supportSessions.list({ page_size: 1 })),
  ]);

  const probed: PlatformPermissionCode[] = ["platform.access", "platform.company_view"];
  if (canManage) probed.push("platform.company_manage");
  if (canAudit) probed.push("platform.audit_view");
  if (canImpersonate) probed.push("platform.impersonate");

  if (canManage && canAudit && canImpersonate) return { role: "super_admin", probed };
  if (!canManage && canAudit && canImpersonate) return { role: "support", probed };
  if (!canManage && !canAudit && !canImpersonate) return { role: "billing", probed };
  // Шакли ношинос: ҷадвали backend тағйир ёфтааст. Мо ҳеҷ нақшро тахмин
  // намекунем ва танҳо ҳамон чизеро, ки ВОҚЕАН санҷидем, мегузорем.
  return { role: null, probed };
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
      // Қадами 1 — дарвозаи умумӣ. `platform.access` ягона иҷозатест, ки ҳар
      // се нақш доранд, бинобар ин маҳз ин дархост ҷавоб медиҳад «оё ин
      // корбар умуман ба консол ҳақ дорад».
      const dashboard = await client.platform.dashboard.get();
      // Қадами 2 — корбар. `/auth/me/`-и умумӣ; консол аз он танҳо
      // `user`-ро мегирад ва `permissions`-и КОРМАНДИИ онро НАДИДА мегирад:
      // онҳо кодҳои tenant-ӣ мебошанд ва ба `platform.*` ҳеҷ рабте надоранд.
      const account = await client.me();
      // Қадами 3 — нақш.
      const { role, probed } = await probeRole(client);
      setMe({
        user: account.user,
        role,
        permissions: role === null ? probed : PLATFORM_ROLE_PERMISSIONS[role],
        dashboard,
      });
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
        const session = await client.refreshSession();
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
      // `totp_code` ҳамеша фиристода мешавад: login-и умумӣ онро талаб
      // намекунад, вале консол бе 2FA дар қадами ДУЮМ 403 мегирифт ва
      // корбар сабабро намедонист. Сатри холӣ ба `undefined` табдил меёбад,
      // то serializer майдони холиро рад накунад.
      const trimmed = totp.trim();
      const session = await client.login(identifier, password, trimmed === "" ? undefined : trimmed);
      accessTokenInMemory = session.access;
      csrfTokenInMemory = session.csrf_token ?? readCsrfCookie();

      // Дарвозаи консолро ФАВРАН месанҷем ва хаторо ба даъваткунанда
      // мепартоем: саҳифаи вуруд бояд байни «парол нодуруст» ва «ин ҳисоб
      // ба консол ҳақ надорад» фарқ гузорад.
      const dashboard = await client.platform.dashboard.get();
      const account = await client.me();
      const { role, probed } = await probeRole(client);
      setMe({
        user: account.user,
        role,
        permissions: role === null ? probed : PLATFORM_ROLE_PERMISSIONS[role],
        dashboard,
      });
      setLoading(false);
    },
    [client]
  );

  const logout = useCallback(async () => {
    try {
      await client.logout();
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

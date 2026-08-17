"use client";

// Контексти аутентификатсияи клиент.
//
// МОДЕЛИ АМНИЯТӢ (§17):
// * `refresh` дар cookie-и **HttpOnly** аст — JavaScript ба он умуман дастрасӣ
//   надорад, бинобар ин XSS онро дузда наметавонад. Он ҳеҷ гоҳ ба localStorage
//   навишта намешавад.
// * `access` танҳо дар ХОТИРАИ модул мемонад (дар localStorage/sessionStorage
//   нест). Баъди навсозии саҳифа он гум мешавад ва аз рӯи cookie-и refresh
//   барқарор карда мешавад.
// * `csrf_token` (cookie-и хондашаванда) барои ҳимояи double-submit нигоҳ
//   дошта мешавад ва дар сарлавҳаи `X-CSRF-Token` баргардонида мешавад.
// * Танҳо `companyId` дар localStorage мемонад — он сирри амниятӣ нест.
//
// Сервер ҳамоно манбаи ҳақиқат аст: ҳар дархост аз нав авторизатсия мешавад.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ApiClient, type Tokens } from "@buildhub/api-client";
import type { MeResponse } from "@buildhub/types";

const COMPANY_KEY = "bh.company";
/** Калидҳои кӯҳна — ҳангоми боркунӣ тоза мешаванд (migration). */
const LEGACY_KEYS = ["bh.access", "bh.refresh"];

/**
 * Ҳамаи ҳолати мизоҷи BuildHub-ро аз `localStorage` мебарорад.
 *
 * *** ЧАРО ПРЕФИКС, НА РӮЙХАТИ НОМҲО ***
 *
 * То Phase 18 `logout()` танҳо `bh.company`-ро тоза мекард. E2E-и саҳроӣ нишон
 * дод, ки пас аз баромад ЯГОНА калиди боқимонда `bh.field.outbox.v1` аст — ва
 * он матни ОШКОРи эзоҳи корӣ ва номи вазифаро нигоҳ медорад.
 *
 * Дар бригада як телефон дасти чанд нафар мегардад, яъне корбари НАВ эзоҳи
 * корбари пешинро мебинад. Ин ихроҷи маълумот аст, на нороҳатӣ.
 *
 * Рӯйхати номҳо ин масъаларо ТАКРОР мекард: ҳар хусусияти нав калиди худро
 * илова мекунад ва касе ин ҷоро фаромӯш мекунад — маҳз ҳамин рух дод. Префикс
 * онро сохторан мебандад: фазои номи `bh.` аз они мост ва баромад набояд дар
 * он чизе гузорад.
 */
function clearClientStorage(): void {
  if (typeof window === "undefined") return;
  try {
    const doomed: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && key.startsWith("bh.")) doomed.push(key);
    }
    for (const key of doomed) window.localStorage.removeItem(key);
  } catch {
    /* реҷаи private-и Safari — набудани анбор набояд баромадро бишканад */
  }
}

/** Токени дастрасӣ — танҳо дар хотира, берун аз React-state. */
let accessTokenInMemory: string | null = null;
/** Қимати CSRF барои сарлавҳаи X-CSRF-Token. */
let csrfTokenInMemory: string | null = null;

function readCompany(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(COMPANY_KEY);
}

function writeCompany(value: string | null): void {
  if (typeof window === "undefined") return;
  if (value === null) window.localStorage.removeItem(COMPANY_KEY);
  else window.localStorage.setItem(COMPANY_KEY, value);
}

/** Токенҳои кӯҳнаро аз localStorage тоза мекунад (як маротиба). */
function purgeLegacyTokens(): void {
  if (typeof window === "undefined") return;
  for (const key of LEGACY_KEYS) window.localStorage.removeItem(key);
}

/** Қимати cookie-и CSRF-ро мехонад (он HttpOnly НЕСТ). */
function readCsrfCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)bh_csrf=([^;]*)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export interface AuthState {
  me: MeResponse | null;
  loading: boolean;
  companyId: string | null;
  client: ApiClient;
  login: (identifier: string, password: string, totp?: string) => Promise<void>;
  selectCompany: (companyId: string) => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (code: string) => boolean;
  refreshMe: () => Promise<void>;
  /**
   * Токени ҷории дастрасӣ, ё `null` агар сессия набошад.
   *
   * ЧАРО ин лозим аст: қабати CRM бо он мавҷудияти сессияро месанҷад ва
   * дархостҳои ёридиҳанда (масалан гирифтани ws-ticket) месозад. ЭЗОҲИ
   * АМНИЯТӢ: худи токен дигар ба URL-и WebSocket НАМЕРАВАД — handshake бо
   * ticket-и якдафъаина меравад (`POST /notifications/ws-ticket/`, TTL<=60s),
   * то JWT-и дарозумр ба access log-и nginx наафтад. Токен ҲЕҶ ГОҲ ба
   * localStorage навишта намешавад — ин қоидаи амниятӣ бетағйир мемонад.
   */
  accessToken: () => string | null;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [companyId, setCompanyId] = useState<string | null>(null);

  const client = useMemo(
    () =>
      new ApiClient({
        // `refresh` ҳамеша null аст: он дар cookie-и HttpOnly мемонад ва
        // худи браузер онро мефиристад.
        getTokens: () => ({ access: accessTokenInMemory, refresh: null }),
        setTokens: (t: Tokens) => {
          accessTokenInMemory = t.access;
        },
        companyId: () => readCompany(),
        csrfToken: () => csrfTokenInMemory ?? readCsrfCookie(),
      }),
    []
  );

  const refreshMe = useCallback(async () => {
    try {
      setMe(await client.me());
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, [client]);

  // Барқарорсозии сессия ҳангоми боркунӣ: access дар хотира нест, вале
  // cookie-и refresh метавонад боқӣ монда бошад — аввал refresh, баъд me.
  useEffect(() => {
    purgeLegacyTokens();
    setCompanyId(readCompany());
    csrfTokenInMemory = readCsrfCookie();

    let cancelled = false;
    const restore = async () => {
      try {
        const res = await client.refreshSession();
        if (cancelled) return;
        accessTokenInMemory = res.access;
        if (res.csrf_token) csrfTokenInMemory = res.csrf_token;
        await refreshMe();
      } catch {
        if (!cancelled) {
          accessTokenInMemory = null;
          setMe(null);
          setLoading(false);
        }
      }
    };
    void restore();
    return () => {
      cancelled = true;
    };
  }, [client, refreshMe]);

  const login = useCallback(
    async (identifier: string, password: string, totp?: string) => {
      const res = await client.login(identifier, password, totp);
      accessTokenInMemory = res.access;
      csrfTokenInMemory = res.csrf_token ?? readCsrfCookie();
      await refreshMe();
    },
    [client, refreshMe]
  );

  const selectCompany = useCallback(
    async (id: string) => {
      const res = await client.selectCompany(id);
      accessTokenInMemory = res.access;
      writeCompany(id);
      setCompanyId(id);
      await refreshMe();
    },
    [client, refreshMe]
  );

  const logout = useCallback(async () => {
    try {
      await client.logout();
    } catch {
      /* хуруҷ ҳатто ҳангоми хатои шабака идома меёбад */
    }
    accessTokenInMemory = null;
    csrfTokenInMemory = null;
    // `writeCompany(null)` танҳо ЯК калидро мебардорад; баромад бояд ҲЕҶ чизи
    // корбари пешинро дар дастгоҳ нагузорад — ниг. `clearClientStorage`.
    clearClientStorage();
    setCompanyId(null);
    setMe(null);
  }, [client]);

  const hasPermission = useCallback(
    (code: string) => Boolean(me?.permissions.includes(code)),
    [me]
  );

  const value: AuthState = {
    me,
    loading,
    companyId,
    client,
    login,
    selectCompany,
    logout,
    hasPermission,
    refreshMe,
    accessToken: () => accessTokenInMemory,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}

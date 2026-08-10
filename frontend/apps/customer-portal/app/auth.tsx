"use client";

// Аутентификатсияи ХАРИДОР (Phase 9) — қабати ҷудогона аз `@buildhub/auth`.
//
// *** ЧАРО ПРОВАЙДЕРИ ҶУДОГОНА, НА `@buildhub/auth` ***
// `AuthProvider`-и кормандӣ `selectCompany`, `hasPermission` ва
// `X-Company-ID`-ро дорад: он аз рӯи узвияти корманд дар якчанд ширкат
// сохта шудааст. Харидор ҳеҷ гоҳ ширкат интихоб намекунад ва ҳеҷ permission
// надорад — доираи ӯ аз худи token меояд. Такрори он қабат ин ҷо на
// «дубликат», балки ҶУДОКУНИИ қасдан аст: ҳар қобилияти кормандӣ, ки ба
// портал медарояд, хатари ҳамдастрасӣ мешавад.
//
// *** МОДЕЛИ АМНИЯТӢ (ҳамон қоидаҳои §17) ***
// * `refresh` дар cookie-и HttpOnly-и ҶУДОГОНАИ портал (`bh_portal_refresh`)
//   аст — JavaScript (ва бинобар ин XSS) ба он дастрасӣ надорад;
// * `access` ТАНҲО дар хотираи модул мемонад — ҳеҷ гоҳ дар
//   localStorage/sessionStorage. Баъди навсозии саҳифа он гум мешавад ва аз
//   рӯи cookie барқарор карда мешавад (`refreshSession`);
// * `refreshPath` ҳатман ба `/portal/auth/refresh/` гузошта мешавад — бе он
//   `ApiClient` ба `/auth/refresh/`-и КОРМАНДӢ мезад ва дар браузере, ки
//   dashboard низ кушода аст, портал сессияи кормандро барқарор мекард.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ApiClient, type Tokens } from "@buildhub/api-client";
import { createFilesApi, type FilesApi } from "@buildhub/api-client/src/files";
import type { CustomerPortalMe } from "@buildhub/types";

/** Роҳи барқарорсозии сессияи ПОРТАЛ (на `/auth/refresh/`-и кормандӣ). */
const PORTAL_REFRESH_PATH = "/portal/auth/refresh/";

/** Cookie-и хондашавандаи CSRF-и портал (double-submit). */
const PORTAL_CSRF_COOKIE = "bh_portal_csrf";

/** Токени дастрасӣ — танҳо дар хотира, берун аз React-state. */
let accessTokenInMemory: string | null = null;
/** Қимати CSRF барои сарлавҳаи `X-CSRF-Token`. */
let csrfTokenInMemory: string | null = null;

function readCsrfCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = new RegExp(`(?:^|;\\s*)${PORTAL_CSRF_COOKIE}=([^;]*)`).exec(document.cookie);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export interface CustomerAuthState {
  /** Профили харидор ё `null` (сессия нест / ҳанӯз маълум нест). */
  me: CustomerPortalMe | null;
  /** `true` то анҷоми кӯшиши барқарорсозии сессия ҳангоми боркунӣ. */
  loading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  activate: (token: string, password: string) => Promise<void>;
  refreshMe: () => Promise<void>;
  /** Ҳамон `ApiClient`-и муштарак — саҳифаҳои домен аз он истифода мебаранд. */
  client: ApiClient;
  /**
   * Боркунии файл (`presign -> PUT -> complete`) барои далели пардохт.
   *
   * ЯГОНА ҷои истифода — форма дар `/payments`. Он бо ҲАМОН токени портал
   * кор мекунад (ниг. `portalFilesSession`), на бо сессияи кормандии
   * `browserFilesSession()`.
   */
  files: FilesApi;
}

const CustomerAuthContext = createContext<CustomerAuthState | null>(null);

export function CustomerAuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<CustomerPortalMe | null>(null);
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
        refreshPath: PORTAL_REFRESH_PATH,
        // `companyId` ҚАСДАН НЕСТ: харидор ширкат интихоб намекунад —
        // tenant аз худи token меояд.
      }),
    []
  );

  /**
   * `FilesApi` бо сессияи ПОРТАЛ.
   *
   * Ду тафовути муҳим аз `browserFilesSession()`:
   *   * `companyId` ҳамеша `null` — харидор ширкат интихоб намекунад ва
   *     `localStorage["bh.company"]`-и dashboard ба дархости ӯ намеафтад;
   *   * `setAccessToken(null)` НАДИДА гирифта мешавад: `FilesApi` навсозии
   *     худро аз роҳи КОРМАНДӢ (`/auth/refresh/`) мекунад ва он дар портал
   *     ҳамеша ноком аст — агар мо ба он гӯш мекардем, як 401-и файл
   *     сессияи пурраи харидорро мекушт.
   */
  const files = useMemo(
    () =>
      createFilesApi({
        getAccessToken: () => accessTokenInMemory,
        setAccessToken: (token) => {
          if (token !== null) accessTokenInMemory = token;
        },
        companyId: () => null,
        csrfToken: () => csrfTokenInMemory ?? readCsrfCookie(),
      }),
    []
  );

  const refreshMe = useCallback(async () => {
    try {
      setMe(await client.customerPortal.me.get());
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
        // Cookie нест ё эътибор надорад — ин ҳолати ОДДИИ меҳмон аст, на хато.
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

  const applySession = useCallback(
    (access: string, csrf?: string) => {
      accessTokenInMemory = access;
      csrfTokenInMemory = csrf ?? readCsrfCookie();
    },
    []
  );

  const login = useCallback(
    async (identifier: string, password: string) => {
      const session = await client.customerPortal.login({ identifier, password });
      applySession(session.access, session.csrf_token);
      await refreshMe();
    },
    [applySession, client, refreshMe]
  );

  const activate = useCallback(
    async (token: string, password: string) => {
      const session = await client.customerPortal.activate({ token, password });
      applySession(session.access, session.csrf_token);
      await refreshMe();
    },
    [applySession, client, refreshMe]
  );

  const logout = useCallback(async () => {
    try {
      await client.customerPortal.logout();
    } catch {
      // Сессия дар сервер аллакай мурда бошад ҳам, ҳолати маҳаллӣ бояд тоза
      // шавад — вагарна корбар дар кабинети «зомбӣ» мемонд.
    } finally {
      accessTokenInMemory = null;
      csrfTokenInMemory = null;
      setMe(null);
      setLoading(false);
    }
  }, [client]);

  const value = useMemo<CustomerAuthState>(
    () => ({ me, loading, login, logout, activate, refreshMe, client, files }),
    [me, loading, login, logout, activate, refreshMe, client, files]
  );

  return <CustomerAuthContext.Provider value={value}>{children}</CustomerAuthContext.Provider>;
}

export function useCustomerAuth(): CustomerAuthState {
  const ctx = useContext(CustomerAuthContext);
  if (!ctx) throw new Error("useCustomerAuth must be used within <CustomerAuthProvider>");
  return ctx;
}

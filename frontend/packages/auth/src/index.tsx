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

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ApiClient, ApiClientError, type Tokens } from "@buildhub/api-client";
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

/**
 * Сабаби дастрас набудани сессия.
 *
 * *** ЧАРО ИН ТИП УМУМАН ВУҶУД ДОРАД ***
 *
 * То ин ҷо `AuthProvider` хатои `refreshSession()`-ро БУТУН фурӯ мебурд ва ба
 * истеъмолкунанда танҳо `me === null` медод. Вале дар паси ин як қимат ДУ
 * ҳолати комилан гуногун мехобанд:
 *
 *   * сервер гуфт «токени ту қабул нашуд» (401) — сессия воқеан тамом шуд;
 *   * дархост УМУМАН ба сервер нарасид — сессия эҳтимол зинда аст.
 *
 * Дар объекти сохтмонӣ ҳолати дуюм маъмул аст: телефон ба Wi-Fi васл мешавад,
 * ки интернет надорад (портали captive, роутери мурда, SIM-и тамомшуда).
 * `navigator.onLine` `true` мемонад, вале ҳар дархост меафтад. Бе ин тасниф
 * барномаи майдонӣ коргари сессияаш ДУРУСТро ба саҳифаи вуруд мепартофт ва ӯ
 * ба хулосаи «маро аз система бароварданд» меомад.
 */
export type SessionErrorKind = "network" | "expired";

/**
 * Хатои барқарорсозии сессияро ба ду ҳолати воқеӣ тақсим мекунад.
 *
 * *** ҚОИДА: ТАНҲО СЕРВЕРИ МО МЕТАВОНАД БИГӮЯД, КИ СЕССИЯ МУРД ***
 *
 * `expired` танҳо он гоҳ, ки ҷавоб АЗ САРҲАДИ МО омада бошад ва он ошкоро
 * дархостро рад карда бошад: 401 (токен қабул нашуд) ё 403 (масалан
 * `csrf_token_mismatch` — сессия дигар барқарорнашаванда аст).
 *
 * Санҷиши `code !== "internal_error"` тасодуфӣ нест. `ApiClient.parse` маҳз
 * ҳамин рамзро ҳангоми бадани ҒАЙРИ-JSON месозад — яъне ҳангоми саҳифаи HTML-и
 * портал ё прокси. Сарҳади мо ҳеҷ гоҳ 401/403-ро бо `internal_error`
 * намедиҳад (`apps/common/exceptions.py`: `AUTHENTICATION_REQUIRED`,
 * `PERMISSION_DENIED`), бинобар ин ин ҷуфт ҷавоби ВОҚЕИИ моро аз саҳифаи
 * бегона ҷудо мекунад.
 *
 * Ҳар чизи дигар — радшавии `fetch`, 5xx-и шлюз, 511, вақти тамомшуда, бадани
 * HTML-и портал — «шабака» аст. Ин пешфарзи ЭҲТИЁТКОР аст: хатои тасниф дар ин
 * тараф корбарро дар экрани ростқавлонаи «пайваст нест» мемонад, дар ҳоле ки
 * хатои тасниф дар тарафи муқобил маҳз ҳамон камбудиро барқарор мекард, ки ин
 * код барои бастани он навишта шудааст.
 */
function classifySessionError(error: unknown): SessionErrorKind {
  if (error instanceof ApiClientError && (error.status === 401 || error.status === 403)) {
    return error.code === "internal_error" ? "network" : "expired";
  }
  return "network";
}

export interface AuthState {
  me: MeResponse | null;
  loading: boolean;
  /**
   * Чаро сессия дастрас нест — ё `null`, агар ҳеҷ хато набошад.
   *
   * `"network"` маънои «ба сервер нарасидем»-ро дорад ва истеъмолкунанда
   * набояд онро ҳамчун баромад шарҳ диҳад. `"expired"` маънои ҷавоби возеҳи
   * сервер «токен қабул нашуд»-ро дорад — маҳз ин ҳолат ба саҳифаи вуруд
   * мебарад.
   */
  sessionError: SessionErrorKind | null;
  companyId: string | null;
  client: ApiClient;
  login: (identifier: string, password: string, totp?: string) => Promise<void>;
  selectCompany: (companyId: string) => Promise<void>;
  /**
   * Сессияи тайёрро қабул мекунад (масалан, аз ҷавоби `signup`, ки access ва
   * csrf_token-ро худаш бармегардонад). Бе ин, даъвати аввалини
   * `selectCompany` баъди signup ноilоҷ ба refresh мерафт ва дар браузере,
   * ки cookie-и CSRF-и кӯҳна дорад, бо `csrf_token_mismatch` меафтод.
   */
  adoptSession: (access: string, csrfToken?: string | null) => void;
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
  const [sessionError, setSessionError] = useState<SessionErrorKind | null>(null);

  /**
   * Нусхаи `sessionError` берун аз render.
   *
   * ЧАРО: кӯшиши такрорӣ аз ОБУНАИ ҳодиса (`online`, `visibilitychange`) сар
   * мешавад. Агар обуна ба худи `sessionError` вобаста мешуд, ҳар тағйири он
   * эффектро аз нав месохт; агар вобаста намешуд, closure қимати КӮҲНАро
   * медид. Ref ҳарду мушкилро мебандад — ҳамон қароре, ки `isOnlineNow()` дар
   * қабати майдонӣ гирифтааст.
   */
  const sessionErrorRef = useRef<SessionErrorKind | null>(null);

  const applySessionError = useCallback((kind: SessionErrorKind | null) => {
    sessionErrorRef.current = kind;
    setSessionError(kind);
  }, []);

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
      applySessionError(null);
    } catch (error) {
      // *** ЧАРО `setMe(null)` ДАР ҲАР ДУ ҲОЛАТ МЕМОНАД ***
      // Ин рафтори ПЕШТАРАИ ин метод аст ва ҳар истеъмолкунандаи `AuthState`
      // (пеш аз ҳама `(protected)/layout.tsx`) ба он такя мекунад. Ислоҳи
      // ҳозира бояд ТАНҲО маълумоти нав илова кунад, на рафтори бахшҳои
      // дигарро иваз. Қабати майдонӣ қарори худро аз рӯи `sessionError`
      // мегирад, на аз рӯи `me`.
      setMe(null);
      applySessionError(classifySessionError(error));
    } finally {
      setLoading(false);
    }
  }, [client, applySessionError]);

  // Барқарорсозии сессия ҳангоми боркунӣ: access дар хотира нест, вале
  // cookie-и refresh метавонад боқӣ монда бошад — аввал refresh, баъд me.
  useEffect(() => {
    purgeLegacyTokens();
    setCompanyId(readCompany());
    csrfTokenInMemory = readCsrfCookie();

    let cancelled = false;
    const restore = async () => {
      setLoading(true);
      try {
        const res = await client.refreshSession();
        if (cancelled) return;
        accessTokenInMemory = res.access;
        if (res.csrf_token) csrfTokenInMemory = res.csrf_token;
        await refreshMe();
      } catch (error) {
        if (cancelled) return;
        const kind = classifySessionError(error);
        // Токенро ТАНҲО он гоҳ мепартоем, ки сервер ошкоро онро рад карда
        // бошад. Ҳангоми хатои шабака ҳеҷ далеле нест, ки он мурдааст —
        // партофтани он сессияи ЗИНДАро бе сабаб мекушт.
        if (kind === "expired") {
          accessTokenInMemory = null;
          setMe(null);
        }
        applySessionError(kind);
        setLoading(false);
      }
    };
    void restore();

    // --- кӯшиши такрорӣ -----------------------------------------------------
    //
    // Бе ин ҳолати `network` ДОИМӢ мешуд: қабати майдонӣ гузаришро мебандад ва
    // касе онро дигар намекушояд — яъне ислоҳ як камбудиро ба камбудии дигар
    // иваз мекард.
    //
    // ДУ ҳодиса лозим аст, зеро ду сенария вуҷуд дорад:
    //
    //   * `online` — браузер худаш набудани шабакаро дида буд ва ҳоло
    //     бозгашти онро эълон мекунад;
    //   * `visibilitychange` — портали captive ҳодисаи `online` ҲЕҶ ГОҲ
    //     намедиҳад (`navigator.onLine` ҳеҷ гоҳ `false` набуд). Ягона лаҳзаи
    //     ошкоре, ки мо дорем, бозгашти корбар ба барнома пас аз вуруд ба
    //     портал дар табчаи дигар аст.
    //
    // Посбон `sessionErrorRef.current === "network"` ҲАТМИСТ: ҳар
    // `refreshSession` токени refresh-ро ГАРДИШ медиҳад, ва кӯшиши беасос дар
    // ҳар бозгашт ба таб гардиши беҳуда (ва хатари `token_refresh_reuse`)
    // медод.
    const retryIfOffline = (): void => {
      if (cancelled) return;
      if (sessionErrorRef.current !== "network") return;
      void restore();
    };
    const onVisible = (): void => {
      if (document.visibilityState !== "visible") return;
      retryIfOffline();
    };

    window.addEventListener("online", retryIfOffline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener("online", retryIfOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [client, refreshMe, applySessionError]);

  const login = useCallback(
    async (identifier: string, password: string, totp?: string) => {
      const res = await client.login(identifier, password, totp);
      accessTokenInMemory = res.access;
      csrfTokenInMemory = res.csrf_token ?? readCsrfCookie();
      await refreshMe();
    },
    [client, refreshMe]
  );

  const adoptSession = useCallback((access: string, csrfToken?: string | null) => {
    accessTokenInMemory = access;
    if (csrfToken) csrfTokenInMemory = csrfToken;
  }, []);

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
    // Баромад қарори ОШКОРи корбар аст, на хато: ҳеҷ сабаби боқимонда
    // намемонад. Бе ин тозакунӣ `"network"`-и пешин кӯшишҳои такрориро зинда
    // мемонд ва барнома пас аз баромад худ ба худ сессияро барқарор мекард.
    applySessionError(null);
  }, [client, applySessionError]);

  const hasPermission = useCallback(
    (code: string) => Boolean(me?.permissions.includes(code)),
    [me]
  );

  const value: AuthState = {
    me,
    loading,
    sessionError,
    companyId,
    client,
    login,
    selectCompany,
      adoptSession,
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

"use client";

// Рӯйдодҳои воқеӣ (WebSocket) — BEST EFFORT.
//
// ҚОИДАИ АСОСӢ: барнома бе WebSocket бояд ПУРРА кор кунад. Realtime танҳо
// сарфаи як клики «навсозӣ» аст. Агар socket насозад, токен набошад ё браузер
// онро манъ кунад — ҳеҷ огоҳии хато намебарояд ва ҳеҷ саҳифа намешиканад.
//
// АУТЕНТИФИКАТСИЯ. Браузер ҳангоми handshake-и WebSocket сарлавҳаи
// `Authorization` намегузорад — эътимоднома маҷбуран ба query string меравад.
// Аммо query string дар access log-и nginx ПУРРА сабт мешавад, бинобар ин
// роҳи асосӣ ticket-и якдафъаинаи кӯтоҳумр аст (`?ticket=`, аз
// `POST /notifications/ws-ticket/` тавассути `getTicket`): ҳатто агар ба log
// афтад, аллакай сӯхта ва беарзиш аст. `getToken` (`?token=<access>`) танҳо
// fallback-и deprecated барои конфигуратсияи кӯҳна аст
// (`apps/authentication/channels_auth.py`).
// Эътимоднома ҲЕҶ ГОҲ дар console чоп намешавад ва дар ҳеҷ ҷо нигоҳ дошта
// намешавад.
//
// ЯК SOCKET БАРОИ ТАМОМИ БАРНОМА. Consumer ба ду гурӯҳ обуна мешавад
// (`user.<id>` ва `company.<id>`) ва ҳамаи рӯйдодҳо аз ҳамон як пайваст меоянд.
// Агар ҳар саҳифа socket-и худро мекушод, панҷ ҷадвали кушода панҷ пайваст
// медоданд. Бинобар ин пайваст ЯГОНА ва дар сатҳи модул аст, бо ҳисоби
// истифодабарандагон (ref-count): охирин истифодабаранда онро мебандад.
//
// ПАЁМҲОИ СЕРВЕР (`apps/notifications/consumers.py`):
//   {"type": "connection.ready"}
//   {"type": "inventory",    "data": {"event": "unit.status_changed", ...}}
//   {"type": "notification", "data": {...}}
//   {"type": "pong"}
// Номи рӯйдод дар `data.event` аст (`apps/properties/events.py`).

import { useCallback, useEffect, useRef, useState } from "react";

/** Ҳолати пайваст. */
export type CrmRealtimeStatus =
  /** Танзим нашудааст ё токен нест — рӯйдод намеояд, барнома кор мекунад. */
  | "idle"
  | "connecting"
  | "open"
  | "reconnecting"
  /** Пайваст бастагӣ ва такрор намешавад (токен рад шуд ё ҳадди кӯшишҳо). */
  | "closed";

/** Як рӯйдоди коркардшуда. */
export interface CrmRealtimeEvent {
  /** Манбаъ: `inventory`, `notification` ё `connection`. */
  channel: string;
  /** Номи рӯйдод, масалан `unit.status_changed`, `activity.completed`. */
  event: string;
  /** Худи `data`-и паём. */
  payload: Record<string, unknown>;
}

export type CrmRealtimeHandler = (event: CrmRealtimeEvent) => void;
export type Unsubscribe = () => void;

/**
 * Танҳо он қисми socket, ки ин модул истифода мебарад.
 *
 * `WebSocket`-и браузер ба ин интерфейс МУСТАҚИМАН мувофиқ намешавад (навъи
 * рӯйдодҳои DOM тангтар аст), бинобар ин `defaultSocketFactory` адаптери хурд
 * месозад — ҳамин роҳ `as`-и васеъро нест мекунад ва ба тест имкон медиҳад
 * объекти оддӣ диҳад.
 */
export interface SocketLike {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: (() => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
}

export interface CrmRealtimeConfig {
  /**
   * Токени дастрасӣ барои handshake.
   *
   * `@buildhub/auth` токенро ҲОЛО содир намекунад (он қасдан танҳо дар хотираи
   * модул аст, то XSS онро аз localStorage дузда натавонад). То он даме, ки
   * `AuthState` accessor-и `accessToken()` гирад, ин функсияро реша (root)
   * медиҳад. Агар `null` баргардад, пайваст сохта НАМЕШАВАД ва барнома бе
   * realtime кор мекунад.
   */
  getToken: () => string | null | Promise<string | null>;
  /**
   * Ticket-и якдафъаинаи WS (роҳи АСОСӢ, агар дода шавад).
   *
   * Пеш аз ҲАР пайваст даъват мешавад — ticket якдафъаина аст ва барои
   * reconnect ticket-и нав лозим аст. `null` = сессия нест, пайваст сохта
   * намешавад (мисли `getToken`-и холӣ). Хатои партофташуда = нокомии
   * муваққатии шабака/сервер — пайваст бо backoff ТАКРОР карда мешавад,
   * зеро худи сессия шояд дуруст бошад.
   *
   * Вақте `getTicket` дода шудааст, `getToken` барои handshake ТАМОМАН
   * истифода намешавад — токен набояд ба query string (ва log-и nginx) афтад.
   */
  getTicket?: () => string | null | Promise<string | null>;
  /** Асоси API; пешфарз — `NEXT_PUBLIC_API_BASE_URL`. */
  apiBaseUrl?: string;
  path?: string;
  baseDelayMs?: number;
  maxDelayMs?: number;
  maxAttempts?: number;
  pingIntervalMs?: number;
  /** Агар дар ин муддат ягон паём наояд, пайваст мурда ҳисоб мешавад. */
  idleTimeoutMs?: number;
  /** Барои тест: сохтани socket ва манбаи тасодуф. */
  socketFactory?: (url: string) => SocketLike;
  random?: () => number;
}

interface ResolvedConfig extends Required<Omit<CrmRealtimeConfig, "apiBaseUrl" | "getTicket">> {
  apiBaseUrl: string;
  /** `null` = танзим нашудааст, fallback-и `getToken` истифода мешавад. */
  getTicket: (() => string | null | Promise<string | null>) | null;
}

const DEFAULTS = {
  path: "/ws/notifications/",
  baseDelayMs: 1000,
  maxDelayMs: 30000,
  maxAttempts: 10,
  pingIntervalMs: 25000,
  idleTimeoutMs: 70000,
} as const;

/** Кодҳои хотимаи consumer, ки такрори пайвастро БЕМАЪНӢ мекунанд. */
const FATAL_CLOSE_CODES = new Set([4401, 4403]);

// --- функсияҳои соф ----------------------------------------------------------

function defaultApiBaseUrl(): string {
  const fromEnv =
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_API_BASE_URL : undefined;
  return fromEnv !== undefined && fromEnv !== "" ? fromEnv : "http://localhost:8000/api/v1";
}

/**
 * Суроғаи WebSocket аз суроғаи API.
 *
 * Origin ҳеҷ гоҳ сахткод намешавад: он аз ҳамон `NEXT_PUBLIC_API_BASE_URL`
 * гирифта мешавад, ки клиенти HTTP истифода мебарад — вагарна dev, staging ва
 * production се маротиба танзим кардан лозим мешуд ва яке аз онҳо ҳатман
 * фаромӯш мешуд. `http` -> `ws`, `https` -> `wss`.
 *
 * Роҳи `/ws/...` дар РЕША аст, на зери `/api/v1` — бинобар ин танҳо origin
 * гирифта мешавад.
 */
export function crmWebSocketUrl(
  apiBaseUrl: string,
  token: string,
  path: string = DEFAULTS.path,
  origin?: string,
  // Номи параметри query: `ticket` барои роҳи асосии якдафъаина, `token`
  // барои fallback-и deprecated (имзои кӯҳна бетағйир мемонад).
  credentialParam: "token" | "ticket" = "token"
): string {
  const fallbackOrigin =
    origin ?? (typeof window === "undefined" ? "http://localhost" : window.location.origin);

  let parsed: URL;
  try {
    parsed = new URL(apiBaseUrl, fallbackOrigin);
  } catch {
    parsed = new URL(fallbackOrigin);
  }

  const scheme = parsed.protocol === "https:" ? "wss:" : "ws:";
  const query = token === "" ? "" : `?${credentialParam}=${encodeURIComponent(token)}`;
  return `${scheme}//${parsed.host}${path}${query}`;
}

/**
 * Таъхири кӯшиши навбатӣ: экспоненсиалӣ + jitter, бо ҳадди боло.
 *
 * Jitter ҳатмист: бе он ҳамаи ҷадвалҳои кушодаи ҳамаи корбарон пас аз афтиши
 * сервер дар ЯК лаҳза баргашта, серверро дубора мешикастанд (thundering herd).
 * Нисфи таъхир собит аст ва нисфи он тасодуфӣ — ҳамин тавр таъхир ҳеҷ гоҳ ба
 * сифр наздик намешавад ва мавҷ пароканда мегардад.
 */
export function reconnectDelay(
  attempt: number,
  options: { baseMs: number; maxMs: number; random?: () => number }
): number {
  const safeAttempt = attempt < 0 ? 0 : attempt;
  const exponential = options.baseMs * 2 ** Math.min(safeAttempt, 20);
  const capped = Math.min(exponential, options.maxMs);
  const random = options.random ?? Math.random;
  return Math.round(capped / 2 + (capped / 2) * random());
}

/**
 * Филтри рӯйдодҳои ТАКРОРӢ.
 *
 * Сервер кафолати «маҳз як бор» намедиҳад: ҳангоми аз нав пайваст шудан ё
 * дубора фиристодани гурӯҳ ҳамон рӯйдод метавонад ду бор ояд. Handler-ҳо бояд
 * идемпотент бошанд, вале беҳтар аст, ки такрор умуман нарасад — вагарна
 * ҷадвал ду маротиба аз нав бор мешуд.
 *
 * Тиреза лозим аст: ҳамон рӯйдод (масалан `unit.status_changed` бо ҳамон ID)
 * метавонад пас аз як дақиқа ВОҚЕАН такрор шавад ва он бояд гузарад.
 */
export function createEventDeduper(windowMs = 5000, maxKeys = 500) {
  const seen = new Map<string, number>();
  return {
    /** `true` агар рӯйдод НАВ бошад. */
    accept(key: string, now: number): boolean {
      const previous = seen.get(key);
      if (previous !== undefined && now - previous < windowMs) return false;
      seen.set(key, now);
      while (seen.size > maxKeys) {
        // Тартиби воридкунии `Map` нигоҳ дошта мешавад — калиди аввал кӯҳнатарин аст.
        const oldest = seen.keys().next();
        if (oldest.done === true) break;
        seen.delete(oldest.value);
      }
      return true;
    },
    clear(): void {
      seen.clear();
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Паёми хоми socket -> рӯйдоди коркардшуда.
 *
 * `null` = паёми ношинос, вайрон ё хидматӣ (`pong`). Матни хом ҳеҷ гоҳ ба
 * журнал намеравад: он метавонад маълумоти шахсии контактро дошта бошад.
 */
export function parseRealtimeMessage(raw: unknown): CrmRealtimeEvent | null {
  if (typeof raw !== "string") return null;

  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(decoded)) return null;

  const type = decoded.type;
  if (typeof type !== "string") return null;

  if (type === "connection.ready") {
    return { channel: "connection", event: "connection.ready", payload: {} };
  }
  if (type === "pong") return null;

  const data = isRecord(decoded.data) ? decoded.data : {};
  const named = data.event;
  const event = typeof named === "string" && named !== "" ? named : type;
  return { channel: type, event, payload: data };
}

/** Калиди такрорёбӣ: ҳамон рӯйдод бо ҳамон мазмун ҳамон калид медиҳад. */
export function realtimeEventKey(event: CrmRealtimeEvent): string {
  try {
    return `${event.channel}|${event.event}|${JSON.stringify(event.payload)}`;
  } catch {
    // Payload-и даврӣ — камназир, вале набояд hook-ро шиканад.
    return `${event.channel}|${event.event}`;
  }
}

// --- пайвасти ягона ----------------------------------------------------------

interface Subscription {
  prefix: string;
  handler: CrmRealtimeHandler;
}

class RealtimeConnection {
  private socket: SocketLike | null = null;
  private attempt = 0;
  private users = 0;
  private stopped = true;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly subscriptions = new Set<Subscription>();
  private readonly statusListeners = new Set<(status: CrmRealtimeStatus) => void>();
  private readonly deduper = createEventDeduper();
  private currentStatus: CrmRealtimeStatus = "idle";
  /** Насли пайваст: ҷавоби handshake-и кӯҳна набояд насли навро вайрон кунад. */
  private generation = 0;

  constructor(private readonly config: ResolvedConfig) {}

  get status(): CrmRealtimeStatus {
    return this.currentStatus;
  }

  acquire(): void {
    this.users += 1;
    if (this.users === 1) {
      this.stopped = false;
      this.attempt = 0;
      void this.open();
    }
  }

  release(): void {
    this.users = Math.max(0, this.users - 1);
    if (this.users === 0) this.shutdown();
  }

  /** Пайвастро сарфи назар аз шумораи истифодабарандагон мебандад. */
  shutdown(): void {
    this.users = 0;
    this.stopped = true;
    this.generation += 1;
    this.clearReconnect();
    const socket = this.socket;
    this.detachSocket();
    if (socket !== null) {
      try {
        socket.close();
      } catch {
        /* аллакай баста */
      }
    }
    this.deduper.clear();
    this.setStatus("idle");
  }

  subscribe(prefix: string, handler: CrmRealtimeHandler): Unsubscribe {
    const entry: Subscription = { prefix, handler };
    this.subscriptions.add(entry);
    return () => {
      this.subscriptions.delete(entry);
    };
  }

  onStatus(listener: (status: CrmRealtimeStatus) => void): Unsubscribe {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  /** Кӯшиши фаврии пайваст (масалан пас аз бозгашти шабака). */
  retryNow(): void {
    if (this.users === 0) return;
    this.stopped = false;
    this.attempt = 0;
    this.clearReconnect();
    void this.open();
  }

  private setStatus(status: CrmRealtimeStatus): void {
    if (this.currentStatus === status) return;
    this.currentStatus = status;
    for (const listener of this.statusListeners) listener(status);
  }

  private async open(): Promise<void> {
    if (this.stopped || this.users === 0 || this.socket !== null) return;

    this.setStatus(this.attempt === 0 ? "connecting" : "reconnecting");

    const generation = (this.generation += 1);
    const useTicket = this.config.getTicket !== null;
    let credential: string | null;
    if (this.config.getTicket !== null) {
      // Роҳи асосӣ: ticket-и якдафъаина пеш аз ҲАР пайваст.
      try {
        credential = await this.config.getTicket();
      } catch {
        // Гирифтани ticket ноком шуд (шабака/сервер) — сессия шояд дуруст
        // бошад, бинобар ин бо backoff такрор мекунем, на хомӯш мешавем.
        if (generation !== this.generation || this.stopped || this.users === 0) return;
        this.scheduleReconnect();
        return;
      }
    } else {
      // DEPRECATED: токен дар query — танҳо барои конфигуратсияи кӯҳна.
      try {
        credential = await this.config.getToken();
      } catch {
        credential = null;
      }
    }
    // Дар давоми `await` ҳолат метавонист тағйир ёбад (компонент кӯчид, корбар
    // баромад) — натиҷаи насли кӯҳна дур партофта мешавад.
    if (generation !== this.generation || this.stopped || this.users === 0) return;

    if (credential === null || credential === "") {
      // Эътимоднома нест — realtime хомӯш мемонад ва барнома бе он кор мекунад.
      this.setStatus("idle");
      return;
    }

    let socket: SocketLike;
    try {
      socket = this.config.socketFactory(
        crmWebSocketUrl(
          this.config.apiBaseUrl,
          credential,
          this.config.path,
          undefined,
          useTicket ? "ticket" : "token"
        )
      );
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;

    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.attempt = 0;
      this.setStatus("open");
      this.startPing();
      this.armIdleTimer();
    };

    socket.onmessage = (event) => {
      if (this.socket !== socket) return;
      this.armIdleTimer();
      this.dispatch(parseRealtimeMessage(event.data));
    };

    socket.onclose = (event) => {
      if (this.socket !== socket) return;
      this.detachSocket();
      if (FATAL_CLOSE_CODES.has(event.code)) {
        // 4401/4403: токен нодуруст ё узвият фаъол нест. Такрори пайваст танҳо
        // серверро бор мекунад — интизори амали ошкорои корбар мешавем.
        this.setStatus("closed");
        return;
      }
      this.scheduleReconnect();
    };
  }

  private dispatch(event: CrmRealtimeEvent | null): void {
    if (event === null) return;
    if (!this.deduper.accept(realtimeEventKey(event), Date.now())) return;
    // Нусхаи рӯйхат гирифта мешавад: handler метавонад ҳангоми коркард обунаи
    // худро бекор кунад ва тағйири `Set` дар вақти гардиш хатогӣ медод.
    for (const entry of [...this.subscriptions]) {
      if (entry.prefix !== "" && !event.event.startsWith(entry.prefix)) continue;
      try {
        entry.handler(event);
      } catch {
        // Хатои як обунашаванда набояд боқимондаро аз рӯйдод маҳрум кунад.
      }
    }
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      const socket = this.socket;
      if (socket === null) return;
      try {
        socket.send(JSON.stringify({ type: "ping" }));
      } catch {
        // Socket аллакай баста шудааст — `onclose` кори худро мекунад.
      }
    }, this.config.pingIntervalMs);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  /**
   * Соати «пайвасти мурда».
   *
   * Proxy ва шабакаи мобилӣ метавонанд пайвастро хомӯшона қатъ кунанд: socket
   * «кушода» менамояд, вале ҳеҷ паём намеояд ва `onclose` ҳеҷ гоҳ намеояд.
   * Агар дар муддати муайян ҳатто `pong` наояд, пайвастро худамон мебандем.
   */
  private armIdleTimer(): void {
    this.clearIdleTimer();
    this.idleTimer = setTimeout(() => {
      const socket = this.socket;
      if (socket === null) return;
      this.detachSocket();
      try {
        socket.close();
      } catch {
        /* аллакай баста */
      }
      this.scheduleReconnect();
    }, this.config.idleTimeoutMs);
  }

  private clearIdleTimer(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private clearReconnect(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.users === 0) return;
    if (this.attempt >= this.config.maxAttempts) {
      // Ҳадди боло: минбаъд танҳо бо амали ошкоро (`reconnect()`) ё бозгашти
      // шабака кӯшиш мешавад — вагарна tab-и фаромӯшшуда то абад дархост мезад.
      this.setStatus("closed");
      return;
    }
    const delay = reconnectDelay(this.attempt, {
      baseMs: this.config.baseDelayMs,
      maxMs: this.config.maxDelayMs,
      random: this.config.random,
    });
    this.attempt += 1;
    this.setStatus("reconnecting");
    this.clearReconnect();
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.open();
    }, delay);
  }

  /** Socket-ро аз hook-ҳо ҷудо мекунад (бе бастан). */
  private detachSocket(): void {
    const socket = this.socket;
    this.socket = null;
    this.stopPing();
    this.clearIdleTimer();
    if (socket === null) return;
    socket.onopen = null;
    socket.onclose = null;
    socket.onmessage = null;
  }
}

// --- реша (root) -------------------------------------------------------------

let connection: RealtimeConnection | null = null;
/** Hook-ҳо бояд донанд, ки танзимот тағйир ёфт (реша баъд аз фарзандон меояд). */
const configListeners = new Set<() => void>();

/**
 * Адаптери `WebSocket`-и браузер.
 *
 * Обёктаи хурд сохта мешавад, то навъҳои DOM ба `SocketLike` бо `as`-и васеъ
 * фишурда нашаванд.
 */
function defaultSocketFactory(url: string): SocketLike {
  if (typeof WebSocket === "undefined") throw new Error("WebSocket is not available");
  const raw = new WebSocket(url);
  const adapter: SocketLike = {
    send: (data) => raw.send(data),
    close: (code, reason) => raw.close(code, reason),
    onopen: null,
    onclose: null,
    onmessage: null,
  };
  raw.onopen = () => adapter.onopen?.();
  raw.onclose = (event) => adapter.onclose?.({ code: event.code });
  raw.onmessage = (event) => adapter.onmessage?.({ data: event.data });
  return adapter;
}

/**
 * Realtime-ро танзим мекунад (як бор, дар решаи барнома).
 *
 * `null` пайвастро мебандад ва танзимотро тоза мекунад — ҳангоми хуруҷи корбар
 * ва дар тестҳо лозим аст. Даъвати такрорӣ пайвасти пешинаро ПУРРА мебандад,
 * сарфи назар аз шумораи компонентҳои кушода; онҳо худашон ба пайвасти нав
 * мечаспанд.
 */
export function configureCrmRealtime(config: CrmRealtimeConfig | null): void {
  connection?.shutdown();
  connection =
    config === null
      ? null
      : new RealtimeConnection({
          getToken: config.getToken,
          getTicket: config.getTicket ?? null,
          apiBaseUrl: config.apiBaseUrl ?? defaultApiBaseUrl(),
          path: config.path ?? DEFAULTS.path,
          baseDelayMs: config.baseDelayMs ?? DEFAULTS.baseDelayMs,
          maxDelayMs: config.maxDelayMs ?? DEFAULTS.maxDelayMs,
          maxAttempts: config.maxAttempts ?? DEFAULTS.maxAttempts,
          pingIntervalMs: config.pingIntervalMs ?? DEFAULTS.pingIntervalMs,
          idleTimeoutMs: config.idleTimeoutMs ?? DEFAULTS.idleTimeoutMs,
          socketFactory: config.socketFactory ?? defaultSocketFactory,
          random: config.random ?? Math.random,
        });
  for (const listener of [...configListeners]) listener();
}

// --- hook-ҳо -----------------------------------------------------------------

export interface CrmRealtimeState {
  status: CrmRealtimeStatus;
  /** Обуна ба рӯйдодҳо бо префикси ном; `""` = ҳама. */
  subscribe: (eventPrefix: string, handler: CrmRealtimeHandler) => Unsubscribe;
  /** Кӯшиши фаврии пайваст пас аз ҳолати `closed`. */
  reconnect: () => void;
}

/**
 * Пайвасти realtime-ро нигоҳ медорад, то компонент дар экран аст.
 *
 * Агар `configureCrmRealtime` ҳанӯз даъват нашуда бошад, hook ором мемонад
 * (`status: "idle"`) ва пас аз танзим худаш мечаспад — ин муҳим аст, зеро
 * effect-и решаи барнома БАЪД аз effect-и фарзандон иҷро мешавад.
 */
export function useCrmRealtime(): CrmRealtimeState {
  const [generation, setGeneration] = useState(0);
  const [status, setStatus] = useState<CrmRealtimeStatus>(() => connection?.status ?? "idle");

  useEffect(() => {
    const listener = () => setGeneration((value) => value + 1);
    configListeners.add(listener);
    return () => {
      configListeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    const active = connection;
    if (active === null) {
      setStatus("idle");
      return;
    }
    active.acquire();
    setStatus(active.status);
    const off = active.onStatus(setStatus);

    // Бозгашти шабака сигнали боэътимодтарин аз ҳар таймер аст.
    const online = () => active.retryNow();
    if (typeof window !== "undefined") window.addEventListener("online", online);

    return () => {
      off();
      if (typeof window !== "undefined") window.removeEventListener("online", online);
      active.release();
    };
  }, [generation]);

  const subscribe = useCallback(
    (eventPrefix: string, handler: CrmRealtimeHandler): Unsubscribe => {
      const active = connection;
      if (active === null) return () => undefined;
      return active.subscribe(eventPrefix, handler);
    },
    // `generation` дар бадан истифода намешавад ва ESLint онро «зиёдатӣ»
    // меҳисобад — вале маҳз ӯ identity-и `subscribe`-ро пас аз танзими нав
    // тағйир медиҳад. Бе он `useCrmRealtimeEvent` обунаи худро ба пайвасти
    // КӮҲНА мебаст ва саҳифа ҳеҷ рӯйдод намегирифт.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [generation]
  );

  const reconnect = useCallback(() => {
    connection?.retryNow();
  }, []);

  return { status, subscribe, reconnect };
}

/**
 * Обуна ба як гурӯҳи рӯйдодҳо.
 *
 * `handler` метавонад дар ҳар render нав бошад — он дар `ref` нигоҳ дошта
 * мешавад, бинобар ин обуна аз нав сохта намешавад ва рӯйдод гум намегардад.
 *
 *   useCrmRealtimeEvent("unit.", () => list.reload());
 */
export function useCrmRealtimeEvent(eventPrefix: string, handler: CrmRealtimeHandler): void {
  const { subscribe } = useCrmRealtime();
  const handlerRef = useRef<CrmRealtimeHandler>(handler);
  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(
    () => subscribe(eventPrefix, (event) => handlerRef.current(event)),
    [eventPrefix, subscribe]
  );
}

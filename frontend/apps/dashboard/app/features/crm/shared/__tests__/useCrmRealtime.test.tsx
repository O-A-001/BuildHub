// Тестҳои `hooks/useCrmRealtime.ts`.
//
// ҚОИДАИ ГЛАВНӢ: барнома БЕ WebSocket бояд пурра кор кунад. Барои ҳамин ин ҷо
// на танҳо «роҳи хушбахт», балки ҳамаи роҳҳои ноком низ санҷида мешаванд:
// токен нест, socket сохта намешавад, муҳит `WebSocket` надорад, сервер
// пайвастро мебандад.
//
// `WebSocket`-и ҷаҳонӣ бо дубли сабук иваз мешавад — ин сарҳади шабака аст.
// Худи hook ва синфи пайваст ҲЕҶ ҶО mock намешаванд.

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import {
  configureCrmRealtime,
  createEventDeduper,
  crmWebSocketUrl,
  parseRealtimeMessage,
  realtimeEventKey,
  reconnectDelay,
  useCrmRealtime,
  useCrmRealtimeEvent,
  type CrmRealtimeEvent,
  type SocketLike,
} from "../hooks/useCrmRealtime";

// --- дубли socket ------------------------------------------------------------

/** Дубли сабуки socket — танҳо ҳамон чор аъзо, ки `SocketLike` талаб мекунад. */
class FakeSocket implements SocketLike {
  onopen: (() => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  readonly sent: string[] = [];
  closed = false;

  constructor(readonly url: string) {}

  send(data: string): void {
    if (this.closed) throw new Error("socket аллакай баста аст");
    this.sent.push(data);
  }

  close(): void {
    this.closed = true;
  }

  /** Сервер пайвастро қабул кард. */
  serverOpen(): void {
    this.onopen?.();
  }

  /** Сервер паём фиристод (объект ба JSON табдил меёбад). */
  serverSend(payload: unknown): void {
    this.onmessage?.({ data: typeof payload === "string" ? payload : JSON.stringify(payload) });
  }

  /** Сервер пайвастро баст. */
  serverClose(code: number): void {
    this.onclose?.({ code });
  }
}

const sockets: FakeSocket[] = [];

function socketFactory(url: string): SocketLike {
  const socket = new FakeSocket(url);
  sockets.push(socket);
  return socket;
}

function lastSocket(): FakeSocket {
  const socket = sockets[sockets.length - 1];
  if (socket === undefined) throw new Error("ҳанӯз ягон socket сохта нашудааст");
  return socket;
}

/** Танзимоти пойгоҳ: рақамҳои хурд, то тест зуд ва детерминистӣ бошад. */
function configure(overrides: Partial<Parameters<typeof configureCrmRealtime>[0]> = {}): void {
  configureCrmRealtime({
    getToken: () => "access-token",
    apiBaseUrl: "http://api.test/api/v1",
    socketFactory,
    baseDelayMs: 100,
    maxDelayMs: 1000,
    maxAttempts: 3,
    pingIntervalMs: 500,
    idleTimeoutMs: 5000,
    random: () => 0,
    ...overrides,
  });
}

/** Ҳамаи микро-вазифаҳоро (аз ҷумла `await getToken()`) хотима медиҳад. */
async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

afterEach(() => {
  configureCrmRealtime(null);
  sockets.length = 0;
  vi.useRealTimers();
});

// --- функсияҳои соф ----------------------------------------------------------

describe("crmWebSocketUrl", () => {
  it("`http` ба `ws` ва `https` ба `wss` мегузарад", () => {
    expect(crmWebSocketUrl("http://api.test/api/v1", "t")).toBe("ws://api.test/ws/notifications/?token=t");
    expect(crmWebSocketUrl("https://api.test/api/v1", "t")).toBe(
      "wss://api.test/ws/notifications/?token=t"
    );
  });

  it("роҳи `/ws/...` дар РЕША мемонад, на зери `/api/v1`", () => {
    const url = crmWebSocketUrl("https://api.test/api/v1/", "t");
    expect(url).not.toContain("/api/v1/ws/");
    expect(url).toContain("/ws/notifications/");
  });

  it("порт нигоҳ дошта мешавад", () => {
    expect(crmWebSocketUrl("http://localhost:8000/api/v1", "t")).toBe(
      "ws://localhost:8000/ws/notifications/?token=t"
    );
  });

  it("токен рамзгузорӣ мешавад", () => {
    expect(crmWebSocketUrl("http://api.test/api/v1", "a+b/c=d")).toContain(
      `?token=${encodeURIComponent("a+b/c=d")}`
    );
  });

  it("токени холӣ query намедиҳад", () => {
    expect(crmWebSocketUrl("http://api.test/api/v1", "")).toBe("ws://api.test/ws/notifications/");
  });

  it("суроғаи нисбӣ бо origin ҳал мешавад", () => {
    expect(crmWebSocketUrl("/api/v1", "t", "/ws/notifications/", "https://app.test")).toBe(
      "wss://app.test/ws/notifications/?token=t"
    );
  });

  it("суроғаи тамоман вайрон ба origin бармегардад", () => {
    expect(crmWebSocketUrl("://ин суроға нест", "t", "/ws/notifications/", "http://app.test")).toBe(
      "ws://app.test/ws/notifications/?token=t"
    );
  });

  it("роҳи ғайрипешфарз қабул мешавад", () => {
    expect(crmWebSocketUrl("http://api.test/api/v1", "t", "/ws/crm/")).toBe(
      "ws://api.test/ws/crm/?token=t"
    );
  });
});

describe("reconnectDelay — экспоненсиалӣ бо jitter", () => {
  it("нисфи таъхир собит аст (jitter = 0)", () => {
    expect(reconnectDelay(0, { baseMs: 1000, maxMs: 30000, random: () => 0 })).toBe(500);
    expect(reconnectDelay(1, { baseMs: 1000, maxMs: 30000, random: () => 0 })).toBe(1000);
    expect(reconnectDelay(2, { baseMs: 1000, maxMs: 30000, random: () => 0 })).toBe(2000);
  });

  it("бо jitter = 1 таъхири пурра мешавад", () => {
    expect(reconnectDelay(0, { baseMs: 1000, maxMs: 30000, random: () => 1 })).toBe(1000);
    expect(reconnectDelay(3, { baseMs: 1000, maxMs: 30000, random: () => 1 })).toBe(8000);
  });

  it("ҳадди боло риоя мешавад", () => {
    expect(reconnectDelay(20, { baseMs: 1000, maxMs: 30000, random: () => 1 })).toBe(30000);
    expect(reconnectDelay(20, { baseMs: 1000, maxMs: 30000, random: () => 0 })).toBe(15000);
  });

  it("таъхир ҳеҷ гоҳ ба сифр наздик намешавад", () => {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const delay = reconnectDelay(attempt, { baseMs: 1000, maxMs: 30000, random: () => 0 });
      expect(delay).toBeGreaterThanOrEqual(500);
    }
  });

  it("кӯшиши манфӣ ҳамчун сифр ҳисоб мешавад", () => {
    expect(reconnectDelay(-5, { baseMs: 1000, maxMs: 30000, random: () => 0 })).toBe(500);
  });
});

describe("createEventDeduper", () => {
  it("рӯйдоди нав қабул ва такрори фаврӣ рад мешавад", () => {
    const deduper = createEventDeduper(5000);
    expect(deduper.accept("a", 1000)).toBe(true);
    expect(deduper.accept("a", 1500)).toBe(false);
    expect(deduper.accept("b", 1500)).toBe(true);
  });

  it("баъди тиреза ҳамон рӯйдод боз мегузарад", () => {
    const deduper = createEventDeduper(5000);
    expect(deduper.accept("a", 1000)).toBe(true);
    expect(deduper.accept("a", 6000)).toBe(true);
  });

  it("калидҳои кӯҳна аз хотира хориҷ мешаванд", () => {
    const deduper = createEventDeduper(100000, 2);
    deduper.accept("a", 1);
    deduper.accept("b", 2);
    deduper.accept("c", 3);
    // «a» кӯҳнатарин буд ва хориҷ шуд — бинобар ин боз қабул мешавад.
    expect(deduper.accept("a", 4)).toBe(true);
    expect(deduper.accept("c", 5)).toBe(false);
  });

  it("`clear()` ҳамаро тоза мекунад", () => {
    const deduper = createEventDeduper(100000);
    deduper.accept("a", 1);
    deduper.clear();
    expect(deduper.accept("a", 2)).toBe(true);
  });
});

describe("parseRealtimeMessage", () => {
  it("`connection.ready` рӯйдоди канали `connection` медиҳад", () => {
    expect(parseRealtimeMessage(JSON.stringify({ type: "connection.ready" }))).toEqual({
      channel: "connection",
      event: "connection.ready",
      payload: {},
    });
  });

  it("номи рӯйдод аз `data.event` гирифта мешавад", () => {
    const raw = JSON.stringify({
      type: "inventory",
      data: { event: "unit.status_changed", unit_id: "u-1" },
    });
    expect(parseRealtimeMessage(raw)).toEqual({
      channel: "inventory",
      event: "unit.status_changed",
      payload: { event: "unit.status_changed", unit_id: "u-1" },
    });
  });

  it("бе `data.event` номи канал истифода мешавад", () => {
    expect(parseRealtimeMessage(JSON.stringify({ type: "notification", data: { id: 1 } }))).toEqual({
      channel: "notification",
      event: "notification",
      payload: { id: 1 },
    });
  });

  it("`pong` рӯйдод нест", () => {
    expect(parseRealtimeMessage(JSON.stringify({ type: "pong" }))).toBeNull();
  });

  it("паёми вайрон, ғайрисатрӣ ё бе `type` рад мешавад", () => {
    expect(parseRealtimeMessage("{ин JSON нест")).toBeNull();
    expect(parseRealtimeMessage(JSON.stringify([1, 2]))).toBeNull();
    expect(parseRealtimeMessage(JSON.stringify({ data: {} }))).toBeNull();
    expect(parseRealtimeMessage(JSON.stringify({ type: 5 }))).toBeNull();
    expect(parseRealtimeMessage(42)).toBeNull();
    expect(parseRealtimeMessage(null)).toBeNull();
  });
});

describe("realtimeEventKey", () => {
  it("ҳамон рӯйдод ҳамон калид медиҳад", () => {
    const event: CrmRealtimeEvent = {
      channel: "inventory",
      event: "unit.status_changed",
      payload: { id: "u-1" },
    };
    expect(realtimeEventKey(event)).toBe(realtimeEventKey({ ...event }));
  });

  it("payload-и даврӣ hook-ро намешиканад", () => {
    const payload: Record<string, unknown> = {};
    payload.self = payload;
    const key = realtimeEventKey({ channel: "c", event: "e", payload });
    expect(key).toBe("c|e");
  });
});

// --- hook --------------------------------------------------------------------

describe("useCrmRealtime — пайвастшавӣ", () => {
  it("токен ба query-и handshake меафтад", async () => {
    configure();
    renderHook(() => useCrmRealtime());
    await flush();

    expect(sockets).toHaveLength(1);
    expect(lastSocket().url).toBe("ws://api.test/ws/notifications/?token=access-token");
  });

  it("`connection.ready` ба обунашаванда мерасад ва ҳолат `open` мешавад", async () => {
    configure();
    const received: CrmRealtimeEvent[] = [];
    const { result } = renderHook(() => useCrmRealtime());
    await flush();

    act(() => {
      result.current.subscribe("", (event) => received.push(event));
    });

    await act(async () => {
      lastSocket().serverOpen();
    });
    expect(result.current.status).toBe("open");

    await act(async () => {
      lastSocket().serverSend({ type: "connection.ready" });
    });

    expect(received).toEqual([
      { channel: "connection", event: "connection.ready", payload: {} },
    ]);
  });

  it("рӯйдоди ТАКРОРӢ ду бор коркард намешавад", async () => {
    configure();
    const handler = vi.fn();
    const { result } = renderHook(() => useCrmRealtime());
    await flush();
    act(() => {
      result.current.subscribe("", handler);
    });
    await act(async () => {
      lastSocket().serverOpen();
    });

    const message = { type: "inventory", data: { event: "unit.status_changed", id: "u-1" } };
    await act(async () => {
      lastSocket().serverSend(message);
      lastSocket().serverSend(message);
    });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("обуна танҳо рӯйдодҳои префикси худро мегирад", async () => {
    configure();
    const units = vi.fn();
    const activities = vi.fn();
    const { result } = renderHook(() => useCrmRealtime());
    await flush();
    act(() => {
      result.current.subscribe("unit.", units);
      result.current.subscribe("activity.", activities);
    });

    await act(async () => {
      lastSocket().serverOpen();
      lastSocket().serverSend({ type: "inventory", data: { event: "unit.status_changed" } });
      lastSocket().serverSend({ type: "notification", data: { event: "activity.completed" } });
    });

    expect(units).toHaveBeenCalledTimes(1);
    expect(activities).toHaveBeenCalledTimes(1);
    expect(units.mock.calls[0]?.[0]).toMatchObject({ event: "unit.status_changed" });
  });

  it("хатои як обунашаванда боқимондаро аз рӯйдод маҳрум намекунад", async () => {
    configure();
    const good = vi.fn();
    const { result } = renderHook(() => useCrmRealtime());
    await flush();
    act(() => {
      result.current.subscribe("", () => {
        throw new Error("handler афтод");
      });
      result.current.subscribe("", good);
    });

    await act(async () => {
      lastSocket().serverOpen();
      lastSocket().serverSend({ type: "inventory", data: { event: "unit.created" } });
    });

    expect(good).toHaveBeenCalledTimes(1);
  });

  it("`unsubscribe` обунаро воқеан мебандад", async () => {
    configure();
    const handler = vi.fn();
    const { result } = renderHook(() => useCrmRealtime());
    await flush();

    let off = () => undefined as void;
    act(() => {
      off = result.current.subscribe("", handler);
    });
    act(() => {
      off();
    });

    await act(async () => {
      lastSocket().serverOpen();
      lastSocket().serverSend({ type: "inventory", data: { event: "unit.created" } });
    });

    expect(handler).not.toHaveBeenCalled();
  });
});

describe("useCrmRealtime — реконнект", () => {
  it("баъди қатъи ғайрифаталӣ пайвасти нав сохта мешавад", async () => {
    vi.useFakeTimers();
    configure();
    const { result } = renderHook(() => useCrmRealtime());
    await flush();

    await act(async () => {
      lastSocket().serverOpen();
    });
    expect(result.current.status).toBe("open");

    await act(async () => {
      lastSocket().serverClose(1006);
    });
    expect(result.current.status).toBe("reconnecting");
    expect(sockets).toHaveLength(1);

    // Таъхири кӯшиши аввал: 100 * 2^0 = 100, jitter 0 -> 50 мс.
    await act(async () => {
      vi.advanceTimersByTime(50);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(sockets).toHaveLength(2);
    await act(async () => {
      lastSocket().serverOpen();
    });
    expect(result.current.status).toBe("open");
  });

  it("кодҳои 4401/4403 такрори пайвастро қатъ мекунанд", async () => {
    vi.useFakeTimers();
    configure();
    const { result } = renderHook(() => useCrmRealtime());
    await flush();

    await act(async () => {
      lastSocket().serverOpen();
      lastSocket().serverClose(4401);
    });

    expect(result.current.status).toBe("closed");

    await act(async () => {
      vi.advanceTimersByTime(10_000);
      await Promise.resolve();
    });
    expect(sockets).toHaveLength(1);
  });

  it("баъди ҳадди кӯшишҳо ҳолат `closed` мешавад", async () => {
    vi.useFakeTimers();
    configure({ maxAttempts: 2 });
    const { result } = renderHook(() => useCrmRealtime());
    await flush();

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await act(async () => {
        lastSocket().serverClose(1006);
      });
      await act(async () => {
        vi.advanceTimersByTime(1000);
        await Promise.resolve();
        await Promise.resolve();
      });
    }

    expect(result.current.status).toBe("closed");
    // 1 пайвасти аввал + 2 кӯшиши иҷозатдодашуда.
    expect(sockets).toHaveLength(3);
  });

  it("`reconnect()` пас аз `closed` кӯшиши фаврӣ мезанад", async () => {
    vi.useFakeTimers();
    configure();
    const { result } = renderHook(() => useCrmRealtime());
    await flush();

    await act(async () => {
      lastSocket().serverClose(4403);
    });
    expect(result.current.status).toBe("closed");

    await act(async () => {
      result.current.reconnect();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(sockets).toHaveLength(2);
  });

  it("бозгашти шабака (`online`) кӯшиши фавриро оғоз мекунад", async () => {
    vi.useFakeTimers();
    configure();
    const { result } = renderHook(() => useCrmRealtime());
    await flush();

    await act(async () => {
      lastSocket().serverClose(4401);
    });
    expect(result.current.status).toBe("closed");

    await act(async () => {
      window.dispatchEvent(new Event("online"));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(sockets).toHaveLength(2);
  });

  it("пайвасти мурда бо таймери бекорӣ баста мешавад", async () => {
    vi.useFakeTimers();
    configure();
    renderHook(() => useCrmRealtime());
    await flush();

    const first = lastSocket();
    await act(async () => {
      first.serverOpen();
    });

    // Ҳеҷ паём (ҳатто `pong`) намеояд -> пайваст мурда ҳисоб мешавад.
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
    });
    expect(first.closed).toBe(true);

    await act(async () => {
      vi.advanceTimersByTime(100);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(sockets.length).toBeGreaterThan(1);
  });

  it("`ping` бо фосилаи танзимшуда фиристода мешавад", async () => {
    vi.useFakeTimers();
    configure();
    renderHook(() => useCrmRealtime());
    await flush();

    const socket = lastSocket();
    await act(async () => {
      socket.serverOpen();
    });

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    expect(socket.sent).toEqual([JSON.stringify({ type: "ping" })]);
  });
});

describe("useCrmRealtime — барнома бе realtime кор мекунад", () => {
  it("бе `configureCrmRealtime` ҳолат `idle` аст ва обуна бехатар аст", () => {
    configureCrmRealtime(null);
    const { result } = renderHook(() => useCrmRealtime());

    expect(result.current.status).toBe("idle");
    const off = result.current.subscribe("", () => undefined);
    expect(typeof off).toBe("function");
    expect(() => off()).not.toThrow();
    expect(() => result.current.reconnect()).not.toThrow();
    expect(sockets).toHaveLength(0);
  });

  it("токени номавҷуд пайвастро НАМЕСОЗАД ва хато намедиҳад", async () => {
    configure({ getToken: () => null });
    const { result } = renderHook(() => useCrmRealtime());
    await flush();

    expect(sockets).toHaveLength(0);
    expect(result.current.status).toBe("idle");
  });

  it("хатои `getToken` ҳамчун «токен нест» коркард мешавад", async () => {
    configure({ getToken: () => Promise.reject(new Error("сессия анҷом ёфт")) });
    const { result } = renderHook(() => useCrmRealtime());
    await flush();

    expect(sockets).toHaveLength(0);
    expect(result.current.status).toBe("idle");
  });

  it("хатои сохтани socket барномаро намешиканад", async () => {
    vi.useFakeTimers();
    configure({
      socketFactory: () => {
        throw new Error("socket сохта нашуд");
      },
    });
    const { result } = renderHook(() => useCrmRealtime());
    await flush();

    expect(result.current.status).toBe("reconnecting");
  });

  it("муҳити бе `WebSocket` барномаро намешиканад", async () => {
    vi.useFakeTimers();
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, "WebSocket");
    Object.defineProperty(globalThis, "WebSocket", { value: undefined, configurable: true });

    try {
      // Бе `socketFactory` — яъне адаптери воқеии браузер истифода мешавад.
      configureCrmRealtime({
        getToken: () => "access-token",
        apiBaseUrl: "http://api.test/api/v1",
        baseDelayMs: 100,
        maxDelayMs: 1000,
        maxAttempts: 3,
        random: () => 0,
      });

      const { result } = renderHook(() => useCrmRealtime());
      await flush();

      expect(result.current.status).toBe("reconnecting");
    } finally {
      if (descriptor) Object.defineProperty(globalThis, "WebSocket", descriptor);
      else Reflect.deleteProperty(globalThis, "WebSocket");
    }
  });
});

describe("useCrmRealtime — як socket барои тамоми барнома", () => {
  it("ду компонент ЯК пайваст истифода мебаранд", async () => {
    configure();
    const first = renderHook(() => useCrmRealtime());
    await flush();
    const second = renderHook(() => useCrmRealtime());
    await flush();

    expect(sockets).toHaveLength(1);

    // Охирин истифодабаранда пайвастро мебандад.
    first.unmount();
    expect(lastSocket().closed).toBe(false);
    second.unmount();
    expect(lastSocket().closed).toBe(true);
  });

  it("танзими нав пайвасти кӯҳнаро мебандад ва hook-ҳо ба нав мечаспанд", async () => {
    configure();
    const { result } = renderHook(() => useCrmRealtime());
    await flush();
    const old = lastSocket();

    await act(async () => {
      configure({ getToken: () => "token-2" });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(old.closed).toBe(true);
    expect(sockets).toHaveLength(2);
    expect(lastSocket().url).toContain("token-2");

    await act(async () => {
      lastSocket().serverOpen();
    });
    expect(result.current.status).toBe("open");
  });

  it("hook-и пеш аз танзим сохташуда баъдан худаш мечаспад", async () => {
    configureCrmRealtime(null);
    const { result } = renderHook(() => useCrmRealtime());
    expect(result.current.status).toBe("idle");

    await act(async () => {
      configure();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(sockets).toHaveLength(1);
  });
});

describe("useCrmRealtime — ticket-и якдафъаина", () => {
  it("`crmWebSocketUrl` бо параметри `ticket` query-и `?ticket=` месозад", () => {
    expect(
      crmWebSocketUrl("http://api.test/api/v1", "tk-1", "/ws/notifications/", undefined, "ticket")
    ).toBe("ws://api.test/ws/notifications/?ticket=tk-1");
  });

  it("бо `getTicket` handshake бо `?ticket=` меравад ва ТОКЕН ба URL намеафтад", async () => {
    const getToken = vi.fn(() => "access-token");
    configure({ getToken, getTicket: () => Promise.resolve("one-time-ticket") });
    renderHook(() => useCrmRealtime());
    await flush();

    expect(sockets).toHaveLength(1);
    expect(lastSocket().url).toBe("ws://api.test/ws/notifications/?ticket=one-time-ticket");
    expect(lastSocket().url).not.toContain("token=");
    // Токен барои handshake умуман пурсида намешавад.
    expect(getToken).not.toHaveBeenCalled();
  });

  it("`getTicket` = null (сессия нест) -> `idle`, ҳеҷ пайваст", async () => {
    configure({ getTicket: () => null });
    const { result } = renderHook(() => useCrmRealtime());
    await flush();

    expect(sockets).toHaveLength(0);
    expect(result.current.status).toBe("idle");
  });

  it("нокомии `getTicket` -> retry бо backoff ва ticket-и НАВ", async () => {
    vi.useFakeTimers();
    let calls = 0;
    configure({
      getTicket: () => {
        calls += 1;
        if (calls === 1) return Promise.reject(new Error("сервер дастнорас"));
        return Promise.resolve(`ticket-${calls}`);
      },
    });
    const { result } = renderHook(() => useCrmRealtime());
    await flush();

    // Кӯшиши аввал афтод — интизори такрор, на хомӯшӣ.
    expect(result.current.status).toBe("reconnecting");
    expect(sockets).toHaveLength(0);

    // Таъхири кӯшиши аввал: 100 * 2^0 = 100, jitter 0 -> 50 мс.
    await act(async () => {
      vi.advanceTimersByTime(50);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(sockets).toHaveLength(1);
    expect(lastSocket().url).toContain("?ticket=ticket-2");
    await act(async () => {
      lastSocket().serverOpen();
    });
    expect(result.current.status).toBe("open");
  });

  it("ҳар reconnect ticket-и НАВ мегирад (ticket якдафъаина аст)", async () => {
    vi.useFakeTimers();
    let calls = 0;
    configure({
      getTicket: () => {
        calls += 1;
        return Promise.resolve(`ticket-${calls}`);
      },
    });
    renderHook(() => useCrmRealtime());
    await flush();

    expect(lastSocket().url).toContain("?ticket=ticket-1");
    await act(async () => {
      lastSocket().serverOpen();
    });

    // Қатъи ғайрифаталӣ -> reconnect бо ticket-и дигар.
    await act(async () => {
      lastSocket().serverClose(1006);
    });
    await act(async () => {
      vi.advanceTimersByTime(50);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(sockets).toHaveLength(2);
    expect(lastSocket().url).toContain("?ticket=ticket-2");
  });

  it("ticket-и радшуда (4401) такрори пайвастро қатъ мекунад", async () => {
    vi.useFakeTimers();
    configure({ getTicket: () => "used-ticket" });
    const { result } = renderHook(() => useCrmRealtime());
    await flush();

    await act(async () => {
      lastSocket().serverClose(4401);
    });
    expect(result.current.status).toBe("closed");

    await act(async () => {
      vi.advanceTimersByTime(10_000);
      await Promise.resolve();
    });
    expect(sockets).toHaveLength(1);
  });
});

describe("useCrmRealtimeEvent", () => {
  it("ба рӯйдодҳои префикс обуна мешавад", async () => {
    configure();
    const handler = vi.fn();
    renderHook(() => useCrmRealtimeEvent("unit.", handler));
    await flush();

    await act(async () => {
      lastSocket().serverOpen();
      lastSocket().serverSend({ type: "inventory", data: { event: "unit.status_changed" } });
      lastSocket().serverSend({ type: "notification", data: { event: "lead.created" } });
    });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("`handler`-и нав бе обунаи нав истифода мешавад", async () => {
    configure();
    const first = vi.fn();
    const second = vi.fn();

    const { rerender } = renderHook(
      ({ handler }: { handler: () => void }) => useCrmRealtimeEvent("unit.", handler),
      { initialProps: { handler: first } }
    );
    await flush();

    rerender({ handler: second });

    await act(async () => {
      lastSocket().serverOpen();
      lastSocket().serverSend({ type: "inventory", data: { event: "unit.created" } });
    });

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});

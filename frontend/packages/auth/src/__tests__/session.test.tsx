/// <reference types="vite/client" />

// Тестҳои ТАСНИФИ хатои сессия дар `AuthProvider`.
//
// =============================================================================
// *** КАМБУДИИ ВОҚЕӢ, КИ ИН ФАЙЛ МЕБАНДАД ***
// =============================================================================
//
// Коргар дар объект ба Wi-Fi васл мешавад, ки интернет НАДОРАД: портали
// captive, роутери мурда, SIM-и тамомшуда. `navigator.onLine` `true` мемонад —
// худи браузер боварӣ дорад, ки шабака ҳаст — вале ҳар дархост меафтад.
//
// То ин ислоҳ `AuthProvider` хатои `refreshSession()`-ро БУТУН фурӯ мебарад:
// ҳам хатои шабака ва ҳам 401-и возеҳи сервер ба ҳамон як натиҷа меомаданд
// (`me === null`). Барои истеъмолкунанда ин ду ҳолат ФАРҚНАШАВАНДА буданд, ва
// қабати майдонӣ коргари сессияаш КОМИЛАН ДУРУСТро ба саҳифаи вуруд мепартофт.
//
// Ҳақиқати воқеӣ маҳз дар реҷаи хато аст: **хатои шабака ҳеҷ гоҳ 401 нест**.
// Ҳамин ҷо санҷида мешавад.

import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { MeResponse } from "@buildhub/types";

import { AuthProvider, useAuth } from "../index";

// --- дубли посух ------------------------------------------------------------
//
// Объекти сохта, на `new Response(...)`: `Response`-и стандартӣ дар муҳити
// jsdom кафолат нест, ва `ApiClient.parse` ҳамагӣ чор чизро мепурсад —
// `ok`, `status`, `statusText`, `headers.get` ва `text()`.
function makeResponse(status: number, body: string, statusText = ""): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    headers: { get: () => null },
    text: async () => body,
  } as unknown as Response;
}

/** Посухи хатои BuildHub — ҳамон лифофае, ки backend мефиристад. */
function errorResponse(status: number, code: string): Response {
  return makeResponse(
    status,
    JSON.stringify({ error: { code, message: code, details: null, request_id: "req-1" } }),
    code
  );
}

/**
 * Посухи ПОРТАЛИ CAPTIVE.
 *
 * Портал `200 OK` бо саҳифаи HTML бармегардонад — ҳеҷ 401-е нест. Маҳз ҳамин
 * шакли посух дар объект мушоҳида шудааст ва маҳз он бояд «шабака» ҳисоб
 * шавад, на «сессия тамом шуд».
 */
function captivePortalResponse(): Response {
  return makeResponse(200, "<html><body>Барои идома ба шабака ворид шавед</body></html>", "OK");
}

const ME: MeResponse = {
  user: {
    id: "u-1",
    email: "brigadir@demo.local",
    phone: "",
    first_name: "Аҳмад",
    last_name: "Раҳимов",
    full_name: "Аҳмад Раҳимов",
    preferred_language: "tg",
    timezone: "Asia/Dushanbe",
    is_active: true,
  },
  current_company_id: "company-1",
  permissions: [],
  companies: [],
};

function okRefreshResponse(): Response {
  return makeResponse(200, JSON.stringify({ access: "access-1", csrf_token: "csrf-1" }), "OK");
}

function okMeResponse(): Response {
  return makeResponse(200, JSON.stringify(ME), "OK");
}

function isRefreshCall(input: unknown): boolean {
  return String(input).includes("/auth/refresh/");
}

// --- зонд -------------------------------------------------------------------

function Probe() {
  const { me, loading, sessionError, accessToken } = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="session-error">{sessionError ?? "none"}</span>
      <span data-testid="me">{me ? "yes" : "no"}</span>
      <span data-testid="token">{accessToken() ?? "none"}</span>
    </div>
  );
}

function mount() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );
}

/** Интизори анҷоми барқарорсозии сессия. */
async function settled(): Promise<void> {
  await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("false"));
}

const realFetch = globalThis.fetch;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  globalThis.fetch = realFetch;
  vi.restoreAllMocks();
});

// =============================================================================
// 1. Тасниф: шабака ↔ сессия
// =============================================================================

describe("auth · таснифи хатои сессия", () => {
  it("хатои ФЕТЧ (интернет нест) `network` мешавад, на `expired`", async () => {
    // Ин маҳз он чизест, ки браузер ҳангоми афтидани TCP медиҳад.
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;

    mount();
    await settled();

    expect(screen.getByTestId("session-error")).toHaveTextContent("network");
    expect(screen.getByTestId("me")).toHaveTextContent("no");
  });

  it("посухи ПОРТАЛИ CAPTIVE (200 + HTML) низ `network` мешавад", async () => {
    // *** МУҲИМТАРИН ТЕСТИ ФАЙЛ ***
    // Ин ҳолати зинда-такроршаванда аст: `navigator.onLine === true`, дархост
    // ҳатто ҷавоб мегирад — вале ҷавоб аз ПОРТАЛ аст, на аз сервери мо. Ягон
    // 401 нест, яъне ҳеҷ асосе барои «сессия тамом шуд» вуҷуд надорад.
    globalThis.fetch = vi.fn(async () => captivePortalResponse()) as unknown as typeof fetch;

    mount();
    await settled();

    expect(screen.getByTestId("session-error")).toHaveTextContent("network");
  });

  it("посухи 5xx-и шлюз низ `network` мешавад", async () => {
    globalThis.fetch = vi.fn(async () =>
      makeResponse(502, "<html>Bad Gateway</html>", "Bad Gateway")
    ) as unknown as typeof fetch;

    mount();
    await settled();

    expect(screen.getByTestId("session-error")).toHaveTextContent("network");
  });

  it("401-и ВОЗЕҲи сервер `expired` мешавад ва токенро тоза мекунад", async () => {
    // Контроли муқобил: ислоҳ набояд роҳи сессияи воқеан тамомшударо бибандад.
    globalThis.fetch = vi.fn(async () =>
      errorResponse(401, "authentication_required")
    ) as unknown as typeof fetch;

    mount();
    await settled();

    expect(screen.getByTestId("session-error")).toHaveTextContent("expired");
    expect(screen.getByTestId("me")).toHaveTextContent("no");
    expect(screen.getByTestId("token")).toHaveTextContent("none");
  });

  it("сессияи солим ҳеҷ хато намегузорад", async () => {
    globalThis.fetch = vi.fn(async (input: unknown) =>
      isRefreshCall(input) ? okRefreshResponse() : okMeResponse()
    ) as unknown as typeof fetch;

    mount();
    await settled();

    expect(screen.getByTestId("session-error")).toHaveTextContent("none");
    expect(screen.getByTestId("me")).toHaveTextContent("yes");
  });
});

// =============================================================================
// 2. Барқароршавӣ
// =============================================================================

describe("auth · барқароршавии сессия пас аз хатои шабака", () => {
  it("ҳангоми бозгашти шабака кӯшиши нав мекунад", async () => {
    // Бе ин ҳолати `network` ДОИМӢ мешуд ва барнома дар «интизори абадӣ»
    // мемонд — яъне ислоҳ як мушкилро ба мушкили дигар иваз мекард.
    let online = false;
    globalThis.fetch = vi.fn(async (input: unknown) => {
      if (!online) throw new TypeError("Failed to fetch");
      return isRefreshCall(input) ? okRefreshResponse() : okMeResponse();
    }) as unknown as typeof fetch;

    mount();
    await settled();
    expect(screen.getByTestId("session-error")).toHaveTextContent("network");

    online = true;
    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    await waitFor(() => expect(screen.getByTestId("me")).toHaveTextContent("yes"));
    expect(screen.getByTestId("session-error")).toHaveTextContent("none");
  });

  it("ҳангоми бозгашти корбар ба барнома низ кӯшиши нав мекунад", async () => {
    // Портали captive ҳодисаи `online` НАМЕДИҲАД: `navigator.onLine` ҳеҷ гоҳ
    // `false` набуд. Ягона лаҳзаи ошкоре, ки мо дорем — бозгашти корбар ба
    // барнома пас аз вуруд ба портал дар табчаи браузер.
    let reachable = false;
    globalThis.fetch = vi.fn(async (input: unknown) => {
      if (!reachable) return captivePortalResponse();
      return isRefreshCall(input) ? okRefreshResponse() : okMeResponse();
    }) as unknown as typeof fetch;

    mount();
    await settled();
    expect(screen.getByTestId("session-error")).toHaveTextContent("network");

    reachable = true;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await waitFor(() => expect(screen.getByTestId("me")).toHaveTextContent("yes"));
    expect(screen.getByTestId("session-error")).toHaveTextContent("none");
  });

  it("сессияи ЗИНДАро бе сабаб аз нав намекашад", async () => {
    // Ҳар `refreshSession` токени refresh-ро ГАРДИШ медиҳад. Кӯшиши нав танҳо
    // ҳангоми хатои ШАБАКА иҷозат аст — вагарна ҳар бозгашт ба таб як гардиши
    // беҳуда медод.
    const fetchMock = vi.fn(async (input: unknown) =>
      isRefreshCall(input) ? okRefreshResponse() : okMeResponse()
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    mount();
    await settled();
    const callsAfterMount = fetchMock.mock.calls.length;

    act(() => {
      window.dispatchEvent(new Event("online"));
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(fetchMock.mock.calls.length).toBe(callsAfterMount);
  });
});

// Чаро нокомии bootstrap дигар хомӯш намемонад.
//
// 【МАСЪАЛАИ ВОҚЕӢ】Дар стеки production-монанд `DJANGO_ALLOWED_HOSTS` номи
// дохилии `backend`-ро надошт ва SSR ин ҷавобро мегирифт:
//
//     GET http://backend:8000/api/public/v1/site/bootstrap/
//     -> 400 DisallowedHost: Invalid HTTP_HOST header: 'backend:8000'
//
// Ширкат 17 хонаро нашр карда буд, `/api/public/v1/apartments/` `count=17`
// медод, вале харидор «Сайт ҳоло дастрас нест» медид. `fetchBootstrap` ҳар
// нокомиро ба ҳамон `null` табдил медод ва оператор ҳеҷ роҳе надошт, ки
// «нашр накардаам»-ро аз «backend моро рад кард» фарқ кунад.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// `publicRequestContext` дар ҲАМОН модули `fetchBootstrap` аст, пас spy ба он
// намерасад — даъвати дохилимодулӣ mock-ро давр мезанад. Ба ҷои он сарчашмаи
// он иваз мешавад: сарлавҳаҳои дархост.
const state = vi.hoisted(() => ({
  headers: {
    "x-public-site-slug": "vatanbuild",
    host: "prodtest.buildhub.local",
  } as Record<string, string>,
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(state.headers),
}));

import { fetchBootstrap } from "../bootstrap";
import * as publicApi from "../publicApi";

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("fetchBootstrap — нокомии bootstrap", () => {
  it("`400`-и конфигуратсияро ба логи сервер мебарорад", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(publicApi, "publicGet").mockResolvedValue({
      ok: false,
      error: {
        code: "invalid_host",
        message: "Invalid HTTP_HOST header: 'backend:8000'.",
        status: 400,
      },
    });

    await expect(fetchBootstrap()).resolves.toBeNull();

    expect(logged).toHaveBeenCalledTimes(1);
    const [, details] = logged.mock.calls[0] as [string, Record<string, unknown>];
    // Маҳз ин се қимат ташхисро имконпазир мекунанд.
    expect(details.status).toBe(400);
    expect(details.code).toBe("invalid_host");
    expect(details.host).toBe("prodtest.buildhub.local");
  });

  it("`404` ҳолати МУНТАЗИРА аст ва хомӯш мемонад", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(publicApi, "publicGet").mockResolvedValue({
      ok: false,
      error: { code: "not_found", message: "not found", status: 404 },
    });

    await expect(fetchBootstrap()).resolves.toBeNull();

    // Сайти нашрнашуда ҳолати ОДДИИ ҳаррӯза аст — лог набояд бо он пур шавад,
    // вагарна огоҳии ҲАҚИҚӢ дар байни ҳазор сатр гум мешавад.
    expect(logged).not.toHaveBeenCalled();
  });

  it("хатои ШАБАКА низ дида мешавад", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(publicApi, "publicGet").mockResolvedValue({
      ok: false,
      error: { code: "network_error", message: "network error", status: 0 },
    });

    await expect(fetchBootstrap()).resolves.toBeNull();

    expect(logged).toHaveBeenCalledTimes(1);
  });
});

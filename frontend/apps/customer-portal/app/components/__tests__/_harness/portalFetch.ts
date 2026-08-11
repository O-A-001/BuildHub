// Дубли `fetch` барои тестҳои портал.
//
// ЧАРО дубли ТРАНСПОРТ, на mock-и `ApiClient`: маҳз ҳамин қабат он чизест,
// ки бояд санҷида шавад — оё саҳифа роҳи ДУРУСТро (`/portal/auth/login/`,
// на `/auth/login/`) мезанад, оё `credentials` меравад, оё хатои backend ба
// калиди i18n мубаддал мешавад. Mock-и `ApiClient` ҳамаи инро пинҳон
// мекард.

import { vi, type Mock } from "vitest";

export interface FakeReply {
  status: number;
  /** Бадани JSON. Барои 204 `undefined` диҳед. */
  body?: unknown;
}

/** Роҳи НИСБӢ (`/portal/me/`) -> ҷавоб, ё функсия барои ҷавоби пайдарпай. */
export type FakeRoutes = Record<string, FakeReply | ((body: unknown) => FakeReply)>;

export interface InstalledFetch {
  /** Ҳамаи даъватҳо: `[метод, роҳи пурра, бадани JSON]`. */
  calls: { method: string; url: string; body: unknown }[];
  mock: Mock;
}

/** Пӯшиши хатои backend дар формати ягонаи қарордод (06-api/errors.md). */
export function apiError(status: number, code: string, message = code): FakeReply {
  return {
    status,
    body: { error: { code, message, details: null, request_id: "test-request-id" } },
  };
}

/**
 * `globalThis.fetch`-ро бо дубл иваз мекунад.
 *
 * Мутобиқат аз рӯи ОХИРИ URL меравад, зеро `ApiClient` префикси
 * `NEXT_PUBLIC_API_BASE_URL`-ро худаш мегузорад ва он дар тест метавонад
 * ҳар чиз бошад. Роҳи номаълум 404 мегирад — ин ҳам ҳолати воқеист ва
 * тестро хомӯшона сабз намекунад.
 *
 * *** ДУ ЗИНАИ МУТОБИҚАТ (иловаи мавҷи 9.6) ***
 * Аввал URL-и ПУРРА санҷида мешавад — ҳамин тавр тест метавонад маҳз
 * `…/progress/?project=…`-ро ҳадаф гирад. Агар мутобиқат набошад, роҳ БЕ
 * query санҷида мешавад: `buildQuery` филтрҳоро ба URL мечаспонад ва бе ин
 * зина ҳар саҳифаи филтрдор 404 мегирифт ва тест хатои «маълумот нест»-ро
 * ҳамчун рафтори дуруст мехонд.
 */
export function installFetch(routes: FakeRoutes): InstalledFetch {
  const calls: InstalledFetch["calls"] = [];

  const mock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const rawBody = typeof init?.body === "string" ? init.body : undefined;
    const body: unknown = rawBody === undefined ? undefined : JSON.parse(rawBody);
    calls.push({ method: init?.method ?? "GET", url, body });

    const withoutQuery = url.split("?")[0] ?? url;
    const keys = Object.keys(routes);
    const match =
      keys.find((path) => url.endsWith(path)) ??
      keys.find((path) => withoutQuery.endsWith(path));
    const route = match === undefined ? undefined : routes[match];
    const reply: FakeReply =
      route === undefined
        ? apiError(404, "not_found")
        : typeof route === "function"
          ? route(body)
          : route;

    return new Response(reply.body === undefined ? "" : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { "Content-Type": "application/json" },
    });
  });

  globalThis.fetch = mock as unknown as typeof fetch;
  return { calls, mock };
}

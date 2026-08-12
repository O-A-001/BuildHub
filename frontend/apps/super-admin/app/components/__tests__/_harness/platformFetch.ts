// Дубли `fetch` барои тестҳои консоли платформа.
//
// ЧАРО дубли ТРАНСПОРТ, на mock-и `ApiClient`: маҳз ҳамин қабат он чизест,
// ки бояд санҷида шавад — оё саҳифа роҳи ДУРУСТро (`/platform/companies/`,
// на `/companies/`) мезанад, оё филтрҳо ба query мераванд, оё дархости бе
// сабаб УМУМАН фиристода намешавад ва оё хатои backend ба калиди i18n
// мубаддал мешавад. Mock-и `ApiClient` ҳамаи инро пинҳон мекард.
//
// Нусхаи `apps/customer-portal/.../portalFetch.ts` бо ду иловаи ин домен:
// `platformSession()` (маҷмӯи роҳҳои дарвоза, ки ҳар render талаб мекунад)
// ва `matched()` (санҷиши «оё ин роҳ умуман даъват шуд»).

import { vi, type Mock } from "vitest";

export interface FakeReply {
  status: number;
  /** Бадани JSON. Барои 204 `undefined` диҳед. */
  body?: unknown;
}

/** Роҳи НИСБӢ (`/platform/companies/`) -> ҷавоб, ё функсия барои ҷавоби пайдарпай. */
export type FakeRoutes = Record<string, FakeReply | ((body: unknown) => FakeReply)>;

export interface InstalledFetch {
  /** Ҳамаи даъватҳо: `[метод, роҳи пурра, бадани JSON]`. */
  calls: { method: string; url: string; body: unknown }[];
  mock: Mock;
  /** Даъватҳое, ки роҳашон ин порчаро дар бар мегиранд. */
  matching: (fragment: string) => { method: string; url: string; body: unknown }[];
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
 * ДУ ЗИНАИ МУТОБИҚАТ: аввал URL-и ПУРРА (то тест `?live=true`-ро ҳадаф
 * гирад), баъд роҳ БЕ query — вагарна ҳар саҳифаи филтрдор 404 мегирифт ва
 * тест хатои «маълумот нест»-ро ҳамчун рафтори дуруст мехонд.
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
  return {
    calls,
    mock,
    matching: (fragment: string) => calls.filter((call) => call.url.includes(fragment)),
  };
}

/** Ҷавоби саҳифабандишуда — ҳамон шакли `DefaultPageNumberPagination`. */
export function page<T>(results: T[], count = results.length): FakeReply {
  return { status: 200, body: { count, next: null, previous: null, results } };
}

/**
 * Маҷмӯи роҳҳое, ки ҲАР render-и қабати ҳимояшуда талаб мекунад.
 *
 * `PlatformAuthProvider` ҳангоми боркунӣ панҷ дархост мефиристад:
 * `refresh` -> `dashboard` -> `me` -> се санҷиши нақш. Бе ҳамаи онҳо
 * провайдер `me = null` мегузошт ва ҳар тести саҳифа ба «сессия нест»
 * меафтод.
 *
 * `role` шакли дастрасиро муайян мекунад — ҳамон ҷадвале, ки
 * `probeRole` мехонад.
 */
export function platformSession(options: {
  dashboard: FakeReply;
  role?: "super_admin" | "support" | "billing";
}): FakeRoutes {
  const role = options.role ?? "super_admin";
  const denied = apiError(403, "platform_access_denied");
  const allowedList = page([]);
  return {
    "/auth/refresh/": { status: 200, body: { access: "test-access", csrf_token: "csrf" } },
    "/auth/me/": {
      status: 200,
      body: {
        user: { id: "u-1", email: "ops@buildhub.tj", full_name: "Ops" },
        current_company_id: null,
        permissions: [],
        companies: [],
      },
    },
    "/platform/dashboard/": options.dashboard,
    "/platform/members/": role === "super_admin" ? allowedList : denied,
    "/platform/audit/": role === "billing" ? denied : allowedList,
    "/platform/support-sessions/": role === "billing" ? denied : allowedList,
  };
}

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

import { PLATFORM_ROLE_PERMISSIONS, type PlatformRole } from "@buildhub/types";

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
 * `PlatformAuthProvider` ҳангоми боркунӣ СЕ дархост мефиристад:
 * `platform/auth/refresh/` -> сипас `platform/me/` ва `platform/dashboard/`
 * (параллел). Бе ҳамаи онҳо провайдер `me = null` мегузошт ва ҳар тести
 * саҳифа ба «сессия нест» меафтод.
 *
 * *** ЧАРО ИН ҚОЛИБ АЗ ШАШ ДАРХОСТ БА СЕ ФАРОМАД (11.W4-A) ***
 * Пештар провайдер `/auth/refresh/`-и КОРМАНДӢ, `/auth/me/`-и кормандӣ ва
 * СЕ дархости озмоишии нақш (`members` | `audit` | `support-sessions`)
 * мезад. Ҳоло сессия сарҳади ХУДРО дорад ва нақш аз ҷавоби `platform/me/`
 * меояд, на аз хулосаи шакли дастрасӣ.
 *
 * Се роҳи домен (`members`/`audit`/`support-sessions`) ҳамоно эълон мешаванд:
 * саҳифаҳои мувофиқ онҳоро мехонанд ва `role` дарвозаи воқеии серверро
 * тақлид мекунад.
 */
export function platformSession(options: {
  dashboard: FakeReply;
  role?: PlatformRole;
}): FakeRoutes {
  const role = options.role ?? "super_admin";
  const denied = apiError(403, "platform_access_denied");
  const allowedList = page([]);
  return {
    "/platform/auth/refresh/": {
      status: 200,
      body: { access: "test-access", csrf_token: "csrf" },
    },
    "/platform/me/": {
      status: 200,
      body: {
        user: { id: "u-1", email: "ops@buildhub.tj", full_name: "Ops" },
        platform_membership: { role, granted_at: "2026-01-01T00:00:00Z" },
        // Ҳамон ҷадвали `PLATFORM_PERMISSIONS`-и Python — дубл дар тест
        // сохта намешавад, вагарна ду манбаи ҳақиқат пайдо мешуд.
        permissions: PLATFORM_ROLE_PERMISSIONS[role],
      },
    },
    "/platform/dashboard/": options.dashboard,
    "/platform/members/": role === "super_admin" ? allowedList : denied,
    "/platform/audit/": role === "billing" ? denied : allowedList,
    "/platform/support-sessions/": role === "billing" ? denied : allowedList,
  };
}

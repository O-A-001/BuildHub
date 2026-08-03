// Ёварони МУШТАРАКИ тестҳои route-и серверӣ (`app/[locale]/**/page.tsx`).
//
// Ин файл тест НЕСТ (шаклаш `*.test.ts` нест, бинобар ин vitest онро ҷамъ
// намекунад) — ҳамон нақшаи `./_fixtures.ts`.
//
// ЧАРО ЛОЗИМ АСТ: саҳифаи серверии Next се вобастагии беруна дорад —
// `next/headers` (контексти tenant), `fetch` (Public API) ва `next/navigation`
// (`notFound`/`permanentRedirect`, ки истисно мепартоянд). Дубли ҳар се дар як
// ҷо мемонад, то се файли тест аз ҳам дур нашаванд.

/** Ҷавоби санҷишии як endpoint. */
export interface StubResponse {
  status?: number;
  body: unknown;
}

/** Ҷуфти «порчаи URL → ҷавоб»; аввалин мувофиқат мегирад. */
export type StubRoute = readonly [fragment: string, response: StubResponse];

export interface StubbedApi {
  /** Ҳамаи URL-ҳои дархостшуда бо тартиби даъват. */
  readonly requested: string[];
  /** Дубли `fetch`, ки ба `vi.stubGlobal` дода мешавад. */
  readonly handler: (input: unknown) => Promise<unknown>;
}

/**
 * Дубли `fetch`-и Public API.
 *
 * Роҳи номаълум 404-и лифофаи стандартии backend мегирад — маҳз ҳамон шакле,
 * ки `publicGet`/`fetchContentDetail` интизор аст.
 */
export function stubPublicApi(routes: readonly StubRoute[]): StubbedApi {
  const requested: string[] = [];
  const handler = async (input: unknown): Promise<unknown> => {
    const url = String(input);
    requested.push(url);
    const match = routes.find(([fragment]) => url.includes(fragment));
    const status = match ? (match[1].status ?? 200) : 404;
    const body = match
      ? match[1].body
      : { error: { code: "not_found", message: "not found" } };
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText: "",
      json: async () => body,
    };
  };
  return { requested, handler };
}

/** Сарлавҳаҳои дархости tenant-и санҷишӣ (роҳи `/c/<slug>`). */
export function tenantHeaders(
  overrides: Record<string, string> = {},
): Record<string, string> {
  return {
    host: "demo.localhost",
    "x-forwarded-proto": "https",
    "x-public-site-slug": "demo",
    "x-public-site-prefix": "/c/demo",
    ...overrides,
  };
}

/** Props-и route: Next ҳарду параметрро ҳамчун Promise медиҳад. */
export function routeProps<P extends object, Q extends object>(
  params: P,
  searchParams: Q = {} as Q,
): { params: Promise<P>; searchParams: Promise<Q> } {
  return { params: Promise.resolve(params), searchParams: Promise.resolve(searchParams) };
}

/** Матни истиснои `permanentRedirect`-и дубли `next/navigation`. */
export const REDIRECT_PREFIX = "NEXT_PERMANENT_REDIRECT:";

/** Матни истиснои `notFound`-и дубли `next/navigation`. */
export const NOT_FOUND = "NEXT_NOT_FOUND";

/**
 * Ҳадафи redirect аз истиснои гирифташуда.
 *
 * Агар истисно redirect набошад, худи он бармегардонда мешавад — то тест ба
 * ҷои «undefined» матни ҳақиқии хаторо нишон диҳад.
 */
export function redirectTarget(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.startsWith(REDIRECT_PREFIX) ? message.slice(REDIRECT_PREFIX.length) : message;
}

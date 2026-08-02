// Catch-all-и `/{locale}/{slug}` — саҳифаи СТАТИКИИ CMS ё 404.
//
// ЧАРО ИН ТЕСТ ВУҶУД ДОРАД
// ------------------------
// Backend ҳар сатри навъи `page`-ро ба sitemap менависад
// (`services_content.py`: `_add("content_page", f"/{row.slug}", …)`), вале
// худи route ба `StaticPageRoute` васл нашуда буд ва БЕЧУНУЧАРО `notFound()`
// медод. Натиҷа: ҳар саҳифаи статикӣ дар sitemap ҳаст ва 404 медиҳад —
// «Submitted URL not found» дар Search Console.
//
// Ҳамчунин ин ҷо санҷида мешавад, ки васлкунӣ роҳҳои ВОҚЕАН НОМАВҶУДРО 200
// накунад: роҳи чуқур, slug-и бегона ва саҳифаи нонашр бояд 404 монанд.

import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeBootstrap } from "../../../components/__tests__/_harness/fixtures";
import { makeDetail } from "../../../features/content/__tests__/_fixtures";
import {
  NOT_FOUND,
  REDIRECT_PREFIX,
  redirectTarget,
  routeProps,
  stubPublicApi,
  tenantHeaders,
  type StubRoute,
} from "../../../features/content/__tests__/_routeHarness";

// `vi.hoisted` — factory-и `vi.mock` пеш аз ҳама import-ҳо иҷро мешавад,
// бинобар ин ҳолати муштарак бояд ҳам ҳамон ҷо сохта шавад.
const state = vi.hoisted(() => ({ headers: {} as Record<string, string> }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(state.headers),
}));

// Дубли `next/navigation` МАҲАЛЛИСТ (на harness-и умумӣ): `permanentRedirect`
// дар он ҳанӯз нест ва он файл ба ин гурӯҳ тааллуқ надорад.
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error(NOT_FOUND);
  },
  permanentRedirect: (url: string) => {
    throw new Error(`${REDIRECT_PREFIX}${url}`);
  },
}));

const { default: CatchAllPage } = await import("../page");

const PAGE = makeDetail({
  public_id: "cnt-page-1",
  slug: "privacy",
  content_type: "page",
  title: "Сиёсати махфият",
  detail_path: "/tg/privacy",
});

/** Ҳамаи `init`-ҳои `fetch` — барои санҷиши сарлавҳаҳои resolution. */
const inits: RequestInit[] = [];

function stub(routes: readonly StubRoute[] = []): string[] {
  const api = stubPublicApi([
    ["/site/bootstrap/", { body: makeBootstrap() }],
    ...routes,
  ]);
  inits.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init: unknown) => {
      inits.push((init ?? {}) as RequestInit);
      return api.handler(input);
    }),
  );
  state.headers = tenantHeaders();
  return api.requested;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("catch-all route", () => {
  it("renders the CMS static page that the sitemap advertises", async () => {
    stub([["/content/page/privacy/", { body: PAGE }]]);
    render(await CatchAllPage(routeProps({ locale: "tg", rest: ["privacy"] })));
    expect(screen.getByRole("heading", { name: "Сиёсати махфият" })).toBeInTheDocument();
  });

  it("emits JSON-LD for the static page", async () => {
    stub([["/content/page/privacy/", { body: PAGE }]]);
    const { container } = render(
      await CatchAllPage(routeProps({ locale: "tg", rest: ["privacy"] })),
    );
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(script?.textContent ?? "").toContain("Сиёсати махфият");
  });

  it("scopes the lookup to the resolved tenant", async () => {
    // Изолятсия: бе ин сарлавҳаҳо backend наметавонист tenant-ро ҳал кунад ва
    // саҳифаи ширкати дигар ба ин host мебаромад.
    const requested = stub([["/content/page/privacy/", { body: PAGE }]]);
    render(await CatchAllPage(routeProps({ locale: "tg", rest: ["privacy"] })));
    const index = requested.findIndex((url) => url.includes("/content/page/privacy/"));
    const sent = (inits[index]?.headers ?? {}) as Record<string, string>;
    expect(sent["X-Public-Site-Slug"]).toBe("demo");
    expect(sent["X-Forwarded-Host"]).toBe("demo.localhost");
  });

  it("still 404s for a slug the tenant does not publish", async () => {
    // Ҳеҷ handler барои `/content/page/…` нест → 404-и backend, ва
    // `/site/redirect/` низ ҳадаф надорад.
    stub([["/site/redirect/", { body: { path: null } }]]);
    await expect(
      CatchAllPage(routeProps({ locale: "tg", rest: ["chizi-nabuda"] })),
    ).rejects.toThrow(NOT_FOUND);
  });

  it("still 404s for a preview token that the backend rejects", async () => {
    stub([
      ["/content/page/privacy/", { status: 403, body: { error: { code: "preview_token_invalid" } } }],
      ["/site/redirect/", { body: { path: null } }],
    ]);
    await expect(
      CatchAllPage(
        routeProps({ locale: "tg", rest: ["privacy"] }, { preview_token: "kuhna" }),
      ),
    ).rejects.toThrow(NOT_FOUND);
  });

  it("404s a deep path without touching the backend at all", async () => {
    const requested = stub([["/content/page/", { body: PAGE }]]);
    await expect(
      CatchAllPage(routeProps({ locale: "tg", rest: ["a", "b"] })),
    ).rejects.toThrow(NOT_FOUND);
    expect(requested.some((url) => url.includes("/content/"))).toBe(false);
  });

  it("404s a slug with characters a SlugField can never hold", async () => {
    const requested = stub([["/content/page/", { body: PAGE }]]);
    await expect(
      CatchAllPage(routeProps({ locale: "tg", rest: ["../../etc/passwd"] })),
    ).rejects.toThrow(NOT_FOUND);
    expect(requested.some((url) => url.includes("/content/"))).toBe(false);
  });

  it("308s the non-canonical casing to the canonical path", async () => {
    // Ҷустуҷӯи backend `__iexact` аст: бе ин redirect `/tg/Privacy` ҳамон
    // саҳифаро бо 200 медод ва crawler ду URL-и якхела мегирифт.
    stub([["/content/page/Privacy/", { body: PAGE }]]);
    const error = await CatchAllPage(
      routeProps({ locale: "tg", rest: ["Privacy"] }),
    ).catch((caught: unknown) => caught);
    expect(redirectTarget(error)).toBe("/c/demo/tg/privacy");
  });

  it("308s an old slug to the target the redirect endpoint returns", async () => {
    stub([["/site/redirect/", { body: { path: "/tg/privacy" } }]]);
    const error = await CatchAllPage(
      routeProps({ locale: "tg", rest: ["maxfiyat" ] }),
    ).catch((caught: unknown) => caught);
    expect(redirectTarget(error)).toBe("/c/demo/tg/privacy");
  });

  it("carries the preview token through the canonical redirect", async () => {
    stub([["/content/page/Privacy/", { body: PAGE }]]);
    const error = await CatchAllPage(
      routeProps({ locale: "tg", rest: ["Privacy"] }, { preview_token: "abc.def" }),
    ).catch((caught: unknown) => caught);
    expect(redirectTarget(error)).toBe("/c/demo/tg/privacy?preview_token=abc.def");
  });

  it("never turns an external redirect target into a Location", async () => {
    // Муҳофизи open redirect: ҳадафи бегона рад мешавад ва саҳифа ҳамон
    // 404-и оддиро медиҳад.
    stub([["/site/redirect/", { body: { path: "//evil.tld/tg/privacy" } }]]);
    await expect(
      CatchAllPage(routeProps({ locale: "tg", rest: ["maxfiyat"] })),
    ).rejects.toThrow(NOT_FOUND);
  });
});

// Redirect-и каноникии саҳифаи тафсилоти мазмун (news/blog/promotions).
//
// ЧАРО ИН ТЕСТ ВУҶУД ДОРАД
// ------------------------
// Endpoint-и `GET /api/public/v1/site/redirect/` (Phase 4.14) маҳз барои
// 301/308-и каноникӣ навишта шудааст, вале аз frontend ҳеҷ гоҳ даъват
// намешуд. Азбаски ҷустуҷӯи оммавӣ `__iexact` аст, `/tg/news/MY-POST` 200-и
// ДУБЛИКАТ медод, ва slug-и КӮҲНА 404 мегирифт ба ҷои 308.

import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeBootstrap } from "../../../components/__tests__/_harness/fixtures";

import { makeDetail } from "./_fixtures";
import {
  NOT_FOUND,
  REDIRECT_PREFIX,
  redirectTarget,
  routeProps,
  stubPublicApi,
  tenantHeaders,
  type StubRoute,
} from "./_routeHarness";

const state = vi.hoisted(() => ({ headers: {} as Record<string, string> }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(state.headers),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error(NOT_FOUND);
  },
  permanentRedirect: (url: string) => {
    throw new Error(`${REDIRECT_PREFIX}${url}`);
  },
}));

const { ArticlePage } = await import("../article");

const NEWS = { contentType: "news", section: "news", feature: "blog" } as const;
const ITEM = makeDetail({ slug: "sokhtmoni-nav", title: "Бинои нав ба истифода дода шуд" });

function stub(routes: readonly StubRoute[] = []): string[] {
  const api = stubPublicApi([
    ["/site/bootstrap/", { body: makeBootstrap({ features: { ...makeBootstrap().features, blog: true } }) }],
    ...routes,
  ]);
  vi.stubGlobal("fetch", vi.fn(api.handler));
  state.headers = tenantHeaders();
  return api.requested;
}

function open(slug: string, query: Record<string, string> = {}) {
  return ArticlePage({ config: NEWS, props: routeProps({ locale: "tg", slug }, query) });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("content article route", () => {
  it("renders the canonical slug without any redirect", async () => {
    const requested = stub([["/content/news/sokhtmoni-nav/", { body: ITEM }]]);
    render(await open("sokhtmoni-nav"));
    expect(
      screen.getByRole("heading", { name: "Бинои нав ба истифода дода шуд" }),
    ).toBeInTheDocument();
    // Роҳи каноникӣ дархости иловагӣ намехоҳад — вагарна ҳар саҳифаи корӣ як
    // даъвати беҳудаи backend мегирифт.
    expect(requested.some((url) => url.includes("/site/redirect/"))).toBe(false);
  });

  it("308s the non-canonical casing that __iexact used to answer with 200", async () => {
    stub([["/content/news/MY-POST/", { body: makeDetail({ slug: "my-post" }) }]]);
    const error = await open("MY-POST").catch((caught: unknown) => caught);
    expect(redirectTarget(error)).toBe("/c/demo/tg/news/my-post");
  });

  it("308s an old slug to the target the redirect endpoint returns", async () => {
    const requested = stub([["/site/redirect/", { body: { path: "/tg/news/sokhtmoni-nav" } }]]);
    const error = await open("binoi-nav").catch((caught: unknown) => caught);
    expect(redirectTarget(error)).toBe("/c/demo/tg/news/sokhtmoni-nav");
    const asked = requested.find((url) => url.includes("/site/redirect/")) ?? "";
    expect(asked).toContain("kind=news");
    expect(asked).toContain("slug=binoi-nav");
  });

  it("404s when the redirect endpoint has no target either", async () => {
    stub([["/site/redirect/", { body: { path: null } }]]);
    await expect(open("chizi-nabuda")).rejects.toThrow(NOT_FOUND);
  });

  it("never turns an external redirect target into a Location", async () => {
    stub([["/site/redirect/", { body: { path: "https://evil.tld/tg/news/a" } }]]);
    await expect(open("binoi-nav")).rejects.toThrow(NOT_FOUND);
  });

  it("carries the preview token through the canonical redirect", async () => {
    stub([["/content/news/MY-POST/", { body: makeDetail({ slug: "my-post" }) }]]);
    const error = await open("MY-POST", { preview_token: "abc.def" }).catch(
      (caught: unknown) => caught,
    );
    expect(redirectTarget(error)).toBe("/c/demo/tg/news/my-post?preview_token=abc.def");
  });

  it("keeps 404 for a disabled feature without asking for a canonical target", async () => {
    const api = stubPublicApi([["/site/bootstrap/", { body: makeBootstrap() }]]);
    vi.stubGlobal("fetch", vi.fn(api.handler));
    state.headers = tenantHeaders();
    await expect(open("sokhtmoni-nav")).rejects.toThrow(NOT_FOUND);
    expect(api.requested.some((url) => url.includes("/site/redirect/"))).toBe(false);
  });
});

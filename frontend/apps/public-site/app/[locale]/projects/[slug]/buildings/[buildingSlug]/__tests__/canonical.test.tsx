// Redirect-и каноникии саҳифаи БИНО.
//
// Аудити 4.15 роҳи каноникиро барои лоиҳа, хабар, блог, аксия ва саҳифаи
// статикӣ баст, вале БИНО берун монд: `page.tsx` танҳо `notFound()` дошт.
// Азбаски ҷустуҷӯи оммавӣ `__iexact` аст,
// `/tg/projects/demo/buildings/BLOK-A` ҲАМОН саҳифаро бо 200 медод (дубликат
// барои crawler), ва slug-и КӮҲНАИ бино 404 мегирифт — дар ҳоле ки худи
// `redirects.py` аллакай `kind="building"`-ро дастгирӣ мекард ва ҳадафро
// медонист. Танҳо ҳеҷ кас endpoint-ро даъват намекард.

import { afterEach, describe, expect, it, vi } from "vitest";

import { makeBootstrap } from "../../../../../../components/__tests__/_harness/fixtures";
import {
  NOT_FOUND,
  REDIRECT_PREFIX,
  redirectTarget,
  routeProps,
  stubPublicApi,
  tenantHeaders,
  type StubRoute,
} from "../../../../../../features/content/__tests__/_routeHarness";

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

const { default: BuildingDetailPage } = await import("../page");

/** Тафсилоти бино — танҳо майдонҳое, ки то қадами redirect хонда мешаванд. */
function building(slug: string): Record<string, unknown> {
  return {
    public_id: "bld-0001",
    slug,
    project: {
      public_id: "prj-0001",
      slug: "demo-residence",
      title: "Демо Резиденс",
      detail_path: "/tg/projects/demo-residence",
    },
    title: "Блоки A",
    seo: {
      title: "",
      description: "",
      image: null,
      canonical_path: `/tg/projects/demo-residence/buildings/${slug}`,
    },
  };
}

function stub(routes: readonly StubRoute[] = []): string[] {
  const api = stubPublicApi([["/site/bootstrap/", { body: makeBootstrap() }], ...routes]);
  vi.stubGlobal("fetch", vi.fn(api.handler));
  state.headers = tenantHeaders();
  return api.requested;
}

function open(buildingSlug: string, query: Record<string, string> = {}) {
  return BuildingDetailPage(
    routeProps({ locale: "tg", slug: "demo-residence", buildingSlug }, query),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("building detail canonical redirect", () => {
  it("308s the non-canonical casing to the canonical slug", async () => {
    stub([
      [
        "/projects/demo-residence/buildings/BLOK-A/",
        { body: building("blok-a") },
      ],
    ]);
    const error = await open("BLOK-A").catch((caught: unknown) => caught);
    expect(redirectTarget(error)).toBe("/c/demo/tg/projects/demo-residence/buildings/blok-a");
  });

  it("308s an old slug to the target the redirect endpoint returns", async () => {
    const requested = stub([
      [
        "/site/redirect/",
        { body: { path: "/tg/projects/demo-residence/buildings/blok-a" } },
      ],
    ]);
    const error = await open("korpus-1").catch((caught: unknown) => caught);
    expect(redirectTarget(error)).toBe("/c/demo/tg/projects/demo-residence/buildings/blok-a");
    const asked = requested.find((url) => url.includes("/site/redirect/")) ?? "";
    expect(asked).toContain("kind=building");
    expect(asked).toContain("slug=korpus-1");
  });

  it("404s when the redirect endpoint has no target either", async () => {
    stub([["/site/redirect/", { body: { path: null } }]]);
    await expect(open("chizi-nabuda")).rejects.toThrow(NOT_FOUND);
  });

  it("never turns an external redirect target into a Location", async () => {
    stub([["/site/redirect/", { body: { path: "https://evil.tld/tg/projects/x" } }]]);
    await expect(open("korpus-1")).rejects.toThrow(NOT_FOUND);
  });

  it("asks for no canonical target when the slug is already canonical", async () => {
    const requested = stub([
      [
        "/projects/demo-residence/buildings/blok-a/",
        { body: building("blok-a") },
      ],
    ]);
    await open("blok-a").catch(() => undefined);
    expect(requested.some((url) => url.includes("/site/redirect/"))).toBe(false);
  });
});

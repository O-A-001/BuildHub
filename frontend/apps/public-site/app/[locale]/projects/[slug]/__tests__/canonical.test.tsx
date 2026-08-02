// Redirect-и каноникии саҳифаи лоиҳа.
//
// То ин ҷо `projects/[slug]/page.tsx` танҳо `notFound()` дошт ва ҳеҷ муқоисаи
// каноникӣ намекард. Азбаски ҷустуҷӯи оммавӣ `public_slug__iexact` аст,
// `/tg/projects/DEMO-Residence` ҲАМОН саҳифаро бо 200 медод — дубликати
// классикӣ; slug-и кӯҳна бошад 404 мегирифт ба ҷои 308.

import { afterEach, describe, expect, it, vi } from "vitest";

import { makeBootstrap } from "../../../../components/__tests__/_harness/fixtures";
import {
  NOT_FOUND,
  REDIRECT_PREFIX,
  redirectTarget,
  routeProps,
  stubPublicApi,
  tenantHeaders,
  type StubRoute,
} from "../../../../features/content/__tests__/_routeHarness";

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

const { default: ProjectDetailPage } = await import("../page");

/** Тафсилоти лоиҳа — танҳо майдонҳое, ки то қадами redirect хонда мешаванд. */
function project(slug: string): Record<string, unknown> {
  return {
    public_id: "prj-0001",
    slug,
    title: "Демо Резиденс",
    seo: { title: "", description: "", image: null, canonical_path: `/tg/projects/${slug}` },
  };
}

function stub(routes: readonly StubRoute[] = []): string[] {
  const api = stubPublicApi([
    ["/site/bootstrap/", { body: makeBootstrap() }],
    ...routes,
  ]);
  vi.stubGlobal("fetch", vi.fn(api.handler));
  state.headers = tenantHeaders();
  return api.requested;
}

function open(slug: string, query: Record<string, string> = {}) {
  return ProjectDetailPage(routeProps({ locale: "tg", slug }, query));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("project detail canonical redirect", () => {
  it("308s the non-canonical casing to the canonical slug", async () => {
    stub([["/projects/DEMO-Residence/", { body: project("demo-residence") }]]);
    const error = await open("DEMO-Residence").catch((caught: unknown) => caught);
    expect(redirectTarget(error)).toBe("/c/demo/tg/projects/demo-residence");
  });

  it("308s an old slug to the target the redirect endpoint returns", async () => {
    const requested = stub([
      ["/site/redirect/", { body: { path: "/tg/projects/demo-residence" } }],
    ]);
    const error = await open("navruz-residence").catch((caught: unknown) => caught);
    expect(redirectTarget(error)).toBe("/c/demo/tg/projects/demo-residence");
    const asked = requested.find((url) => url.includes("/site/redirect/")) ?? "";
    expect(asked).toContain("kind=project");
    expect(asked).toContain("slug=navruz-residence");
  });

  it("404s when the redirect endpoint has no target either", async () => {
    stub([["/site/redirect/", { body: { path: null } }]]);
    await expect(open("chizi-nabuda")).rejects.toThrow(NOT_FOUND);
  });

  it("never turns an external redirect target into a Location", async () => {
    stub([["/site/redirect/", { body: { path: "//evil.tld/tg/projects/x" } }]]);
    await expect(open("navruz-residence")).rejects.toThrow(NOT_FOUND);
  });

  it("carries the preview token through the canonical redirect", async () => {
    stub([["/projects/DEMO-Residence/", { body: project("demo-residence") }]]);
    const error = await open("DEMO-Residence", { preview_token: "abc.def" }).catch(
      (caught: unknown) => caught,
    );
    expect(redirectTarget(error)).toBe(
      "/c/demo/tg/projects/demo-residence?preview_token=abc.def",
    );
  });

  it("asks for no canonical target when the slug is already canonical", async () => {
    // Саҳифаи корӣ набояд дархости иловагӣ гирад; render-и пурраи он дар ин
    // тест муҳим нест, бинобар ин фақат мавҷуд набудани даъват санҷида
    // мешавад.
    const requested = stub([["/projects/demo-residence/", { body: project("demo-residence") }]]);
    await open("demo-residence").catch(() => undefined);
    expect(requested.some((url) => url.includes("/site/redirect/"))).toBe(false);
  });
});

// Ҳалкунандаи роҳи каноникӣ: сохтани query, хондани ҷавоб ва — муҳимтарин —
// РАД КАРДАНИ ҳар ҳадафи беруна (муҳофизи open redirect).

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  REDIRECT_KINDS,
  fetchCanonicalPath,
  isRedirectKind,
  isSafeInternalPath,
  withPreviewToken,
} from "../canonicalRedirect";

type FetchCall = [input: string, init: RequestInit];

function mockFetch(body: unknown, init: { ok?: boolean; status?: number } = {}) {
  const calls: FetchCall[] = [];
  const spy = vi.fn(async (input: unknown, requestInit: unknown) => {
    calls.push([String(input), (requestInit ?? {}) as RequestInit]);
    return {
      ok: init.ok ?? true,
      status: init.status ?? 200,
      statusText: "",
      json: async () => body,
    };
  });
  vi.stubGlobal("fetch", spy);
  return { spy, calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isRedirectKind", () => {
  it.each(REDIRECT_KINDS)("accepts the %s kind", (kind) => {
    expect(isRedirectKind(kind)).toBe(true);
  });

  it("rejects a content type without a detail route", () => {
    // `faq` ва `banner` пурра дар рӯйхати худ нишон дода мешаванд ва дар
    // `redirects.REDIRECT_KINDS`-и backend нестанд.
    expect(isRedirectKind("faq")).toBe(false);
    expect(isRedirectKind("banner")).toBe(false);
  });
});

describe("isSafeInternalPath", () => {
  it.each([
    "/tg/privacy",
    "/tg/news/sokhtmoni-nav",
    "/ru/projects/demo-residence/buildings/bino_a",
  ])("accepts the internal path %s", (path) => {
    expect(isSafeInternalPath(path)).toBe(true);
  });

  it.each([
    ["//evil.tld", "URL-и protocol-relative"],
    ["https://evil.tld", "URL-и мутлақ"],
    ["/\\evil.tld", "слэши баръакс"],
    ["/tg/../../etc/passwd", "traversal"],
    ["/tg", "як сегмент — саҳифаи асосӣ, на ҳадафи объект"],
    ["/tg/news/a?x=1", "query"],
    ["/tg/news/a#frag", "fragment"],
    ["/tg/News", "ҳарфи калон дар сегмент"],
    ["tg/news/a", "бе слэши аввал"],
    ["", "сатри холӣ"],
  ])("rejects %s (%s)", (path) => {
    expect(isSafeInternalPath(path)).toBe(false);
  });

  it("rejects a non-string payload", () => {
    expect(isSafeInternalPath(null)).toBe(false);
    expect(isSafeInternalPath(undefined)).toBe(false);
    expect(isSafeInternalPath(42)).toBe(false);
  });
});

describe("fetchCanonicalPath", () => {
  it("asks the public redirect endpoint with kind, slug and locale", async () => {
    const { calls } = mockFetch({ path: "/tg/projects/demo-residence" });
    const path = await fetchCanonicalPath({
      kind: "project",
      slug: "DEMO-Residence",
      locale: "tg",
      headers: { "X-Public-Site-Slug": "demo" },
    });
    expect(path).toBe("/tg/projects/demo-residence");
    const [url, init] = calls[0]!;
    expect(url).toContain("/api/public/v1/site/redirect/");
    expect(url).toContain("kind=project");
    expect(url).toContain("locale=tg");
    expect(url).toContain("slug=DEMO-Residence");
    expect(url).not.toContain("project_slug");
    expect((init.headers as Record<string, string>)["X-Public-Site-Slug"]).toBe("demo");
  });

  it("sends the parent project slug for a building", async () => {
    const { calls } = mockFetch({ path: null });
    await fetchCanonicalPath({
      kind: "building",
      slug: "bino-a",
      locale: "ru",
      projectSlug: "Demo-Residence",
    });
    expect(calls[0]![0]).toContain("project_slug=Demo-Residence");
  });

  it("never lets Next cache the answer", async () => {
    const { calls } = mockFetch({ path: null });
    await fetchCanonicalPath({ kind: "news", slug: "a", locale: "tg" });
    expect(calls[0]![1].cache).toBe("no-store");
  });

  it("returns null when the backend says no redirect is needed", async () => {
    mockFetch({ path: null });
    expect(await fetchCanonicalPath({ kind: "page", slug: "privacy", locale: "tg" })).toBeNull();
  });

  it("returns null on an error envelope instead of throwing", async () => {
    mockFetch({ error: { code: "tenant_not_found" } }, { ok: false, status: 404 });
    expect(await fetchCanonicalPath({ kind: "page", slug: "privacy", locale: "tg" })).toBeNull();
  });

  it("returns null when the network is down", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("failed to fetch");
      }),
    );
    expect(await fetchCanonicalPath({ kind: "news", slug: "a", locale: "tg" })).toBeNull();
  });

  it.each(["//evil.tld/x", "https://evil.tld/tg/news/a", "/tg/../../evil"])(
    "refuses the external target %s",
    async (payload) => {
      mockFetch({ path: payload });
      expect(await fetchCanonicalPath({ kind: "news", slug: "a", locale: "tg" })).toBeNull();
    },
  );

  it("makes no request for an empty slug", async () => {
    const { spy } = mockFetch({ path: "/tg/news/a" });
    expect(await fetchCanonicalPath({ kind: "news", slug: "  ", locale: "tg" })).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("withPreviewToken", () => {
  it("keeps the path untouched without a token", () => {
    expect(withPreviewToken("/c/demo/tg/news/a", null)).toBe("/c/demo/tg/news/a");
    expect(withPreviewToken("/c/demo/tg/news/a", undefined)).toBe("/c/demo/tg/news/a");
    expect(withPreviewToken("/c/demo/tg/news/a", "")).toBe("/c/demo/tg/news/a");
  });

  it("carries the preview token through the redirect", () => {
    expect(withPreviewToken("/tg/news/a", "abc.def")).toBe("/tg/news/a?preview_token=abc.def");
  });

  it("encodes a token that would otherwise break the query", () => {
    expect(withPreviewToken("/tg/news/a", "a&b=c")).toBe("/tg/news/a?preview_token=a%26b%3Dc");
  });
});

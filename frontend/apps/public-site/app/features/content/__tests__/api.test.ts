// Сериализатсияи query ва хондани лифофаи хатои backend.

import { afterEach, describe, expect, it, vi } from "vitest";

import { contentQueryString, fetchContentDetail, fetchContentList } from "../api";
import { makeDetail, makeList } from "./_fixtures";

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

describe("contentQueryString", () => {
  it("keeps only the locale when everything is default", () => {
    expect(contentQueryString("tg", {})).toBe("locale=tg");
  });

  it("sorts keys so the same filter always yields the same cache key", () => {
    const first = contentQueryString("tg", { sort: "oldest", category: "shahr", page: 2 });
    const second = contentQueryString("tg", { page: 2, category: "shahr", sort: "oldest" });
    expect(first).toBe(second);
    expect(first).toBe("category=shahr&locale=tg&page=2&sort=oldest");
  });

  it("never writes a default value into the URL", () => {
    const query = contentQueryString("tg", { page: 1, page_size: 12, sort: "newest" });
    expect(query).not.toContain("page=");
    expect(query).not.toContain("sort=");
  });

  it("keeps a non-default page size", () => {
    expect(contentQueryString("ru", { page_size: 24 })).toContain("page_size=24");
  });
});

describe("fetchContentList", () => {
  it("requests the content-type path with the serialised query", async () => {
    const { calls } = mockFetch(makeList());
    await fetchContentList("news", { locale: "tg", query: { sort: "oldest" } });
    expect(calls[0]?.[0] ?? "").toContain("/content/news/?locale=tg&sort=oldest");
  });

  it("never lets Next cache the response", async () => {
    const { calls } = mockFetch(makeList());
    await fetchContentList("news", { locale: "tg" });
    expect(calls[0]?.[1].cache).toBe("no-store");
  });

  it("reads the backend error envelope", async () => {
    mockFetch({ error: { code: "content_feature_disabled", message: "off" } }, {
      ok: false,
      status: 404,
    });
    const result = await fetchContentList("news", { locale: "tg" });
    expect(result).toEqual({
      ok: false,
      error: { code: "content_feature_disabled", message: "off", status: 404 },
    });
  });

  it("rejects an unexpected response shape instead of half-rendering it", async () => {
    mockFetch({ results: [{ nonsense: true }] });
    const result = await fetchContentList("news", { locale: "tg" });
    expect(result.ok).toBe(false);
  });

  it("turns a network failure into a result, never an exception", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("offline");
      }),
    );
    const result = await fetchContentList("news", { locale: "tg" });
    expect(result).toEqual({
      ok: false,
      error: { code: "network_error", message: "network error", status: 0 },
    });
  });

  it("reports an aborted request with its own code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("aborted", "AbortError");
      }),
    );
    const result = await fetchContentList("news", { locale: "tg" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("request_aborted");
  });
});

describe("fetchContentDetail", () => {
  it("encodes the slug", async () => {
    const { calls } = mockFetch(makeDetail());
    await fetchContentDetail("news", "a b/c", { locale: "tg" });
    expect(calls[0]?.[0] ?? "").toContain("/content/news/a%20b%2Fc/");
  });

  it("passes the preview token through", async () => {
    const { calls } = mockFetch(makeDetail());
    await fetchContentDetail("news", "x", { locale: "tg", previewToken: "tok" });
    expect(calls[0]?.[0] ?? "").toContain("preview_token=tok");
  });

  it("omits the preview token when there is none", async () => {
    const { calls } = mockFetch(makeDetail());
    await fetchContentDetail("news", "x", { locale: "tg" });
    expect(calls[0]?.[0] ?? "").not.toContain("preview_token");
  });
});

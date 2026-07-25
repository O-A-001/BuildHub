import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClient, ApiClientError, buildQuery } from "./index";

describe("buildQuery", () => {
  it("returns empty string for no params", () => {
    expect(buildQuery()).toBe("");
    expect(buildQuery({})).toBe("");
  });
  it("omits empty/undefined/null and encodes the rest", () => {
    expect(buildQuery({ a: 1, b: "", c: undefined, d: null, e: "x" })).toBe("?a=1&e=x");
  });
});

describe("ApiClient inventory endpoints", () => {
  let calls: Array<{ url: string; init?: RequestInit }>;

  beforeEach(() => {
    calls = [];
    global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }) as unknown as typeof fetch;
  });

  const client = new ApiClient({
    getTokens: () => ({ access: "tok", refresh: null }),
    setTokens: () => {},
    companyId: () => "c1",
  });

  it("builds the units path with query params", async () => {
    await client.units({ building: "b1", status: "available" });
    expect(calls[0].url).toContain("/units/?building=b1&status=available");
  });

  it("builds the chessboard path", async () => {
    await client.chessboard("b1");
    expect(calls[0].url).toContain("/buildings/b1/chessboard/");
  });

  it("posts a status change to the correct path", async () => {
    await client.changeUnitStatus("u1", "reserved", 3);
    expect(calls[0].url).toContain("/units/u1/change-status/");
    expect(calls[0].init?.method).toBe("POST");
    expect(String(calls[0].init?.body)).toContain("reserved");
  });

  it("sends X-Company-ID and Authorization headers", async () => {
    await client.projects();
    const headers = calls[0].init?.headers as Headers;
    expect(headers.get("X-Company-ID")).toBe("c1");
    expect(headers.get("Authorization")).toBe("Bearer tok");
  });
});

describe("ApiClient resilience (audit fixes)", () => {
  it("single-flights concurrent refreshes after 401", async () => {
    let refreshCalls = 0;
    let unauthorized = true;
    global.fetch = vi.fn(async (url: string) => {
      if (String(url).includes("/auth/refresh/")) {
        refreshCalls += 1;
        unauthorized = false;
        return new Response(JSON.stringify({ access: "new", refresh: "new" }), { status: 200 });
      }
      if (unauthorized) return new Response(JSON.stringify({}), { status: 401 });
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    let tokens = { access: "old", refresh: "r1" };
    const client = new ApiClient({
      getTokens: () => tokens,
      setTokens: (t) => {
        tokens = t as typeof tokens;
      },
    });
    // Three parallel calls all hit 401; only ONE refresh must be issued,
    // otherwise rotation+blacklist would invalidate the others.
    await Promise.all([client.projects(), client.buildings(), client.units()]);
    expect(refreshCalls).toBe(1);
  });

  it("wraps a non-JSON error body in ApiClientError instead of SyntaxError", async () => {
    global.fetch = vi.fn(
      async () => new Response("<html>502 Bad Gateway</html>", { status: 502 })
    ) as unknown as typeof fetch;
    const client = new ApiClient({
      getTokens: () => ({ access: "t", refresh: null }),
      setTokens: () => {},
    });
    await expect(client.projects()).rejects.toBeInstanceOf(ApiClientError);
  });
});

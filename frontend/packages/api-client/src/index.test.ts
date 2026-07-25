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
  it("forwards pagination params", () => {
    expect(buildQuery({ page: 2, page_size: 50 })).toBe("?page=2&page_size=50");
  });
});

interface Call {
  url: string;
  init?: RequestInit;
}

function stubFetch(calls: Call[], payload: unknown = { results: [] }): void {
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(payload), { status: 200 });
  }) as unknown as typeof fetch;
}

const body = (call: Call | undefined): Record<string, unknown> =>
  JSON.parse(String(call?.init?.body ?? "{}")) as Record<string, unknown>;

describe("ApiClient inventory endpoints", () => {
  let calls: Call[];

  beforeEach(() => {
    calls = [];
    stubFetch(calls);
  });

  const client = new ApiClient({
    getTokens: () => ({ access: "tok", refresh: null }),
    setTokens: () => {},
    companyId: () => "c1",
  });

  it("builds the units path with query params", async () => {
    await client.units({ building: "b1", status: "available" });
    expect(calls[0]?.url).toContain("/units/?building=b1&status=available");
  });

  it("forwards pagination on every list endpoint", async () => {
    await client.projects({ page: 3, page_size: 10 });
    await client.buildings({ page: 2 });
    await client.blocks({ page_size: 5 });
    await client.entrances({ page: 1 });
    await client.floors({ page: 1 });
    await client.unitTypes({ page: 1 });
    await client.unitFeatureDefinitions({ page: 1 });
    await client.unitMedia({ page: 1 });
    await client.importJobs({ page: 1 });
    expect(calls[0]?.url).toContain("/projects/?page=3&page_size=10");
    expect(calls[1]?.url).toContain("/buildings/?page=2");
    expect(calls[2]?.url).toContain("/blocks/?page_size=5");
    expect(calls[3]?.url).toContain("/entrances/?page=1");
    expect(calls[4]?.url).toContain("/floors/?page=1");
    expect(calls[5]?.url).toContain("/unit-types/?page=1");
    expect(calls[6]?.url).toContain("/unit-features/?page=1");
    expect(calls[7]?.url).toContain("/unit-media/?page=1");
    expect(calls[8]?.url).toContain("/unit-imports/?page=1");
  });

  it("builds the chessboard path", async () => {
    await client.chessboard("b1");
    expect(calls[0]?.url).toContain("/buildings/b1/chessboard/");
  });

  it("reads allowed actions from the backend instead of guessing", async () => {
    await client.allowedActions("u1");
    expect(calls[0]?.url).toContain("/units/u1/allowed-actions/");
    expect(calls[0]?.init?.method).toBeUndefined();
  });

  it("posts a status change to the correct path", async () => {
    await client.changeUnitStatus("u1", "reserved", 3);
    expect(calls[0]?.url).toContain("/units/u1/change-status/");
    expect(calls[0]?.init?.method).toBe("POST");
    expect(body(calls[0])).toMatchObject({ to_status: "reserved", expected_version: 3 });
  });

  it("sends X-Company-ID and Authorization headers", async () => {
    await client.projects();
    const headers = calls[0]?.init?.headers as Headers;
    expect(headers.get("X-Company-ID")).toBe("c1");
    expect(headers.get("Authorization")).toBe("Bearer tok");
  });

  it("sends the status-history and price-history paths with pagination", async () => {
    await client.unitStatusHistory("u1", { page: 2 });
    await client.unitPriceHistory("u1", { page_size: 5 });
    expect(calls[0]?.url).toContain("/units/u1/status-history/?page=2");
    expect(calls[1]?.url).toContain("/units/u1/price-history/?page_size=5");
  });

  it("uses the feature endpoints", async () => {
    await client.unitFeatures("u1");
    await client.setUnitFeature("u1", "f1", true);
    await client.upsertUnitFeatureValue({ unit: "u1", feature: "f1", value: "42.50" });
    expect(calls[0]?.url).toContain("/units/u1/features/");
    expect(calls[1]?.init?.method).toBe("POST");
    expect(body(calls[1])).toMatchObject({ feature: "f1", value: true });
    expect(calls[2]?.url).toContain("/unit-feature-values/upsert/");
    expect(calls[2]?.init?.method).toBe("PATCH");
  });

  it("hits the media/document download endpoints", async () => {
    await client.projectMediaDownload("m1");
    await client.buildingDocumentDownload("d1");
    await client.unitMediaDownload("m2");
    expect(calls[0]?.url).toContain("/project-media/m1/download/");
    expect(calls[1]?.url).toContain("/building-documents/d1/download/");
    expect(calls[2]?.url).toContain("/unit-media/m2/download/");
  });

  it("deletes structure rows without a version body", async () => {
    await client.deleteBlock("bl1");
    expect(calls[0]?.url).toContain("/blocks/bl1/");
    expect(calls[0]?.init?.method).toBe("DELETE");
    expect(calls[0]?.init?.body).toBeUndefined();
  });

  it("confirms and cancels an import job", async () => {
    await client.confirmImport("j1");
    await client.cancelImport("j1");
    expect(calls[0]?.url).toContain("/unit-imports/j1/confirm/");
    expect(calls[1]?.url).toContain("/unit-imports/j1/cancel/");
  });

  it("posts bulk operations with their mode", async () => {
    await client.bulkCreateUnits({ mode: "preview", building: "b1", items: [{ number: "1" }] });
    await client.bulkUpdateUnits({ mode: "commit", unit_ids: ["u1"], changes: { is_active: false } });
    expect(calls[0]?.url).toContain("/units/bulk-create/");
    expect(body(calls[0])).toMatchObject({ mode: "preview" });
    expect(calls[1]?.url).toContain("/units/bulk-update/");
    expect(body(calls[1])).toMatchObject({ mode: "commit" });
  });
});

describe("optimistic locking (expected_version)", () => {
  let calls: Call[];

  beforeEach(() => {
    calls = [];
    stubFetch(calls, {});
  });

  const client = new ApiClient({
    getTokens: () => ({ access: "tok", refresh: null }),
    setTokens: () => {},
  });

  it("sends expected_version on every versioned mutation", async () => {
    await client.updateProject("p1", { name: "x" }, 1);
    await client.archiveProject("p1", 2);
    await client.restoreProject("p1", 3);
    await client.updateBuilding("b1", { name: "y" }, 4);
    await client.archiveBuilding("b1", 5);
    await client.restoreBuilding("b1", 6);
    await client.updateBlock("bl1", { name: "z" }, 7);
    await client.updateEntrance("e1", { code: "e" }, 8);
    await client.updateFloor("f1", { number: 2 }, 9);
    await client.updateUnit("u1", { label: "l" }, 10);
    await client.archiveUnit("u1", 11, "сабаб");
    await client.restoreUnit("u1", 12);
    await client.reverseUnitSale("u1", { reason: "сабаб" }, 13);
    await client.changeUnitStatus("u1", "blocked", 14, "сабаб");

    const versions = calls.map((call) => body(call).expected_version);
    expect(versions).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(calls.every((call) => ["POST", "PATCH"].includes(String(call.init?.method)))).toBe(true);
  });

  it("accepts expected_version in the body or as an argument for change-price", async () => {
    await client.changeUnitPrice("u1", { base_price: "1000.00", expected_version: 21 });
    await client.changeUnitPrice("u1", { base_price: "2000.00" }, 22);
    expect(body(calls[0])).toMatchObject({ base_price: "1000.00", expected_version: 21 });
    expect(body(calls[1])).toMatchObject({ base_price: "2000.00", expected_version: 22 });
  });

  it("keeps money as strings in the request body", async () => {
    await client.changeUnitPrice("u1", { base_price: "1234567.89", discount_type: "percent" }, 1);
    expect(body(calls[0]).base_price).toBe("1234567.89");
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

  it("surfaces the backend error code and request id", async () => {
    global.fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: {
              code: "stale_version",
              message: "changed",
              details: null,
              request_id: "req-1",
            },
          }),
          { status: 409 }
        )
    ) as unknown as typeof fetch;
    const client = new ApiClient({
      getTokens: () => ({ access: "t", refresh: null }),
      setTokens: () => {},
    });
    await expect(client.changeUnitStatus("u1", "sold", 1)).rejects.toMatchObject({
      code: "stale_version",
      status: 409,
      requestId: "req-1",
    });
  });
});

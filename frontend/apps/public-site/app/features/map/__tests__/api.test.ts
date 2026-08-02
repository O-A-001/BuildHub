// Дархости `/locations/`: параметрҳо, лифофаи хато, тасдиқи шакл, бекоркунӣ.

import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchPublicLocations, isAbortedLocationsError } from "../api";
import { isPublicLocationsResponse } from "../types";
import { makeLocationsResponse } from "./_fixtures";

interface FetchCall {
  url: string;
  init: RequestInit;
}

function stubFetch(handler: (call: FetchCall) => Promise<Response> | Response): FetchCall[] {
  const calls: FetchCall[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const call = { url: String(url), init };
    calls.push(call);
    return handler(call);
  });
  return calls;
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? "OK" : "Error",
    json: async () => body,
  } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchPublicLocations", () => {
  it("requests the locale and never caches the response", async () => {
    const calls = stubFetch(() => jsonResponse(makeLocationsResponse()));
    const result = await fetchPublicLocations({ locale: "ru" });
    expect(result.ok).toBe(true);
    expect(calls[0]!.url).toContain("/locations/?locale=ru");
    expect(calls[0]!.init.cache).toBe("no-store");
  });

  it("forwards tenant resolution headers", async () => {
    const calls = stubFetch(() => jsonResponse(makeLocationsResponse()));
    await fetchPublicLocations({ locale: "tg", headers: { "X-Public-Site-Slug": "acme" } });
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers["X-Public-Site-Slug"]).toBe("acme");
    expect(headers.Accept).toBe("application/json");
  });

  it("returns the backend error code for a failed request", async () => {
    stubFetch(() => jsonResponse({ error: { code: "not_found", message: "nope" } }, 404));
    const result = await fetchPublicLocations({ locale: "tg" });
    expect(result).toEqual({
      ok: false,
      error: { code: "not_found", message: "nope", status: 404 },
    });
  });

  it("falls back to a generic code for a non-JSON error body", async () => {
    stubFetch(
      () =>
        ({
          ok: false,
          status: 502,
          statusText: "Bad Gateway",
          json: async () => {
            throw new Error("not json");
          },
        }) as unknown as Response,
    );
    const result = await fetchPublicLocations({ locale: "tg" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("internal_error");
      expect(result.error.status).toBe(502);
    }
  });

  it("rejects a response whose shape does not match the contract", async () => {
    stubFetch(() => jsonResponse({ locale: "tg", projects: "nope" }));
    const result = await fetchPublicLocations({ locale: "tg" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("invalid_payload");
  });

  it("reports an abort as a dedicated code that the UI hides", async () => {
    stubFetch(() => {
      throw new DOMException("aborted", "AbortError");
    });
    const result = await fetchPublicLocations({ locale: "tg" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("request_aborted");
      expect(isAbortedLocationsError(result.error.code)).toBe(true);
    }
  });

  it("reports a network failure separately from an abort", async () => {
    stubFetch(() => {
      throw new TypeError("offline");
    });
    const result = await fetchPublicLocations({ locale: "tg" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("network_error");
      expect(isAbortedLocationsError(result.error.code)).toBe(false);
    }
  });

  it("passes the abort signal through to fetch", async () => {
    const calls = stubFetch(() => jsonResponse(makeLocationsResponse()));
    const controller = new AbortController();
    await fetchPublicLocations({ locale: "tg", signal: controller.signal });
    expect(calls[0]!.init.signal).toBe(controller.signal);
  });
});

describe("isPublicLocationsResponse", () => {
  it("accepts a real payload", () => {
    expect(isPublicLocationsResponse(makeLocationsResponse())).toBe(true);
  });

  it("accepts an empty tenant", () => {
    expect(
      isPublicLocationsResponse(
        makeLocationsResponse({
          projects: [],
          offices: [],
          bounds: null,
          center: null,
          counts: { projects: 0, offices: 0, total: 0 },
        }),
      ),
    ).toBe(true);
  });

  it("rejects a marker without coordinates", () => {
    const payload = makeLocationsResponse();
    const broken = {
      ...payload,
      projects: [{ ...payload.projects[0]!, lat: "38.5" as unknown as number }],
    };
    expect(isPublicLocationsResponse(broken)).toBe(false);
  });

  it("rejects a marker with the wrong kind", () => {
    const payload = makeLocationsResponse();
    const broken = {
      ...payload,
      offices: [{ ...payload.offices[0]!, kind: "project" }],
    };
    expect(isPublicLocationsResponse(broken)).toBe(false);
  });

  it("rejects null and primitives", () => {
    expect(isPublicLocationsResponse(null)).toBe(false);
    expect(isPublicLocationsResponse("ok")).toBe(false);
    expect(isPublicLocationsResponse(undefined)).toBe(false);
  });
});

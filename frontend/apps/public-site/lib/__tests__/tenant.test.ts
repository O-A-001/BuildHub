// Тестҳои ёварони софи tenant/locale (lib/tenant.ts) — мантиқе, ки middleware
// ба он такя мекунад: host -> slug, роҳи /c/<slug>, сегменти locale, cookie.

import { describe, expect, it } from "vitest";

import {
  isPublicLocale,
  isTenantSlug,
  localeForRedirect,
  normalizeHost,
  parseBaseDomains,
  slugFromHost,
  splitPathLocale,
  splitPathSlug,
} from "../tenant";

describe("parseBaseDomains", () => {
  it("parses a CSV list with trimming and lowercasing", () => {
    expect(parseBaseDomains(" Buildhub.TJ , localhost ")).toEqual(["buildhub.tj", "localhost"]);
  });

  it("falls back to localhost when the env value is empty or missing", () => {
    expect(parseBaseDomains(undefined)).toEqual(["localhost"]);
    expect(parseBaseDomains("")).toEqual(["localhost"]);
    expect(parseBaseDomains(" , ")).toEqual(["localhost"]);
  });
});

describe("normalizeHost", () => {
  it("lowercases and strips the port", () => {
    expect(normalizeHost("Acme.LocalHost:3000")).toBe("acme.localhost");
    expect(normalizeHost("example.com")).toBe("example.com");
  });

  it("keeps IPv6 brackets while stripping the port", () => {
    expect(normalizeHost("[::1]:3000")).toBe("[::1]");
  });

  it("returns null for empty input", () => {
    expect(normalizeHost(null)).toBeNull();
    expect(normalizeHost("  ")).toBeNull();
  });
});

describe("slugFromHost", () => {
  const bases = ["localhost", "buildhub.tj"];

  it("extracts a first-level tenant subdomain", () => {
    expect(slugFromHost("acme.localhost:3000", bases)).toBe("acme");
    expect(slugFromHost("company-a.buildhub.tj", bases)).toBe("company-a");
  });

  it("returns null for the bare base domain", () => {
    expect(slugFromHost("localhost:3000", bases)).toBeNull();
    expect(slugFromHost("buildhub.tj", bases)).toBeNull();
  });

  it("rejects reserved subdomains (www, api, dashboard, ...)", () => {
    expect(slugFromHost("www.buildhub.tj", bases)).toBeNull();
    expect(slugFromHost("api.buildhub.tj", bases)).toBeNull();
    expect(slugFromHost("dashboard.localhost", bases)).toBeNull();
  });

  it("rejects second-level subdomains and foreign hosts", () => {
    expect(slugFromHost("a.b.buildhub.tj", bases)).toBeNull();
    expect(slugFromHost("acme.example.com", bases)).toBeNull();
  });
});

describe("isTenantSlug", () => {
  it("accepts normalized slugs and rejects invalid or reserved ones", () => {
    expect(isTenantSlug("acme")).toBe(true);
    expect(isTenantSlug("company-a")).toBe(true);
    expect(isTenantSlug("Company")).toBe(false); // танҳо lowercase
    expect(isTenantSlug("-acme")).toBe(false);
    expect(isTenantSlug("admin")).toBe(false); // резервшуда
    expect(isTenantSlug("a".repeat(64))).toBe(false); // > 63 аломат
  });
});

describe("splitPathSlug", () => {
  it("splits /c/<slug>/... into prefix and rest", () => {
    expect(splitPathSlug("/c/acme/tg/about")).toEqual({
      slug: "acme",
      prefix: "/c/acme",
      pathname: "/tg/about",
    });
  });

  it("maps /c/<slug> to the root path", () => {
    expect(splitPathSlug("/c/acme")).toEqual({ slug: "acme", prefix: "/c/acme", pathname: "/" });
  });

  it("leaves other paths untouched", () => {
    expect(splitPathSlug("/tg/about")).toEqual({ slug: null, prefix: "", pathname: "/tg/about" });
  });

  it("ignores reserved or invalid slugs in the path", () => {
    expect(splitPathSlug("/c/admin/tg")).toEqual({
      slug: null,
      prefix: "",
      pathname: "/c/admin/tg",
    });
  });
});

describe("splitPathLocale", () => {
  it("recognizes a supported locale segment", () => {
    expect(splitPathLocale("/ru/about")).toEqual({ locale: "ru", rest: "/about" });
    expect(splitPathLocale("/tg")).toEqual({ locale: "tg", rest: "/" });
  });

  it("returns null for a path without a locale", () => {
    expect(splitPathLocale("/about")).toEqual({ locale: null, rest: "/about" });
    expect(splitPathLocale("/")).toEqual({ locale: null, rest: "/" });
  });
});

describe("localeForRedirect", () => {
  it("uses a valid cookie value", () => {
    expect(localeForRedirect("en")).toBe("en");
  });

  it("falls back to the system default for invalid or missing cookies", () => {
    expect(localeForRedirect("de")).toBe("tg");
    expect(localeForRedirect(undefined)).toBe("tg");
  });
});

describe("isPublicLocale", () => {
  it("accepts only tg/ru/en", () => {
    expect(isPublicLocale("tg")).toBe(true);
    expect(isPublicLocale("ru")).toBe(true);
    expect(isPublicLocale("en")).toBe(true);
    expect(isPublicLocale("fr")).toBe(false);
    expect(isPublicLocale(null)).toBe(false);
  });
});

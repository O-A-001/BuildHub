// Phase 4.14 — амнияти SEO ва васеъшавии қабати analytics.
//
// Се ваъдаи санҷидашаванда:
//
// 1. `trustedHost` — `X-Forwarded-Host`-и бегона ҲЕҶ ГОҲ ба шахсияти сайт
//    табдил намеёбад (заҳролудкунии canonical/hreflang/og:url/sitemap).
// 2. `isSafeSitemapPath` — ҳатто payload-и вайрони backend URL-и берунаро ба
//    sitemap намебарорад.
// 3. Қабати analytics — рӯйдодҳои модулҳои нав ҳамон се allowlist-ро
//    мегузаронанд ва ҳеҷ калиди нав (яъне ҳеҷ роҳи нави баромади PII) надоранд.

import { describe, expect, it } from "vitest";

import { isSafeSitemapPath } from "../../app/sitemap";
import {
  APARTMENT_ANALYTICS_PAYLOAD_KEYS,
  PUBLIC_ANALYTICS_EVENTS,
  PUBLIC_MODULE_ANALYTICS_EVENTS,
  buildApartmentAnalyticsPayload,
  createApartmentAnalytics,
  type ApartmentAnalyticsPayload,
} from "../analytics";
import { trustedHost } from "../bootstrap";

const TENANT_ID = "9f1c2d3e-aaaa-bbbb-cccc-1234567890ab";

// --- 1. Host spoofing -------------------------------------------------------
describe("trustedHost — муҳофизат аз X-Forwarded-Host-и бегона", () => {
  it("host-и бегонаро рад мекунад ва Host-и воқеиро мегирад", () => {
    expect(trustedHost("evil.example.com", "demo.localhost")).toBe("demo.localhost");
  });

  it("схемаи мутлақ ва порти бегона низ намегузаранд", () => {
    expect(trustedHost("evil.example.com:1337", "demo.localhost")).toBe("demo.localhost");
    expect(trustedHost("https://evil.example.com", "demo.localhost")).toBe("demo.localhost");
  });

  it("зерсоҳаи худӣ қабул мешавад (муҳити CDN)", () => {
    expect(trustedHost("other.localhost", "demo.localhost")).toBe("other.localhost");
    expect(trustedHost("localhost", "demo.localhost")).toBe("localhost");
  });

  it("бе X-Forwarded-Host ҳамон Host мемонад ва порт бурида мешавад", () => {
    expect(trustedHost(null, "demo.localhost:8081")).toBe("demo.localhost");
    expect(trustedHost(undefined, null)).toBeNull();
  });

  it("қимати холӣ ё фосилавӣ Host-и воқеиро иваз намекунад", () => {
    expect(trustedHost("", "demo.localhost")).toBe("demo.localhost");
    expect(trustedHost("   ", "demo.localhost")).toBe("demo.localhost");
  });
});

// --- 2. Sitemap -------------------------------------------------------------
describe("isSafeSitemapPath — ҳеҷ URL-и беруна ба sitemap намеафтад", () => {
  it("роҳи дохилии дуруст қабул мешавад", () => {
    expect(isSafeSitemapPath("/tg")).toBe(true);
    expect(isSafeSitemapPath("/tg/projects/demo-residence")).toBe(true);
    expect(isSafeSitemapPath("/ru/projects/a/buildings/b")).toBe(true);
  });

  it.each([
    "//evil.example.com",
    "https://evil.example.com/tg",
    "/tg/../admin",
    "/tg/projects/a?x=1",
    "/tg/projects/a#frag",
    "\\\\evil.example.com",
    "tg/projects",
    "",
  ])("роҳи хатарноки %s рад мешавад", (path) => {
    expect(isSafeSitemapPath(path)).toBe(false);
  });

  it("қимати ғайрисатрӣ рад мешавад", () => {
    expect(isSafeSitemapPath(null)).toBe(false);
    expect(isSafeSitemapPath(42)).toBe(false);
  });
});

// --- 3. Analytics-и модулҳои нав --------------------------------------------
function enabledAnalytics() {
  const events: ApartmentAnalyticsPayload[] = [];
  const analytics = createApartmentAnalytics({
    tenantId: TENANT_ID,
    analytics: { google_analytics_id: "G-TEST123" },
    environment: "production",
    consent: "granted",
    sink: (payload) => events.push(payload),
  });
  return { analytics, events };
}

describe("рӯйдодҳои модулҳои 4.7–4.13", () => {
  it("ҳамаи чордаҳ рӯйдоди модул эълон шудаанд", () => {
    expect([...PUBLIC_MODULE_ANALYTICS_EVENTS]).toEqual([
      "search_perform",
      "search_result_click",
      "map_open",
      "map_marker_click",
      "mortgage_calculate",
      "mortgage_request_click",
      "favorite_add",
      "favorite_remove",
      "compare_add",
      "compare_remove",
      "compare_open",
      "inquiry_open",
      "inquiry_submit",
      "reservation_request_submit",
    ]);
  });

  it("рӯйхати умумӣ ҳарду маҷмӯаро дар бар мегирад ва такрор надорад", () => {
    expect(PUBLIC_ANALYTICS_EVENTS).toContain("apartment_catalog_view");
    expect(PUBLIC_ANALYTICS_EVENTS).toContain("inquiry_submit");
    expect(new Set(PUBLIC_ANALYTICS_EVENTS).size).toBe(PUBLIC_ANALYTICS_EVENTS.length);
  });

  it("`track` рӯйдоди модулро мефиристад", () => {
    const { analytics, events } = enabledAnalytics();
    expect(analytics.track("search_perform", { source: "search", resultCount: 42 })).toBe(true);
    expect(events).toEqual([
      {
        event: "search_perform",
        tenant_id: TENANT_ID,
        source: "search",
        result_bucket: "11-50",
      },
    ]);
  });

  it("`track` рӯйдоди КАТАЛОГро қабул намекунад — он методи худро дорад", () => {
    const { analytics, events } = enabledAnalytics();
    expect(
      analytics.track(
        "apartment_catalog_view" as never,
        { source: "catalog", resultCount: 1 },
      ),
    ).toBe(false);
    expect(events).toEqual([]);
  });

  it("рӯйдоди ношинос ва сарчашмаи ношинос ҳеҷ чиз намефиристанд", () => {
    const { analytics, events } = enabledAnalytics();
    expect(analytics.track("search_leak_query" as never, { source: "search" })).toBe(false);
    expect(analytics.track("map_open", { source: "totally-unknown" })).toBe(false);
    expect(events).toEqual([]);
  });

  it("матни ҷустуҷӯ ҳеҷ гоҳ ба payload намеравад — танҳо номи филтр", () => {
    const { analytics, events } = enabledAnalytics();
    analytics.track("search_perform", {
      source: "search",
      // Даъваткунанда матни хомро ҳамчун «филтр» дод — он бояд партофта шавад.
      filters: ["search", "Хонаи 3-хонагӣ дар Душанбе", "min_price"],
      resultCount: 3,
    });
    expect(events[0]?.filters).toEqual(["search", "min_price"]);
    expect(JSON.stringify(events[0])).not.toContain("Душанбе");
  });

  it("ҳар payload-и модул ТАНҲО калидҳои allowlist дорад", () => {
    const { analytics, events } = enabledAnalytics();
    for (const event of PUBLIC_MODULE_ANALYTICS_EVENTS) {
      analytics.track(event, {
        source: "apartment_detail",
        apartmentId: "apt-0001",
        resultCount: 5,
      });
    }
    expect(events).toHaveLength(PUBLIC_MODULE_ANALYTICS_EVENTS.length);
    for (const payload of events) {
      for (const key of Object.keys(payload)) {
        expect(APARTMENT_ANALYTICS_PAYLOAD_KEYS).toContain(key);
      }
    }
  });

  it("бе розигӣ ҳатто рӯйдоди модул намеравад", () => {
    const events: ApartmentAnalyticsPayload[] = [];
    const analytics = createApartmentAnalytics({
      tenantId: TENANT_ID,
      analytics: { google_analytics_id: "G-TEST123" },
      environment: "production",
      consent: "denied",
      sink: (payload) => events.push(payload),
    });
    expect(analytics.track("inquiry_submit", { source: "inquiry" })).toBe(false);
    expect(events).toEqual([]);
  });

  it("буилдер рӯйдоди модулро мисли рӯйдоди каталог месозад", () => {
    expect(
      buildApartmentAnalyticsPayload("favorite_add", TENANT_ID, {
        source: "favorites",
        apartmentId: "apt-0007",
      }),
    ).toEqual({
      event: "favorite_add",
      tenant_id: TENANT_ID,
      source: "favorites",
      apartment_id: "apt-0007",
    });
  });
});

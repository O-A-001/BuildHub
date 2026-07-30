// Тестҳои ёварони меню (lib/navigation.ts): feature flags, URL-ҳои бехатари
// беруна, fallback-и label ва умқи ≤2.

import { describe, expect, it } from "vitest";

import {
  isRouteEnabled,
  navLabel,
  routeHref,
  safeExternalUrl,
  socialLinks,
  visibleNavLinks,
} from "../navigation";
import type { PublicFeatures, PublicNavigationNode, SiteBootstrap } from "../types";

// Нусхаи мустақили bootstrap — lib/ дидаю дониста ба фикстураҳои app/
// такя намекунад (қабати lib бе React тест мешавад).
function makeBootstrap(overrides: Partial<SiteBootstrap> = {}): SiteBootstrap {
  return {
    tenant: { slug: "acme", public_id: "11111111-1111-4111-8111-111111111111" },
    site: { name: "Acme Build", tagline: "", status: "published" },
    company: {
      name: "Acme Build LLC",
      description: "",
      logo_url: null,
      contacts: {
        phone: null,
        email: null,
        whatsapp: null,
        telegram: null,
        instagram: null,
        facebook: null,
        youtube: null,
      },
      address: "",
      map: { lat: null, lng: null },
      stats: { completed_projects: 0, active_projects: 0, delivered_units: 0 },
    },
    theme: {
      colors: {
        primary: "#1d4ed8",
        secondary: "#0f172a",
        accent: "#f59e0b",
        background: "#ffffff",
        surface: "#f8fafc",
        text: "#0f172a",
      },
      fonts: { heading: "Inter", body: "Inter" },
      header_style: "default",
      footer_style: "default",
    },
    locales: { default: "tg", supported: ["tg", "ru", "en"] },
    navigation: [],
    features: {
      projects: false,
      apartments: false,
      favorites: false,
      compare: false,
      reservations: false,
      mortgage: false,
      map: false,
      blog: false,
      promotions: false,
      contact_form: false,
    },
    seo: { title: "", description: "", keywords: "", robots_index: true, robots_follow: true },
    analytics: null,
    branding: { logo: null, logo_dark: null, favicon: null, og_image: null },
    ...overrides,
  };
}

const features = (overrides: Partial<PublicFeatures> = {}): PublicFeatures => ({
  ...makeBootstrap().features,
  ...overrides,
});

const routeNode = (
  route: PublicNavigationNode["route"],
  extra: Partial<PublicNavigationNode> = {}
): PublicNavigationNode => ({
  key: String(route),
  labels: {},
  type: "route",
  route,
  url: null,
  new_tab: false,
  children: [],
  ...extra,
});

describe("isRouteEnabled", () => {
  it("keeps home/about/contact always on", () => {
    const off = features();
    expect(isRouteEnabled("home", off)).toBe(true);
    expect(isRouteEnabled("about", off)).toBe(true);
    expect(isRouteEnabled("contact", off)).toBe(true);
  });

  it("gates projects/apartments behind their feature flags", () => {
    expect(isRouteEnabled("projects", features())).toBe(false);
    expect(isRouteEnabled("projects", features({ projects: true }))).toBe(true);
    expect(isRouteEnabled("apartments", features({ apartments: true }))).toBe(true);
  });
});

describe("routeHref", () => {
  it("builds hrefs with prefix and locale", () => {
    expect(routeHref("", "tg", "home")).toBe("/tg");
    expect(routeHref("/c/acme", "ru", "about")).toBe("/c/acme/ru/about");
  });
});

describe("safeExternalUrl", () => {
  it("accepts http/https URLs", () => {
    expect(safeExternalUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(safeExternalUrl("http://example.com")).toBe("http://example.com/");
  });

  it("rejects javascript:, data: and broken values", () => {
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    // eslint-disable-next-line no-script-url
    expect(safeExternalUrl("JAVASCRIPT:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:text/html,x")).toBeNull();
    expect(safeExternalUrl("ftp://example.com")).toBeNull();
    expect(safeExternalUrl("not a url")).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
  });
});

describe("navLabel", () => {
  it("prefers the current locale, then tg/ru/en, then the i18n key", () => {
    const node = routeNode("about", { labels: { ru: "О нас" } });
    expect(navLabel(node, "ru")).toBe("О нас");
    expect(navLabel(node, "en")).toBe("О нас"); // fallback ба label-и мавҷуда
    expect(navLabel(routeNode("about"), "en")).toBe("About us"); // калиди системавӣ
  });
});

describe("visibleNavLinks", () => {
  it("builds the default menu from enabled routes when navigation is empty", () => {
    const bootstrap = makeBootstrap({ features: features({ projects: true }) });
    const links = visibleNavLinks(bootstrap, "", "tg");
    expect(links.map((link) => link.key)).toEqual(["home", "projects", "about", "contact"]);
  });

  it("drops tenant items whose feature is off and unsafe external URLs", () => {
    const bootstrap = makeBootstrap({
      navigation: [
        routeNode("home"),
        routeNode("apartments"), // feature хомӯш -> партофта мешавад
        routeNode(null, { key: "evil", type: "external", url: "javascript:alert(1)" }),
        routeNode(null, { key: "site", type: "external", url: "https://example.com" }),
      ],
    });
    const links = visibleNavLinks(bootstrap, "", "tg");
    expect(links.map((link) => link.key)).toEqual(["home", "site"]);
    expect(links[1]?.external).toBe(true);
  });

  it("limits nesting to depth 2", () => {
    const grandchild = routeNode("contact", { key: "grandchild" });
    const child = routeNode("about", { key: "child", children: [grandchild] });
    const bootstrap = makeBootstrap({
      navigation: [routeNode("home", { key: "root", children: [child] })],
    });
    const links = visibleNavLinks(bootstrap, "", "tg");
    expect(links[0]?.children.map((link) => link.key)).toEqual(["child"]);
    expect(links[0]?.children[0]?.children).toEqual([]); // умқи 3 render намешавад
  });
});

describe("socialLinks", () => {
  it("normalizes handles into safe https URLs and skips empty values", () => {
    const links = socialLinks({
      phone: null,
      email: null,
      whatsapp: "+992 900-00-00-01",
      telegram: "@acme",
      instagram: "",
      facebook: null,
      youtube: "https://youtube.com/@acme",
    });
    expect(links).toEqual([
      { key: "whatsapp", href: "https://wa.me/992900000001" },
      { key: "telegram", href: "https://t.me/acme" },
      { key: "youtube", href: "https://youtube.com/@acme" },
    ]);
  });
});

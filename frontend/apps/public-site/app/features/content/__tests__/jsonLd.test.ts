// JSON-LD-и бахши мазмун: сигнали зиддунақиз, escape ва набудани ID-и дохилӣ.

import { describe, expect, it } from "vitest";

import { buildArticleJsonLd, buildFaqJsonLd, serializeJsonLd } from "../jsonLd";
import { makeCard, makeDetail } from "./_fixtures";

const BASE = {
  canonical: "https://demo.tj/tg/news/sokhtmoni-nav",
  siteName: "Demo",
  organizationName: "Demo LLC",
  organizationLogo: "https://cdn.tj/logo.png",
  breadcrumbs: [
    { name: "Хабарҳо", url: "https://demo.tj/tg/news" },
    { name: "Бинои нав", url: "https://demo.tj/tg/news/sokhtmoni-nav" },
  ],
};

describe("buildArticleJsonLd", () => {
  it("returns null for a noindex page", () => {
    // Додани маълумоти сохторӣ дар саҳифае, ки худамон гуфтем индекс накунад,
    // ду сигнали зиддунақиз ба crawler мефиристад.
    expect(buildArticleJsonLd({ ...BASE, item: makeDetail(), indexable: false })).toBeNull();
  });

  it("emits an Article node with the canonical page id", () => {
    const result = buildArticleJsonLd({ ...BASE, item: makeDetail(), indexable: true });
    const graph = result?.["@graph"] as Array<Record<string, unknown>>;
    expect(graph[0]?.["@type"]).toBe("Article");
    expect(graph[0]?.mainEntityOfPage).toEqual({ "@type": "WebPage", "@id": BASE.canonical });
  });

  it("omits datePublished instead of inventing one", () => {
    const result = buildArticleJsonLd({
      ...BASE,
      item: makeDetail({ published_at: null }),
      indexable: true,
    });
    const graph = result?.["@graph"] as Array<Record<string, unknown>>;
    expect(graph[0]).not.toHaveProperty("datePublished");
  });

  it("omits the image instead of pointing at nothing", () => {
    const result = buildArticleJsonLd({
      ...BASE,
      item: makeDetail({ image: null }),
      indexable: true,
    });
    const graph = result?.["@graph"] as Array<Record<string, unknown>>;
    expect(graph[0]).not.toHaveProperty("image");
  });

  it("adds a BreadcrumbList with 1-based positions", () => {
    const result = buildArticleJsonLd({ ...BASE, item: makeDetail(), indexable: true });
    const graph = result?.["@graph"] as Array<Record<string, unknown>>;
    const crumbs = graph[1]?.itemListElement as Array<Record<string, unknown>>;
    expect(graph[1]?.["@type"]).toBe("BreadcrumbList");
    expect(crumbs.map((crumb) => crumb.position)).toEqual([1, 2]);
  });

  it("never leaks an internal identifier", () => {
    const result = buildArticleJsonLd({ ...BASE, item: makeDetail(), indexable: true });
    const raw = JSON.stringify(result);
    expect(raw).not.toContain("public_id");
    expect(raw).not.toContain("cnt-0001");
  });
});

describe("buildFaqJsonLd", () => {
  const items = [
    { ...makeCard({ public_id: "f1", title: "Савол як" }), body_html: "<p>Ҷавоб <b>як</b></p>" },
    { ...makeCard({ public_id: "f2", title: "Савол ду" }), body_html: "<p>Ҷавоб ду</p>" },
  ];

  it("returns null for a noindex page", () => {
    expect(buildFaqJsonLd({ items, indexable: false })).toBeNull();
  });

  it("returns null when nothing has an answer", () => {
    expect(
      buildFaqJsonLd({
        items: [{ ...makeCard({ public_id: "f3", title: "Савол", summary: "" }) }],
        indexable: true,
      }),
    ).toBeNull();
  });

  it("stores the answer as plain text, not as markup", () => {
    const result = buildFaqJsonLd({ items, indexable: true });
    const entities = result?.mainEntity as Array<Record<string, unknown>>;
    const answer = entities[0]?.acceptedAnswer as Record<string, unknown>;
    expect(answer.text).toBe("Ҷавоб як");
    expect(String(answer.text)).not.toContain("<");
  });

  it("skips an item whose question is empty", () => {
    const result = buildFaqJsonLd({
      items: [...items, { ...makeCard({ public_id: "f4", title: "" }), body_html: "<p>x</p>" }],
      indexable: true,
    });
    expect((result?.mainEntity as unknown[]).length).toBe(2);
  });
});

describe("serializeJsonLd", () => {
  it("escapes < so a value can never close the script tag", () => {
    const serialized = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(serialized).not.toContain("</script>");
    expect(serialized).toContain("\\u003c");
  });

  it("produces parseable JSON", () => {
    const serialized = serializeJsonLd({ a: 1, b: "x" });
    expect(JSON.parse(serialized.replace(/\\u003c/g, "<"))).toEqual({ a: 1, b: "x" });
  });
});

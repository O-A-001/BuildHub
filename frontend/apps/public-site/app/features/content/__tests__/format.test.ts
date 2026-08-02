// Функсияҳои софи бахши мазмун — форматкунӣ ва ҳимояи охирини HTML.

import { describe, expect, it } from "vitest";

import {
  cardHref,
  cardImageAlt,
  formatPublishedAt,
  htmlToText,
  isEndingSoon,
  isTrustedHtml,
} from "../format";
import { makeCard } from "./_fixtures";

describe("isTrustedHtml", () => {
  it.each([
    "",
    "<p>Матни оддӣ</p>",
    "<ul><li>як</li></ul>",
    '<a href="https://a.tj" rel="nofollow">пайванд</a>',
    '<img src="https://cdn.tj/a.png" alt="A" />',
    "<blockquote>иқтибос</blockquote>",
    "<h2>Сарлавҳа</h2><p>5 &lt; 6</p>",
  ])("trusts sanitised markup: %s", (html) => {
    expect(isTrustedHtml(html)).toBe(true);
  });

  it.each([
    "<script>alert(1)</script>",
    "<SCRIPT >alert(1)</SCRIPT>",
    "<style>body{}</style>",
    "<iframe src='x'></iframe>",
    "<svg onload=alert(1)></svg>",
    "<form action='x'></form>",
    "<p onclick=\"alert(1)\">x</p>",
    "<img src=x onerror=alert(1)>",
    '<a href="javascript:alert(1)">x</a>',
    '<a href="java script:alert(1)">x</a>',
    '<img src="data:text/html;base64,AA">',
    "<object data='x'></object>",
    "<link rel=stylesheet href=x>",
    "<base href='http://evil'>",
  ])("rejects executable markup: %s", (html) => {
    expect(isTrustedHtml(html)).toBe(false);
  });
});

describe("htmlToText", () => {
  it("separates blocks so words do not stick together", () => {
    expect(htmlToText("<p>як</p><p>ду</p>")).toBe("як ду");
  });

  it("decodes the entities the backend escaped", () => {
    expect(htmlToText("<p>5 &lt; 6 &amp; 7 &gt; 2</p>")).toBe("5 < 6 & 7 > 2");
  });

  it("returns an empty string for empty input", () => {
    expect(htmlToText("")).toBe("");
  });
});

describe("formatPublishedAt", () => {
  it("returns an empty string for a missing date", () => {
    expect(formatPublishedAt(null, "tg")).toBe("");
  });

  it("never shows Invalid Date on a public page", () => {
    expect(formatPublishedAt("not-a-date", "tg")).toBe("");
  });

  it("formats a real timestamp", () => {
    expect(formatPublishedAt("2026-05-01T09:00:00Z", "en")).toContain("2026");
  });

  it("is stable across locales for the same instant", () => {
    for (const locale of ["tg", "ru", "en"]) {
      expect(formatPublishedAt("2026-05-01T09:00:00Z", locale)).toContain("2026");
    }
  });
});

describe("cardHref", () => {
  it("prefixes the tenant path segment", () => {
    expect(cardHref(makeCard(), "/c/demo")).toBe("/c/demo/tg/news/sokhtmoni-nav");
  });

  it("returns null when the type has no detail route", () => {
    expect(cardHref(makeCard({ detail_path: null }), "")).toBeNull();
  });
});

describe("cardImageAlt", () => {
  it("falls back to the title so alt is never empty", () => {
    expect(cardImageAlt(makeCard({ image_alt: "   " }))).toBe(makeCard().title);
  });

  it("prefers the explicit alt text", () => {
    expect(cardImageAlt(makeCard({ image_alt: "Расми А" }))).toBe("Расми А");
  });
});

describe("isEndingSoon", () => {
  const now = new Date("2026-05-01T00:00:00Z");

  it("is true within seven days", () => {
    expect(isEndingSoon("2026-05-05T00:00:00Z", now)).toBe(true);
  });

  it("is false for a far future date", () => {
    expect(isEndingSoon("2026-08-01T00:00:00Z", now)).toBe(false);
  });

  it("is false for an already finished promotion", () => {
    expect(isEndingSoon("2026-04-01T00:00:00Z", now)).toBe(false);
  });

  it("is false when there is no end date", () => {
    expect(isEndingSoon(null, now)).toBe(false);
  });
});

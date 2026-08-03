// Санҷиши namespace-и `public.search.*` (Phase 4.7).
//
// Тест ба луғати ҶАМЪБАСТШУДА такя НАМЕКУНАД: файли barrel (`../index.ts`)
// муштарак аст ва васл кардани сатри `search` ба зиммаи orchestrator аст.
// Бинобар ин ин ҷо худи namespace ошкоро ворид мешавад — тест сабз мешавад
// новобаста аз тартиби васл, ва камбудии худи луғатро фавран мегирад.

import { describe, expect, it } from "vitest";

import { LOCALES, type Locale } from "../../index";
import { search } from "../search";

const keysOf = (locale: Locale): string[] => Object.keys(search[locale]).sort();

/** Калидҳое, ки компонентҳо ДИНАМИКӢ месозанд (нест шуданашон хомӯш мемонад). */
const DYNAMIC_KEYS = [
  ...["projects", "buildings", "apartments", "content"].map(
    (type) => `public.search.groups.${type}`,
  ),
  ...["available", "reserved", "sold", "not_available"].map(
    (status) => `public.search.status.${status}`,
  ),
  ...[
    "hero",
    "company_intro",
    "featured_projects",
    "featured_apartments",
    "statistics",
    "advantages",
    "testimonials",
    "partners",
    "contact_preview",
    "cta",
    "unknown",
  ].map((section) => `public.search.section.${section}`),
  ...["city", "status", "project", "building", "rooms", "area", "price", "section"].map(
    (field) => `public.search.meta.${field}`,
  ),
];

describe("public.search i18n", () => {
  it("defines the same key set in tg, ru and en", () => {
    const reference = new Set(keysOf("tg"));
    const problems: string[] = [];
    for (const locale of LOCALES) {
      if (locale === "tg") continue;
      const current = new Set(keysOf(locale));
      for (const key of reference) {
        if (!current.has(key)) problems.push(`${locale}: "${key}" нест`);
      }
      for (const key of current) {
        if (!reference.has(key)) problems.push(`${locale}: "${key}" зиёдатӣ`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("prefixes every key with `public.search.`", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (!key.startsWith("public.search.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("never leaves an empty value", () => {
    const empty: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(search[locale])) {
        if (value.trim().length === 0) empty.push(`${locale}: ${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it("leaves no unresolved interpolation placeholder", () => {
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(search[locale])) {
        if (/\{[a-zA-Z_]\w*\}/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("has every dynamically built key in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of DYNAMIC_KEYS) {
        if (!(key in search[locale])) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("does not duplicate the apartment price keys", () => {
    // `price_display`-и backend калиди `public.apartments.price.*`-ро
    // бармегардонад; такрори он ин ҷо ду манбаи ҳақиқат месохт.
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        expect(key.startsWith("public.search.price.")).toBe(false);
      }
    }
  });
});

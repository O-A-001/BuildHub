// Санҷиши namespace-и `public.favorites.*` (Phase 4.11).
//
// Тести parity-и умумӣ (`parity.test.ts`) файли муштарак аст ва васеъ карда
// намешавад — ҳар домен тести ХУДРО дорад (ҳамон қоидаи Phase 4.1, §7).

import { describe, expect, it } from "vitest";

import { LOCALES, translate, type Locale } from "../../index";
import { favorites } from "../favorites";
import { publicNamespaces } from "../index";

const keysOf = (locale: Locale): string[] => Object.keys(favorites[locale]).sort();

/**
 * Калидҳое, ки саҳифаҳо ҲАТМАН талаб мекунанд.
 *
 * Рӯйхат ҚАСДАН дастӣ навишта шудааст: агар аз худи луғат сохта мешуд, тест
 * ҳамеша сабз мебуд ва калиди фаромӯшшударо ошкор намекард.
 */
const REQUIRED_KEYS = [
  "public.favorites.title",
  "public.favorites.metaDescription",
  "public.favorites.add",
  "public.favorites.remove",
  "public.favorites.limit",
  "public.favorites.clearAll",
  "public.favorites.empty.title",
  "public.favorites.empty.cta",
  "public.favorites.notice.removed",
  "public.favorites.notice.volatile",
  "public.favorites.error.title",
  "public.favorites.error.retry",
  "public.favorites.a11y.list",
  "public.favorites.compare.title",
  "public.favorites.compare.metaDescription",
  "public.favorites.compare.add",
  "public.favorites.compare.remove",
  "public.favorites.compare.limit",
  "public.favorites.compare.min",
  "public.favorites.compare.table",
  "public.favorites.compare.noValue",
  "public.favorites.compare.share.label",
  "public.favorites.compare.share.copy",
  "public.favorites.compare.row.price",
  "public.favorites.compare.row.status",
  "public.favorites.compare.row.features",
];

describe("public favorites namespace", () => {
  it("defines the same key set in tg, ru and en", () => {
    const reference = keysOf("tg");
    for (const locale of LOCALES) {
      expect({ locale, keys: keysOf(locale) }).toEqual({ locale, keys: reference });
    }
  });

  it("prefixes every key with its own namespace", () => {
    const wrong: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (!key.startsWith("public.favorites.")) wrong.push(`${locale}: ${key}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("contains every required key", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of REQUIRED_KEYS) {
        if (!(key in favorites[locale])) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("has no empty text and no interpolation placeholder", () => {
    const bad: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, text] of Object.entries(favorites[locale])) {
        if (text.trim() === "") bad.push(`${locale}: ${key} холист`);
        if (/\{[a-zA-Z_]+\}/.test(text)) bad.push(`${locale}: ${key} placeholder дорад`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("is registered in the public namespace list exactly once", () => {
    const names = publicNamespaces.map(([name]) => name);
    expect(names.filter((name) => name === "favorites")).toEqual(["favorites"]);
  });

  it("is reachable through translate()", () => {
    for (const locale of LOCALES) {
      const text = translate(locale, "public.favorites.title");
      expect(text).not.toBe("public.favorites.title");
    }
  });

  it("does not duplicate the catalogue status, price or finishing keys", () => {
    const own = new Set(keysOf("tg"));
    const duplicated = [
      "public.apartments.status.available",
      "public.apartments.price.hidden",
      "public.apartments.finishing.turnkey",
      "public.apartments.orientation.north",
    ].filter((key) => own.has(key));
    expect(duplicated).toEqual([]);
  });
});

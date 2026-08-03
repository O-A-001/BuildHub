// Санҷиши луғати каталоги квартираҳо (`public.apartments.*`, Phase 4.5).
//
// `parity.test.ts` фақат қоидаҳои УМУМӢ-ро месанҷад (як маҷмӯи калид дар се
// забон, префикс, қимати холӣ). Ин ҷо чизи дигар санҷида мешавад:
//
//   1. Ҳар қимати allowlist-и қарордод (§3 ҳолат, §6 sort) калиди худро дорад
//      ва ҳеҷ калиди зиёдатӣ нест — яъне луғат ва қарордод аз ҳам ҷудо
//      намешаванд.
//   2. Ду калиди `price_display`, ки BACKEND мефиристад, воқеан вуҷуд доранд.
//   3. Дар UI ҳеҷ enum-и ХОМ намемонад: матни тарҷума ҳеҷ гоҳ ба худи токени
//      техникӣ (`available`, `price_asc`, `pre_finished` …) баробар нест.
//
// Рӯйхатҳо ҚАСДАН дастӣ навишта шудаанд, на аз луғат сохта: агар аз луғат
// сохта мешуданд, тест ҳамеша сабз мебуд ва калиди фаромӯшшударо ошкор
// намекард. `@buildhub/types` ин ҷо ворид намешавад — пакети i18n ба ҳеҷ
// пакети дигари workspace вобаста нест ва набояд шавад.

import { describe, expect, it } from "vitest";

import { LOCALES, hasTranslation, translate, type Locale } from "../../index";
import { apartments } from "../apartments";
import { publicMessages } from "../index";

/** Ҳолати оммавӣ — §3-и қарордод. */
const STATUSES = ["available", "reserved", "sold", "not_available"] as const;

/** Allowlist-и тартиб — §6-и қарордод, ҳар 11 қимат. */
const SORTS = [
  "featured",
  "newest",
  "price_asc",
  "price_desc",
  "area_asc",
  "area_desc",
  "floor_asc",
  "floor_desc",
  "rooms_asc",
  "rooms_desc",
  "availability",
] as const;

/** `FinishingType`-и домен (`apps/properties/models.py`). */
const FINISHING = [
  "none",
  "rough",
  "pre_finished",
  "finished",
  "turnkey",
  "designer",
] as const;

/** `UnitType.Category`-и домен. */
const TYPE_CATEGORIES = [
  "residential",
  "commercial",
  "parking",
  "storage",
  "technical",
  "land",
  "other",
] as const;

/** Намуди намоиши каталог. */
const VIEWS = ["grid", "list"] as const;

/**
 * Калидҳое, ки BACKEND дар `price_display` бармегардонад
 * (`UNIT_PRICE_HIDDEN_KEY` / `UNIT_PRICE_ON_REQUEST_KEY`). Агар ин тест сурх
 * шавад, маънояш он аст, ки frontend коди хоми backend-ро нишон медиҳад.
 */
const BACKEND_PRICE_KEYS = [
  "public.apartments.price.hidden",
  "public.apartments.price.on_request",
];

/**
 * Калидҳои сохторӣ, ки бе онҳо саҳифаи каталог кор карда наметавонад.
 * Рӯйхат дастӣ нигоҳ дошта мешавад (ниг. эзоҳи боло).
 */
const REQUIRED_KEYS = [
  "public.apartments.title",
  "public.apartments.subtitle",
  "public.apartments.results.found",
  "public.apartments.search.label",
  "public.apartments.search.placeholder",
  "public.apartments.filters.title",
  "public.apartments.filters.open",
  "public.apartments.filters.close",
  "public.apartments.filters.apply",
  "public.apartments.filters.clearAll",
  "public.apartments.filters.clearOne",
  "public.apartments.filters.currencyRequired",
  "public.apartments.chips.title",
  "public.apartments.chips.remove",
  "public.apartments.chips.clearAll",
  "public.apartments.sort.label",
  "public.apartments.view.label",
  "public.apartments.pagination.previous",
  "public.apartments.pagination.next",
  "public.apartments.pagination.pageSize",
  "public.apartments.pagination.outOfRange",
  "public.apartments.empty.title",
  "public.apartments.empty.text",
  "public.apartments.empty.reset",
  "public.apartments.error.title",
  "public.apartments.error.retry",
  "public.apartments.error.invalidFilter",
  "public.apartments.error.invalidSort",
  "public.apartments.drawer.title",
  "public.apartments.drawer.close",
  "public.apartments.drawer.apply",
  "public.apartments.units.area",
  "public.apartments.card.featured",
  "public.apartments.card.details",
  "public.apartments.a11y.results",
  "public.apartments.a11y.filters",
];

/** Ҳамаи калидҳои namespace дар як забон (сортшуда). */
const keysOf = (locale: Locale): string[] => Object.keys(apartments[locale]).sort();

/** Калидҳои гурӯҳи мушаххас, масалан `sort` -> `public.apartments.sort.*`. */
function groupValues(locale: Locale, group: string): string[] {
  const prefix = `public.apartments.${group}.`;
  return keysOf(locale)
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length));
}

describe("public.apartments dictionary", () => {
  it("defines the same key set in tg, ru and en", () => {
    const reference = keysOf("tg");
    for (const locale of LOCALES) {
      expect(keysOf(locale)).toEqual(reference);
    }
    // худсанҷиши тест: луғат воқеан мазмун дорад
    expect(reference.length).toBeGreaterThan(80);
  });

  it("covers every public status from the contract and nothing else", () => {
    for (const locale of LOCALES) {
      // `hidden` — матни ёрирасон вақте, ки `show_status=false`.
      expect(groupValues(locale, "status").sort()).toEqual([...STATUSES, "hidden"].sort());
    }
  });

  it("covers every sort value of the allowlist and nothing else", () => {
    for (const locale of LOCALES) {
      // `label` — сарлавҳаи худи интихобкунанда.
      expect(groupValues(locale, "sort").sort()).toEqual([...SORTS, "label"].sort());
    }
  });

  it("covers every finishing type of the domain and nothing else", () => {
    for (const locale of LOCALES) {
      expect(groupValues(locale, "finishing").sort()).toEqual([...FINISHING].sort());
    }
  });

  it("covers every unit type category of the domain and nothing else", () => {
    for (const locale of LOCALES) {
      expect(groupValues(locale, "type").sort()).toEqual([...TYPE_CATEGORIES].sort());
    }
  });

  it("covers every catalog view mode", () => {
    for (const locale of LOCALES) {
      expect(groupValues(locale, "view").sort()).toEqual([...VIEWS, "label"].sort());
    }
  });

  it("provides the two price keys the backend returns in price_display", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of BACKEND_PRICE_KEYS) {
        if (!hasTranslation(locale, key)) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("has every structural key in every locale", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of REQUIRED_KEYS) {
        if (!hasTranslation(locale, key)) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("never leaves a raw enum token as the visible text", () => {
    // Ду санҷиши ҷудогона:
    //
    //  (a) Ҳеҷ забон набояд токенро АЙНАН (ҳарф ба ҳарф) нишон диҳад —
    //      «available» ё «price_asc» дар экран камбудии i18n аст. Дар `en`
    //      тарҷумаи дурусти «Available» бо ҳарфи калон меояд, бинобар ин
    //      муқоиса ҳассос ба ҳарф аст ва хатои бардурӯғ намедиҳад.
    //  (b) Дар `tg`/`ru` токени англисӣ бо ҳар ҳарфбандӣ ҳам камбудист.
    //      Дар `en` чунин санҷиш маъно надорад (тарҷумаи дуруст ва токен ҳамон
    //      калимаанд), бинобар ин он ҷо танҳо (a) кор мекунад.
    const raw = new Set<string>([...STATUSES, ...SORTS, ...FINISHING, ...TYPE_CATEGORIES]);
    const leaked: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(apartments[locale])) {
        const trimmed = value.trim();
        if (raw.has(trimmed)) leaked.push(`${locale}: ${key} = "${value}"`);
        if (locale !== "en" && raw.has(trimmed.toLowerCase().replace(/\s+/g, "_"))) {
          leaked.push(`${locale}: ${key} = "${value}"`);
        }
      }
    }
    expect(leaked).toEqual([]);
  });

  it("never exposes snake_case technical wording to the reader", () => {
    // `_` дар матни намоишӣ ҳамеша нишонаи токени нотарҷумашуда аст
    // (`pre_finished`, `not_available`, `price_asc`).
    const technical: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(apartments[locale])) {
        if (value.includes("_")) technical.push(`${locale}: ${key} = "${value}"`);
      }
    }
    expect(technical).toEqual([]);
  });

  it("uses no interpolation placeholder", () => {
    // Ададҳо (шумораи натиҷа, саҳифа) дар компонент ҷудо намоиш дода мешаванд.
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(apartments[locale])) {
        if (/[{}]/.test(value)) withPlaceholder.push(`${locale}: ${key}`);
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("is reachable through the package-level translate()", () => {
    const broken: string[] = [];
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        if (translate(locale, key) !== apartments[locale][key]) broken.push(`${locale}: ${key}`);
        if (publicMessages[locale][key] !== apartments[locale][key]) {
          broken.push(`merge ${locale}: ${key}`);
        }
      }
    }
    expect(broken).toEqual([]);
  });
});

// Санҷиши луғатҳои Phase 4.12 (`public.content.*` ва `publicContent.*`).
//
// ЧАРО ИН ФАЙЛ АЗ `parity.test.ts` ҶУДОСТ: `parity.test.ts` файли МУШТАРАКИ
// чанд фаза аст ва тавассути `publicNamespaces` кор мекунад. Namespace-и
// `content` то қадами васлкунии orchestrator дар он рӯйхат нест, бинобар ин
// ин ҷо луғат МУСТАҚИМ ворид мешавад — тест ҳозир ҳам кор мекунад ва пас аз
// васлкунӣ низ дуруст мемонад.
//
// Се қоида баста мешавад:
//   1. се забон АЙНАН як маҷмӯи калид доранд;
//   2. ҳеҷ қимати холӣ ва ҳеҷ placeholder-и интерполятсия нест;
//   3. ҳар рамзи `publish_blockers`-и backend калиди худро дорад — вагарна
//      корбар дар dashboard рамзи хомро медид.

import { describe, expect, it } from "vitest";

import { LOCALES, type Locale } from "../../index";
import { publicContentMessages } from "../../publicContent";
import { content } from "../content";

type Dict = Record<string, string>;

const DICTS: Array<readonly [string, Record<Locale, Dict>]> = [
  ["public.content", content],
  ["publicContent", publicContentMessages],
];

/** Рамзҳои `services_content.publish_blockers` — ҚАСДАН дастӣ навишта шудаанд. */
const BLOCKER_CODES = [
  "company_not_active",
  "site_not_published",
  "feature_disabled",
  "slug_reserved",
  "default_translation_required",
  "title_required",
  "body_required",
  "banner_placement_required",
  "banner_image_required",
  "cover_image_not_public",
  "cover_image_wrong_tenant",
  "og_image_not_public",
  "og_image_wrong_tenant",
] as const;

/** Навъҳои мазмуни `PublicContentPage.ContentType`. */
const CONTENT_TYPES = ["news", "blog", "faq", "promotion", "banner", "page"] as const;

/** Ҳолатҳои `PublicContentPage.Status`. */
const STATUSES = ["draft", "published", "unpublished"] as const;

/** Ҷойгиршавии баннер — `PublicContentPage.BannerPlacement`. */
const PLACEMENTS = ["home_top", "home_bottom", "catalog_top", "sidebar"] as const;

/** Тартиби рӯйхати оммавӣ — `services_content.SORT_CHOICES`. */
const SORTS = ["newest", "oldest", "order", "featured"] as const;

describe.each(DICTS)("%s dictionary", (prefix, dict) => {
  it("defines the same key set in tg, ru and en", () => {
    const reference = Object.keys(dict.tg).sort();
    for (const locale of LOCALES) {
      expect(Object.keys(dict[locale]).sort(), `locale ${locale}`).toEqual(reference);
    }
  });

  it("prefixes every key with the namespace", () => {
    for (const key of Object.keys(dict.tg)) {
      expect(key.startsWith(`${prefix}.`), key).toBe(true);
    }
  });

  it("has no empty value and no interpolation placeholder", () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(dict[locale])) {
        expect(value.trim(), `${locale}:${key}`).not.toBe("");
        expect(value, `${locale}:${key}`).not.toMatch(/\{[a-zA-Z_]+\}/);
      }
    }
  });
});

describe("dashboard content dictionary covers the backend vocabulary", () => {
  it.each(BLOCKER_CODES)("has a label for the %s publish blocker", (code) => {
    for (const locale of LOCALES) {
      expect(publicContentMessages[locale][`publicContent.blocker.${code}`]).toBeTruthy();
    }
  });

  it.each(CONTENT_TYPES)("has a label for the %s content type", (type) => {
    for (const locale of LOCALES) {
      expect(publicContentMessages[locale][`publicContent.type.${type}`]).toBeTruthy();
    }
  });

  it.each(STATUSES)("has a label for the %s status", (status) => {
    for (const locale of LOCALES) {
      const label = publicContentMessages[locale][`publicContent.status.${status}`];
      expect(label).toBeTruthy();
      // Ҳеҷ enum-и ХОМ дар UI: матн набояд ба худи токен баробар бошад.
      expect(label).not.toBe(status);
    }
  });

  it.each(PLACEMENTS)("has a label for the %s banner placement", (placement) => {
    for (const locale of LOCALES) {
      const label = publicContentMessages[locale][`publicContent.placement.${placement}`];
      expect(label).toBeTruthy();
      expect(label).not.toBe(placement);
    }
  });
});

describe("public content dictionary covers every section and sort", () => {
  it.each(["news", "blog", "faq", "promotions"] as const)(
    "has a title, subtitle and meta description for %s",
    (section) => {
      for (const locale of LOCALES) {
        expect(content[locale][`public.content.${section}.title`]).toBeTruthy();
        expect(content[locale][`public.content.${section}.subtitle`]).toBeTruthy();
        expect(content[locale][`public.content.${section}.metaDescription`]).toBeTruthy();
      }
    },
  );

  it.each(SORTS)("has a label for the %s sort", (sort) => {
    for (const locale of LOCALES) {
      const label = content[locale][`public.content.sort.${sort}`];
      expect(label).toBeTruthy();
      expect(label).not.toBe(sort);
    }
  });

  it("keeps the empty and error states localised, not a bare spinner", () => {
    for (const locale of LOCALES) {
      for (const key of [
        "public.content.list.empty.title",
        "public.content.list.empty.text",
        "public.content.list.error.title",
        "public.content.list.error.text",
      ]) {
        expect(content[locale][key], `${locale}:${key}`).toBeTruthy();
      }
    }
  });
});

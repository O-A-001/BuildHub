// Тестҳои луғати модули «Воҳидҳо» (`app/components/unit/unitI18n.ts`).
//
// ҚОИДА: ҳар се забон (tg/ru/en) бояд АЙНАН ҳамон маҷмӯи калидҳоро дошта
// бошанд ва ҳеҷ калид набояд холӣ монад — вагарна корбар ба ҷои матн рамзи
// хомро мебинад. Илова бар ин луғати модул набояд калиди пакети муштаракро
// такрор кунад: сарчашмаи ягона муҳим аст.

import { describe, expect, it } from "vitest";
import { hasTranslation, LOCALES, translate, type Locale } from "@buildhub/i18n";
import { unitLocaleKeys, unitTranslate } from "../unitI18n";

/** Калидҳои нави Phase 2, ки UI ба онҳо такя мекунад. */
const PHASE_2_KEYS = [
  "units.form.basics",
  "units.form.hierarchy",
  "units.form.areasRooms",
  "units.form.sales",
  "units.form.notes",
  "units.form.staleReloaded",
  "units.form.reload",
  "units.form.error.negative",
  "units.form.error.areaTooLarge",
  "units.form.error.areaSum",
  "units.form.error.bedrooms",
  "units.form.error.reservationPast",
  "units.list.moreFilters",
  "units.list.moreFiltersHint",
  "units.list.location",
  "units.list.flags",
  "units.list.reservationExpired",
  "units.list.availabilityFrom",
  "units.list.availabilityTo",
  "units.flag.featured",
  "units.flag.public",
  "units.detail.availability",
  "units.detail.recentStatusHistory",
  "units.detail.recentPriceHistory",
  "units.detail.showAllHistory",
  "units.detail.reservationExpired",
  "units.pricing.previewHint",
  "units.pricing.lockHint",
  "units.pricing.lockDenied",
  "units.pricing.recentHistory",
  "units.pricing.areaHint",
];

/** Майдонҳои нави Unit — сарлавҳаи ҳар кадом дар пакети МУШТАРАК аст. */
const PHASE_2_FIELD_KEYS = [
  "field.internalCode",
  "field.cadastralNumber",
  "field.externalReference",
  "field.bedrooms",
  "field.balconies",
  "field.terraceArea",
  "field.commercialArea",
  "field.weightedArea",
  "field.landArea",
  "field.finishingType",
  "field.condition",
  "field.viewType",
  "field.isFurnished",
  "field.isCorner",
  "field.isDuplex",
  "field.isAccessible",
  "field.isFeatured",
  "field.isPublic",
  "field.availabilityDate",
  "field.reservationExpiresAt",
  "field.salesNote",
  "field.priceNote",
  "field.pricingAreaType",
  "field.priceLockedUntil",
  "field.discountType",
  "field.discountValue",
  "field.discountAmount",
  "field.finalPrice",
  "field.currentPrice",
];

describe("unit module dictionary", () => {
  it("defines exactly the same key set in tg, ru and en", () => {
    const tgKeys = [...unitLocaleKeys("tg")].sort();
    for (const locale of ["ru", "en"] as Locale[]) {
      expect([...unitLocaleKeys(locale)].sort()).toEqual(tgKeys);
    }
  });

  it("never leaves an empty translation", () => {
    for (const locale of LOCALES) {
      for (const key of unitLocaleKeys(locale)) {
        expect(unitTranslate(locale, key).length).toBeGreaterThan(0);
      }
    }
  });

  it("never redefines a key that the shared package already owns", () => {
    const shadowed = unitLocaleKeys("tg").filter((key) => hasTranslation("tg", key));
    expect(shadowed).toEqual([]);
  });

  it("translates every Phase-2 module key in all three locales", () => {
    for (const locale of LOCALES) {
      for (const key of PHASE_2_KEYS) {
        expect(unitTranslate(locale, key), `${locale}:${key}`).not.toBe(key);
      }
    }
  });

  it("translates every Phase-2 field label through the shared package", () => {
    for (const locale of LOCALES) {
      for (const key of PHASE_2_FIELD_KEYS) {
        expect(hasTranslation(locale, key), `${locale}:${key}`).toBe(true);
        expect(unitTranslate(locale, key)).toBe(translate(locale, key));
      }
    }
  });

  it("gives a different wording per locale for the new section titles", () => {
    expect(unitTranslate("tg", "units.form.basics")).toBe("Маълумоти асосӣ");
    expect(unitTranslate("ru", "units.form.basics")).toBe("Основные данные");
    expect(unitTranslate("en", "units.form.basics")).toBe("Basic information");
  });

  it("falls back to the key itself when nothing defines it", () => {
    expect(unitTranslate("tg", "units.does.not.exist")).toBe("units.does.not.exist");
  });
});

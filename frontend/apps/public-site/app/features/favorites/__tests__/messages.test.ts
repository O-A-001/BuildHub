// Ҳар калиде, ки компонентҳо истифода мебаранд, дар ҲАР СЕ забон тарҷума
// дорад. Бе ин тест калиди хом (масалан `public.favorites.add`) метавонист ба
// саҳифаи оммавӣ барояд ва ҳеҷ кас пай намебурд.

import { describe, expect, it } from "vitest";
import { LOCALES, hasTranslation, translate } from "@buildhub/i18n";

import { APARTMENT_KEYS, FAV, favoritesMessageKeys } from "../messages";
import { apartmentStatusKey } from "../format";
import { APARTMENT_STATUSES } from "../types";

describe("favorites message keys", () => {
  it("resolves every key in tg, ru and en", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of favoritesMessageKeys()) {
        if (!hasTranslation(locale, key)) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("reuses the catalogue keys instead of duplicating them", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of Object.values(APARTMENT_KEYS)) {
        if (!hasTranslation(locale, key)) missing.push(`${locale}: ${key}`);
      }
      for (const status of APARTMENT_STATUSES) {
        const key = apartmentStatusKey(status);
        if (!hasTranslation(locale, key)) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("keeps every key inside its own namespace", () => {
    const wrong = favoritesMessageKeys().filter((key) => !key.startsWith("public.favorites."));
    expect(wrong).toEqual([]);
  });

  it("never returns the raw key as the translation", () => {
    const raw: string[] = [];
    for (const locale of LOCALES) {
      for (const key of favoritesMessageKeys()) {
        if (translate(locale, key) === key) raw.push(`${locale}: ${key}`);
      }
    }
    expect(raw).toEqual([]);
  });

  it("contains no interpolation placeholders", () => {
    const withPlaceholder: string[] = [];
    for (const locale of LOCALES) {
      for (const key of favoritesMessageKeys()) {
        if (/\{[a-zA-Z_]+\}/.test(translate(locale, key))) {
          withPlaceholder.push(`${locale}: ${key}`);
        }
      }
    }
    expect(withPlaceholder).toEqual([]);
  });

  it("has no duplicate key mapped twice", () => {
    const values = Object.values(FAV);
    expect(new Set(values).size).toBe(values.length);
  });
});

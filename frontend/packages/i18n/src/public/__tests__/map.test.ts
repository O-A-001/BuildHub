// Parity-и namespace-и `public.map.*` (Phase 4.8).
//
// ЧАРО ФАЙЛИ ҶУДОГОНА: `parity.test.ts` танҳо namespace-ҳои дар
// `public/index.ts` васлшударо мебинад. Васл кардани barrel кори orchestrator
// аст (файли муштарак), бинобар ин луғати харита ин ҷо МУСТАҚИЛ санҷида
// мешавад — калиди фаромӯшшуда ё матни тарҷуманашуда ҳозир ҳам сурх мешавад,
// на пас аз васл.

import { describe, expect, it } from "vitest";

import { LOCALES, type Locale } from "../../index";
import { map } from "../map";

/** Калидҳое, ки компонентҳои харита ҲАТМАН истифода мебаранд. */
const REQUIRED_KEYS = [
  "public.map.title",
  "public.map.subtitle",
  "public.map.metaDescription",
  "public.map.disclaimer",
  "public.map.view.map",
  "public.map.view.list",
  "public.map.markers.projects",
  "public.map.markers.offices",
  "public.map.markers.cluster",
  "public.map.preview.close",
  "public.map.actions.details",
  "public.map.actions.openExternal",
  "public.map.actions.navigate",
  "public.map.empty.title",
  "public.map.error.title",
  "public.map.a11y.map",
  "public.map.a11y.list",
  "public.map.a11y.keyboardHint",
];

const keysOf = (locale: Locale): string[] => Object.keys(map[locale]).sort();

describe("public.map i18n", () => {
  it("defines the same key set in tg, ru and en", () => {
    const reference = keysOf("tg");
    for (const locale of LOCALES) {
      expect(keysOf(locale), `locale ${locale}`).toEqual(reference);
    }
  });

  it("contains every key the components rely on", () => {
    for (const key of REQUIRED_KEYS) {
      for (const locale of LOCALES) {
        expect(map[locale][key], `${locale}: ${key}`).toBeTruthy();
      }
    }
  });

  it("prefixes every key with public.map.", () => {
    for (const locale of LOCALES) {
      for (const key of keysOf(locale)) {
        expect(key.startsWith("public.map."), key).toBe(true);
      }
    }
  });

  it("never uses interpolation placeholders", () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(map[locale])) {
        expect(value, `${locale}: ${key}`).not.toMatch(/\{[a-zA-Z0-9_]+\}/);
      }
    }
  });

  it("has no untranslated copy shared across all three locales", () => {
    // Матни якхела дар ҳар се забон қариб ҳамеша нишони фаромӯшии тарҷума аст.
    // Истиснои воқеӣ: калимаҳое, ки дар ҳар се забон АЙНАН як хел навишта
    // мешаванд — онҳо ошкоро номбар шудаанд, то рӯйхат нағунҷад.
    const allowed = new Set(["public.map.preview.email"]);
    for (const key of keysOf("tg")) {
      if (allowed.has(key)) continue;
      const values = new Set(LOCALES.map((locale) => map[locale][key]));
      expect(values.size, `${key} якхела дар ҳар се забон`).toBeGreaterThan(1);
    }
  });
});

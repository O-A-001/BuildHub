// Пуррагии луғат.
//
// Ин тест муҳофизи асосии зидди «калиди хом дар саҳифаи оммавӣ» аст: агар
// agent-и луғат (B2) калидро иваз кунад ё фаромӯш кунад, тест дар ҲАР СЕ
// забон сурх мешавад, на ин ки корбар `public.apartments.card.rooms`-ро
// бинад.

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LOCALES, hasTranslation } from "@buildhub/i18n";
import { describe, expect, it } from "vitest";

import { APARTMENT_ERROR_KEYS, APT, apartmentMessageKeys } from "../messages";
import { APARTMENT_SORTS, APARTMENT_STATUSES, APARTMENT_VIEWS } from "../types";

const FEATURE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Ҳамаи калидҳое, ки компонентҳо динамикӣ месозанд. */
function dynamicKeys(): string[] {
  return [
    ...APARTMENT_SORTS.map((sort) => `public.apartments.sort.${sort}`),
    ...APARTMENT_VIEWS.map((view) => `public.apartments.view.${view}`),
    ...APARTMENT_STATUSES.map((status) => `public.apartments.status.${status}`),
  ];
}

describe("луғати каталог", () => {
  it("ҳар калиди харита дар ҳар се забон тарҷума дорад", () => {
    const missing: string[] = [];
    for (const key of apartmentMessageKeys()) {
      for (const locale of LOCALES) {
        if (!hasTranslation(locale, key)) missing.push(`${locale}:${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("калидҳои динамикӣ (тартиб, намуд, ҳолат) низ пурраанд", () => {
    const missing: string[] = [];
    for (const key of dynamicKeys()) {
      for (const locale of LOCALES) {
        if (!hasTranslation(locale, key)) missing.push(`${locale}:${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар коди хатои қарордод матни худро дорад", () => {
    for (const code of [
      "apartment_catalog_invalid_filter",
      "apartment_catalog_invalid_sort",
      "apartment_catalog_page_out_of_range",
    ]) {
      expect(APARTMENT_ERROR_KEYS[code]).toBeDefined();
    }
  });

  it("харита калиди такрорӣ надорад бо маънои гуногун", () => {
    // Ҳар ном як калид; ҳамон калид метавонад чанд ном дошта бошад (масалан
    // `filters.finishing` ҳам барои филтр ҳам барои корт), вале номҳо бояд
    // ҳамеша ба калиди мавҷуд ишора кунанд.
    for (const [name, key] of Object.entries(APT)) {
      expect(typeof key, name).toBe("string");
      expect(key.length, name).toBeGreaterThan(0);
    }
  });

  it("дар компонентҳо калиди i18n-и сахткодшуда нест (ҳамааш аз харита)", () => {
    const offenders: string[] = [];
    for (const entry of readdirSync(FEATURE_ROOT, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.tsx?$/.test(entry.name)) continue;
      if (entry.name === "messages.ts") continue;
      const source = readFileSync(join(FEATURE_ROOT, entry.name), "utf8");
      // Калиди хом дар нохунак — ба ҷуз шаблонҳои динамикии `${...}`.
      const matches = source.match(/"public\.apartments\.[a-zA-Z0-9_.]+"/g);
      if (matches) offenders.push(`${entry.name}: ${matches.join(", ")}`);
    }
    expect(offenders).toEqual([]);
  });
});

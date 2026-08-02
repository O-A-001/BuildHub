// Пуррагии луғати ҷустуҷӯ.
//
// ЧАРО ЛУҒАТ АЗ ФАЙЛ ХОНДА МЕШАВАД, НА АЗ `hasTranslation`: barrel-и
// `packages/i18n/src/public/index.ts` файли МУШТАРАК аст ва васл кардани
// namespace-и `search` ба он ба зиммаи orchestrator гузошта шудааст (қоидаи
// №1-и супориш). Агар тест ба луғати ҷамъбастшуда такя мекард, он то лаҳзаи
// васл сурх мемонд ва камбудии ВОҚЕИИ луғатро пинҳон мекард. Хондани худи
// файли namespace ҳамон муҳофизро медиҳад ва аз тартиби васл вобаста нест.
//
// Пуррагии `tg/ru/en` дар `packages/i18n/src/public/__tests__/search.test.ts`
// санҷида мешавад — ин ҷо танҳо мувофиқати ХАРИТА ва ЛУҒАТ.

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  KNOWN_SECTION_TYPES,
  SEARCH,
  SEARCH_ERROR_KEYS,
  searchErrorKey,
  searchGroupKey,
  searchMessageKeys,
  searchSectionKey,
  searchStatusKey,
} from "../messages";
import { SEARCH_STATUSES, SEARCH_TYPES } from "../types";

const FEATURE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DICTIONARY = join(
  FEATURE_ROOT,
  "../../../../../packages/i18n/src/public/search.ts",
);

/** Ҳамаи калидҳое, ки namespace-и `public.search.*` воқеан эълон мекунад. */
function dictionaryKeys(): Set<string> {
  const source = readFileSync(DICTIONARY, "utf8");
  const matches = source.match(/"public\.search\.[a-zA-Z0-9_.]+"(?=\s*:)/g) ?? [];
  return new Set(matches.map((raw) => raw.slice(1, -1)));
}

/** Калидҳое, ки компонентҳо ДИНАМИКӢ месозанд. */
function dynamicKeys(): string[] {
  return [
    ...SEARCH_TYPES.map((type) => searchGroupKey(type)),
    ...SEARCH_STATUSES.map((status) => searchStatusKey(status)),
    ...KNOWN_SECTION_TYPES.map((section) => searchSectionKey(section, KNOWN_SECTION_TYPES)),
    searchSectionKey("something_new", KNOWN_SECTION_TYPES),
  ];
}

describe("луғати ҷустуҷӯ", () => {
  it("ҳар калиди харита дар namespace мавҷуд аст", () => {
    const keys = dictionaryKeys();
    const missing = searchMessageKeys()
      .filter((key) => key.startsWith("public.search."))
      .filter((key) => !keys.has(key));
    expect(missing).toEqual([]);
  });

  it("калидҳои динамикӣ низ мавҷуданд", () => {
    const keys = dictionaryKeys();
    expect(dynamicKeys().filter((key) => !keys.has(key))).toEqual([]);
  });

  it("навъи ношиноси бахш ба калиди `unknown` меафтад", () => {
    expect(searchSectionKey("zzz", KNOWN_SECTION_TYPES)).toBe("public.search.section.unknown");
  });

  it("ҳар коди хатои қарордод матни худро дорад", () => {
    for (const code of [
      "public_search_invalid_query",
      "public_search_invalid_filter",
      "public_search_page_out_of_range",
    ]) {
      expect(SEARCH_ERROR_KEYS[code]).toBeDefined();
    }
  });

  it("коди ношинос ба матни умумӣ меравад, на ба худи код", () => {
    expect(searchErrorKey("some_internal_code")).toBe(SEARCH.errorText);
  });

  it("харита қимати холӣ надорад", () => {
    for (const [name, key] of Object.entries(SEARCH)) {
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
      const matches = source.match(/"public\.search\.[a-zA-Z0-9_.]+"/g);
      if (matches) offenders.push(`${entry.name}: ${matches.join(", ")}`);
    }
    expect(offenders).toEqual([]);
  });
});

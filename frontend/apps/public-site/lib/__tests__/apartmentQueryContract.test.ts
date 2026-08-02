// Муҳофизати drift: allowlist-и `lib/apartmentQuery.ts` ва қарордоди типҳо дар
// `packages/types/src/public-apartments.ts` бояд ЯК ХЕЛ бошанд.
//
// Барои чӣ такрор вуҷуд дорад: тести меъмории
// `app/components/__tests__/noDashboardImport.test.ts` ба `apps/public-site`
// воридкунии `@buildhub/types`-ро МАНЪ мекунад (сайти оммавӣ аз қабати дохилии
// dashboard пурра ҷудост). Бинобар ин рӯйхатҳо дар ҳарду ҷо навишта шудаанд.
// Такрори БЕНАЗОРАТ хатарнок мебуд, аз ин рӯ ин тест файли пакети типҳоро
// МЕХОНАД (бе import — ҷудоӣ вайрон намешавад) ва рӯйхатҳоро муқоиса мекунад.
// Агар яке аз онҳо тағйир ёбад ва дигаре не, CI сурх мешавад.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  APARTMENT_FINISHING_TYPES,
  APARTMENT_PAGE_SIZES,
  APARTMENT_QUERY_KEYS,
  APARTMENT_SORTS,
  APARTMENT_VIEWS,
  DEFAULT_APARTMENT_PAGE_SIZE,
  DEFAULT_APARTMENT_SORT,
  DEFAULT_APARTMENT_VIEW,
  PUBLIC_APARTMENT_STATUSES,
} from "../apartmentQuery";

const HERE = dirname(fileURLToPath(import.meta.url));
const TYPES_SRC = join(HERE, "..", "..", "..", "..", "packages", "types", "src");

const publicApartments = readFileSync(join(TYPES_SRC, "public-apartments.ts"), "utf8");
const typesIndex = readFileSync(join(TYPES_SRC, "index.ts"), "utf8");
const querySource = readFileSync(join(HERE, "..", "apartmentQuery.ts"), "utf8");

/**
 * Мазмуни `[...]`-и як `const` — сатрҳо ё ададҳо, бо тартиби навишташуда.
 *
 * Ҷустуҷӯ аз рӯи `= [` меравад, на аз рӯи аввалин `[`: аннотатсияи навъ
 * (`readonly ApartmentSort[]`) худаш қавс дорад ва аввалин `[` ба он меафтод.
 */
function constArray(source: string, name: string): string[] {
  const anchor = source.indexOf(`const ${name}`);
  if (anchor === -1) throw new Error(`«${name}» дар файл ёфт нашуд.`);
  const open = source.indexOf("= [", anchor);
  const close = source.indexOf("]", open);
  if (open === -1 || close === -1) throw new Error(`Массиви «${name}» хонда нашуд.`);
  return source
    .slice(open + 3, close)
    .split(",")
    .map((piece) => piece.trim().replace(/^["']|["']$/g, ""))
    .filter((piece) => piece.length > 0);
}

/** Қимати як `const`-и оддӣ (сатр ё адад). */
function constScalar(source: string, name: string): string {
  const match = new RegExp(`const ${name}(?::[^=]+)? = ("[^"]*"|\\d+);`).exec(source);
  if (match === null) throw new Error(`«${name}» дар файл ёфт нашуд.`);
  return (match[1] ?? "").replace(/^"|"$/g, "");
}

/** Номи майдонҳои як `type X = { … }`. */
function typeKeys(source: string, name: string): string[] {
  const anchor = source.indexOf(`type ${name} = {`);
  if (anchor === -1) throw new Error(`Типи «${name}» ёфт нашуд.`);
  const open = source.indexOf("{", anchor);
  const close = source.indexOf("};", open);
  if (close === -1) throw new Error(`Бадани типи «${name}» хонда нашуд.`);
  const body = source.slice(open + 1, close);
  return body
    .split("\n")
    .map((line) => /^\s*([a-z_][a-z0-9_]*)\??:/i.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => match[1] ?? "");
}

describe("apartmentQuery mirrors packages/types/src/public-apartments.ts", () => {
  it("self-check: both sources were actually read", () => {
    expect(publicApartments.length).toBeGreaterThan(1000);
    expect(querySource.length).toBeGreaterThan(1000);
    expect(typesIndex.length).toBeGreaterThan(1000);
  });

  it("shares the public status allowlist", () => {
    expect([...PUBLIC_APARTMENT_STATUSES]).toEqual(
      constArray(publicApartments, "PUBLIC_APARTMENT_STATUSES"),
    );
  });

  it("shares the sort allowlist, in the same order", () => {
    expect([...APARTMENT_SORTS]).toEqual(constArray(publicApartments, "APARTMENT_SORTS"));
  });

  it("shares the view allowlist", () => {
    expect([...APARTMENT_VIEWS]).toEqual(constArray(publicApartments, "APARTMENT_VIEWS"));
  });

  it("shares the page-size allowlist", () => {
    expect(APARTMENT_PAGE_SIZES.map(String)).toEqual(
      constArray(publicApartments, "APARTMENT_PAGE_SIZES"),
    );
  });

  it("shares every default value", () => {
    expect(DEFAULT_APARTMENT_SORT).toBe(constScalar(publicApartments, "DEFAULT_APARTMENT_SORT"));
    expect(DEFAULT_APARTMENT_VIEW).toBe(constScalar(publicApartments, "DEFAULT_APARTMENT_VIEW"));
    expect(String(DEFAULT_APARTMENT_PAGE_SIZE)).toBe(
      constScalar(publicApartments, "DEFAULT_APARTMENT_PAGE_SIZE"),
    );
  });

  it("shares the finishing types with the domain enum in @buildhub/types", () => {
    expect([...APARTMENT_FINISHING_TYPES]).toEqual(constArray(typesIndex, "FINISHING_TYPES"));
  });

  it("shares the filter field names", () => {
    const canonical = typeKeys(publicApartments, "ApartmentFilterState").sort();
    const local = typeKeys(querySource, "ApartmentFilterState").sort();
    expect(local).toEqual(canonical);
  });

  it("lists exactly the filter fields plus sort, page, page_size and view as query keys", () => {
    const expected = [
      ...typeKeys(publicApartments, "ApartmentFilterState"),
      "sort",
      "page",
      "page_size",
      "view",
    ].sort();
    expect([...APARTMENT_QUERY_KEYS].sort()).toEqual(expected);
  });

  it("keeps APARTMENT_QUERY_KEYS itself alphabetically ordered", () => {
    expect([...APARTMENT_QUERY_KEYS]).toEqual([...APARTMENT_QUERY_KEYS].sort());
  });

  it("still imports nothing from @buildhub/types (architectural isolation)", () => {
    // Ҳамон намунаҳои `noDashboardImport.test.ts`: танҳо ИМПОРТ манъ аст —
    // ёдоварии пакет дар ШАРҲ (барои фаҳмонидани сабаби такрор) иҷозат дорад.
    const forbidden = [
      /from\s+["']@buildhub\/(ui|auth|permissions|api-client|types)["']/,
      /import\s+["']@buildhub\/(ui|auth|permissions|api-client|types)["']/,
      /require\(\s*["']@buildhub\/(ui|auth|permissions|api-client|types)["']\s*\)/,
    ];
    const violations = forbidden.filter((pattern) => pattern.test(querySource));
    expect(violations).toEqual([]);
  });
});

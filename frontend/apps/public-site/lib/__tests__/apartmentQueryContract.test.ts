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
//
// *** КАМБУДИИ БАСТАШУДА ***
// То ин ҷо тест `packages/types/src/public-apartments.ts`-ро ҳамчун «сарчашмаи
// ҳақиқат» мегирифт ва танҳо ду нусхаи FRONTEND-ро бо ҳам муқоиса мекард. Вале
// худи он файл шакли ҶАВОБро НОДУРУСТ эълон карда буд (`public_slug`,
// `unit_number`, `floor_number`, `unit_type_*`, `filters.rooms: number[]` —
// ҳеҷ кадоме дар ҷавоби API вуҷуд надорад). Ду нусхаи нодуруст бо ҳам мувофиқ
// буданд ва тест сабз мемонд.
//
// Акнун сарчашмаи ҳақиқат BACKEND аст: тест serializer-ҳои Python-ро МЕХОНАД
// (бе иҷро, бе import) ва номи майдонҳоро як ба як муқоиса мекунад. Илова
// кардани майдон дар backend ё ихтироъ кардани майдон дар TypeScript ҳарду CI-ро
// сурх мекунанд.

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
/** `lib/__tests__` -> `lib` -> `public-site` -> `apps` -> `frontend` -> реша. */
const REPO_ROOT = join(HERE, "..", "..", "..", "..", "..");
const PROPERTIES = join(REPO_ROOT, "backend", "apps", "properties");

const publicApartments = readFileSync(join(TYPES_SRC, "public-apartments.ts"), "utf8");
const typesIndex = readFileSync(join(TYPES_SRC, "index.ts"), "utf8");
const querySource = readFileSync(join(HERE, "..", "apartmentQuery.ts"), "utf8");
const serializersSource = readFileSync(join(PROPERTIES, "public_serializers.py"), "utf8");
const catalogSource = readFileSync(join(PROPERTIES, "public_catalog.py"), "utf8");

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

/** Номи майдонҳои як `interface X { … }`. */
function interfaceKeys(source: string, name: string): string[] {
  const anchor = source.indexOf(`interface ${name} {`);
  if (anchor === -1) throw new Error(`Интерфейси «${name}» ёфт нашуд.`);
  const open = source.indexOf("{", anchor);
  // Бадан бо `}` дар сутуни 0 тамом мешавад — қавси дохилии шарҳ ба ин намеафтад.
  const close = source.indexOf("\n}", open);
  if (close === -1) throw new Error(`Бадани интерфейси «${name}» хонда нашуд.`);
  return fieldNames(source.slice(open + 1, close));
}

/** Номи майдонҳои як `class X(serializers.Serializer):`-и Python. */
function serializerFields(source: string, name: string): string[] {
  const anchor = source.indexOf(`class ${name}(serializers.Serializer):`);
  if (anchor === -1) throw new Error(`Serializer-и «${name}» ёфт нашуд.`);
  const next = source.indexOf("\nclass ", anchor + 1);
  const body = source.slice(anchor, next === -1 ? source.length : next);
  return body
    .split("\n")
    .map((line) => /^ {4}([a-z_][a-z0-9_]*) = /.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => match[1] ?? "");
}

/**
 * Мазмуни `CARD_FIELDS: tuple[str, ...] = ( … )`-и Python.
 *
 * Маҳз ҳамин рӯйхат маҷмӯи калидҳои корти оммавиро муайян мекунад — serializer
 * танҳо навъи ҳар калидро тасвир мекунад.
 */
function pythonTuple(source: string, name: string): string[] {
  const anchor = source.indexOf(`${name}: tuple[str, ...] = (`);
  if (anchor === -1) throw new Error(`«${name}» дар манбаи Python ёфт нашуд.`);
  const open = source.indexOf("(", anchor);
  const close = source.indexOf(")", open);
  if (close === -1) throw new Error(`Қавси «${name}» хонда нашуд.`);
  return Array.from(source.slice(open + 1, close).matchAll(/"([a-z_][a-z0-9_]*)"/g)).map(
    (match) => match[1] ?? "",
  );
}

/** Номи майдонҳо аз бадани TypeScript (шарҳҳо ва қавсҳо сарфи назар мешаванд). */
function fieldNames(body: string): string[] {
  return body
    .split("\n")
    .map((line) => /^\s*([a-z_][a-z0-9_]*)\??:/i.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => match[1] ?? "");
}

/** Номи майдонҳои як `type X = { … }`. */
function typeKeys(source: string, name: string): string[] {
  const anchor = source.indexOf(`type ${name} = {`);
  if (anchor === -1) throw new Error(`Типи «${name}» ёфт нашуд.`);
  const open = source.indexOf("{", anchor);
  const close = source.indexOf("};", open);
  if (close === -1) throw new Error(`Бадани типи «${name}» хонда нашуд.`);
  return fieldNames(source.slice(open + 1, close));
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

// --- Шакли ҶАВОБ: сарчашмаи ҳақиқат BACKEND аст ------------------------------
//
// Ин блок ба `lib/apartmentQuery.ts` дахл надорад — он ТАНҲО ҳолати URL-ро
// месозад. Ин ҷо худи қарордоди ҷавоб санҷида мешавад, ки бо `export *` ба
// тамоми monorepo мебарояд.

describe("packages/types/src/public-apartments.ts mirrors the backend serializers", () => {
  it("self-check: манбаъҳои Python воқеан хонда ва таҳлил шуданд", () => {
    expect(serializersSource.length).toBeGreaterThan(1000);
    expect(catalogSource.length).toBeGreaterThan(1000);
    // Агар таҳлил хомӯшона рӯйхати холӣ медод, ҳамаи муқоисаҳои поён «мегузаштанд».
    expect(pythonTuple(catalogSource, "CARD_FIELDS").length).toBeGreaterThan(30);
    expect(
      serializerFields(serializersSource, "PublicApartmentFiltersSerializer").length,
    ).toBeGreaterThan(10);
  });

  it("корти каталог АЙНАН CARD_FIELDS-и backend аст", () => {
    expect(interfaceKeys(publicApartments, "ApartmentCatalogItem").sort()).toEqual(
      pythonTuple(catalogSource, "CARD_FIELDS").sort(),
    );
  });

  it("корт бо serializer-и худ низ як ба як мувофиқ аст", () => {
    expect(interfaceKeys(publicApartments, "ApartmentCatalogItem").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentCatalogCardSerializer").sort(),
    );
  });

  it("волид, ошёна ва феатураи корт шакли serializer-ро доранд", () => {
    expect(interfaceKeys(publicApartments, "ApartmentParentRef").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentParentSerializer").sort(),
    );
    expect(interfaceKeys(publicApartments, "ApartmentFloorRef").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentFloorSerializer").sort(),
    );
    expect(interfaceKeys(publicApartments, "ApartmentFeatureRef").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentFeatureSerializer").sort(),
    );
  });

  it("`response.filters` эхои филтрҳои ТАТБИҚШУДА аст, на ҳолати URL", () => {
    expect(interfaceKeys(publicApartments, "ApartmentAppliedFilters").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentFiltersSerializer").sort(),
    );
    // Ва маҳз ҳамин навъ дар ҷавоб истифода мешавад — на `ApartmentFilterState`,
    // ки шакли ДИГАР дорад (`rooms: number[]`, `project: string[]`).
    const response = publicApartments.slice(
      publicApartments.indexOf("interface ApartmentCatalogResponse {"),
    );
    const body = response.slice(0, response.indexOf("\n}"));
    expect(body).toContain("filters: ApartmentAppliedFilters;");
    expect(body).not.toContain("filters: ApartmentFilterState;");
  });

  it("метадодаи филтрҳо шакли serializer-и filter-options-ро дорад", () => {
    expect(interfaceKeys(publicApartments, "ApartmentFilterOptions").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentFilterOptionsSerializer").sort(),
    );
    expect(interfaceKeys(publicApartments, "ApartmentPriceBounds").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentPriceBoundsSerializer").sort(),
    );
    expect(interfaceKeys(publicApartments, "ApartmentAreaBounds").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentAreaBoundsSerializer").sort(),
    );
    expect(interfaceKeys(publicApartments, "ApartmentProjectOption").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentProjectOptionSerializer").sort(),
    );
    expect(interfaceKeys(publicApartments, "ApartmentBuildingOption").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentBuildingOptionSerializer").sort(),
    );
    expect(interfaceKeys(publicApartments, "ApartmentFloorOption").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentFloorOptionSerializer").sort(),
    );
    expect(interfaceKeys(publicApartments, "ApartmentUnitTypeOption").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentUnitTypeOptionSerializer").sort(),
    );
    expect(interfaceKeys(publicApartments, "ApartmentFeatureOption").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentFeatureOptionSerializer").sort(),
    );
    expect(interfaceKeys(publicApartments, "ApartmentValueOption").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentOptionSerializer").sort(),
    );
    expect(interfaceKeys(publicApartments, "ApartmentNumberOption").sort()).toEqual(
      serializerFields(serializersSource, "PublicApartmentNumberOptionSerializer").sort(),
    );
  });

  it("майдони ихтироъшуда дигар вуҷуд надорад", () => {
    // Ҳар яке аз инҳо дар версияи кӯҳна эълон шуда буд ва ҳеҷ гоҳ аз API
    // намеомад. Рӯйхат ошкоро аст, то бозгашти хомӯшона ғайриимкон бошад.
    const declared = new Set([
      ...interfaceKeys(publicApartments, "ApartmentCatalogItem"),
      ...interfaceKeys(publicApartments, "ApartmentParentRef"),
      ...interfaceKeys(publicApartments, "ApartmentFeatureRef"),
      ...interfaceKeys(publicApartments, "ApartmentFilterOptions"),
    ]);
    const invented = [
      "public_slug",
      "unit_number",
      "floor_number",
      "unit_type_title",
      "unit_type_code",
      "unit_type_category",
      "requires_currency",
      "prices",
      "currencies",
    ];
    expect(invented.filter((field) => declared.has(field))).toEqual([]);
  });
});

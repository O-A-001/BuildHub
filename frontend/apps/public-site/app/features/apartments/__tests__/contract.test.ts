// ТЕСТИ ҚАРОРДОД байни frontend ва backend.
//
// ЧАРО ИН ТЕСТ ВУҶУД ДОРАД (сабаби воқеӣ, на ороишӣ):
//
// Каталоги квартираҳо дар браузер ТАМОМАН render намешуд, ва 48 аз 52
// сенарияи E2E маҳз аз ҳамин афтоданд — ҳол он ки ҳам тестҳои component ва ҳам
// 253 тести backend САБЗ буданд. Сабаб: ҳар тараф фикстураи ШАКЛИ ХУДРО
// истифода мебурд ва қарордоди байни онҳоро ҳеҷ тест намесанҷид. Frontend
// `public_slug`/`unit_number`/`floor: number`/`feature_labels`-ро интизор буд,
// backend бошад `slug`/`number`/`floor: {…}`/`features: [{…}]` медод.
//
// Ин ҷо маҷмӯи калидҳо БАРОБАР санҷида мешавад (на `subset`): ҳам майдони
// партофташуда ва ҳам майдони нави эълоннашуда тестро сурх мекунанд.
//
// МАНБАИ РАҚАМҲО: `apps/properties/public_catalog.py::CARD_FIELDS` ва
// serializer-ҳои `apps/properties/public_serializers.py`, ки бо ҷавоби воқеии
// `GET /api/public/v1/apartments/` тасдиқ шудаанд.

import { describe, expect, it } from "vitest";

import { makeApartment, makeAppliedFilters, makeCatalogResponse, makeFilterOptions } from "./_fixtures";

/**
 * `public_catalog.CARD_FIELDS` + ду майдони барчасп.
 *
 * `finishing_label` ва `orientation_label` илова шудаанд, зеро backend барои
 * `finishing`/`orientation` танҳо коди ХОМ медиҳад, ки қоидаи «ҳеҷ enum-и хом
 * дар UI»-ро мешиканад.
 */
const CARD_FIELDS = [
  "public_id",
  "slug",
  "title",
  "short_description",
  "number",
  "status",
  "price",
  "price_per_m2",
  "currency",
  "price_display",
  "rooms",
  "bedrooms",
  "bathrooms",
  "balconies",
  "total_area",
  "living_area",
  "kitchen_area",
  "ceiling_height",
  "floor",
  "project",
  "building",
  "unit_type",
  "category",
  "finishing",
  "finishing_label",
  "orientation",
  "orientation_label",
  "view_type",
  "is_furnished",
  "is_corner",
  "is_duplex",
  "is_accessible",
  "is_featured",
  "available_from",
  "features",
  "image",
  "image_alt",
  "floor_plan",
  "detail_path",
] as const;

/** `PublicApartmentFiltersSerializer` — филтрҳои ТАТБИҚШУДА. */
const APPLIED_FILTER_FIELDS = [
  "search",
  "project",
  "building",
  "floor",
  "unit_type",
  "rooms",
  "bedrooms",
  "min_area",
  "max_area",
  "min_price",
  "max_price",
  "currency",
  "status",
  "finishing",
  "orientation",
  "features",
  "available_from",
] as const;

/** `PublicApartmentFilterOptionsSerializer` — ВАРИАНТҲОИ филтр. */
const FILTER_OPTION_FIELDS = [
  "projects",
  "buildings",
  "floors",
  "unit_types",
  "rooms",
  "bedrooms",
  "statuses",
  "finishing",
  "orientations",
  "view_types",
  "features",
  "price",
  "area",
  "sorts",
  "page_sizes",
  "views",
  "total",
] as const;

const CATALOG_RESPONSE_FIELDS = [
  "count",
  "page",
  "page_size",
  "total_pages",
  "next",
  "previous",
  "filters",
  "sort",
  "view",
  "results",
] as const;

function keysOf(value: object): string[] {
  return Object.keys(value).sort();
}

function sorted(values: readonly string[]): string[] {
  return [...values].sort();
}

describe("қарордоди корти каталог", () => {
  it("маҷмӯи калидҳо АЙНАН ба CARD_FIELDS-и backend баробар аст", () => {
    expect(keysOf(makeApartment())).toEqual(sorted(CARD_FIELDS));
  });

  it("майдонҳои ҳатмӣ навъи дурустро доранд", () => {
    const item = makeApartment();

    // Идентификаторҳо ва матн.
    expect(typeof item.public_id).toBe("string");
    expect(typeof item.slug).toBe("string");
    expect(typeof item.title).toBe("string");
    expect(typeof item.short_description).toBe("string");
    expect(typeof item.image_alt).toBe("string");
    // `detail_path` ҲАМЕША ҳаст — backend онро бе шарт месозад.
    expect(typeof item.detail_path).toBe("string");

    // Ададҳои ҳисоб — ҲЕҶ ГОҲ `null` (backend `IntegerField`-и ғайри-null).
    expect(typeof item.rooms).toBe("number");
    expect(typeof item.bedrooms).toBe("number");
    expect(typeof item.bathrooms).toBe("number");
    expect(typeof item.balconies).toBe("number");

    // Парчамҳо.
    for (const flag of [
      item.is_furnished,
      item.is_corner,
      item.is_duplex,
      item.is_accessible,
      item.is_featured,
    ]) {
      expect(typeof flag).toBe("boolean");
    }

    // Enum-ҳои хом ҲАМЕША сатранд (метавонанд холӣ бошанд, вале на `null`).
    expect(typeof item.finishing).toBe("string");
    expect(typeof item.orientation).toBe("string");
    expect(typeof item.view_type).toBe("string");
    expect(typeof item.unit_type).toBe("string");
    expect(typeof item.category).toBe("string");
  });

  it("қиматҳои пулӣ ва масоҳат САТРИ Decimal мебошанд, на float", () => {
    const item = makeApartment();
    for (const value of [
      item.price,
      item.price_per_m2,
      item.total_area,
      item.living_area,
      item.kitchen_area,
      item.ceiling_height,
    ]) {
      expect(typeof value).toBe("string");
      expect(value).toMatch(/^\d+\.\d{2}$/);
    }
  });

  it("`floor` ОБЪЕКТ аст, на рақам (вагарна React child-и объект)", () => {
    const floor = makeApartment().floor;
    expect(floor).not.toBeNull();
    expect(keysOf(floor!)).toEqual(["identifier", "label", "number"]);
    expect(typeof floor!.identifier).toBe("string");
    expect(typeof floor!.label).toBe("string");
    expect(typeof floor!.number).toBe("number");
  });

  it("`project`/`building` ТАНҲО `slug`+`title` доранд (ҳеҷ `detail_path`)", () => {
    const item = makeApartment();
    expect(keysOf(item.project!)).toEqual(["slug", "title"]);
    expect(keysOf(item.building!)).toEqual(["slug", "title"]);
  });

  it("`features` РӮЙХАТИ ОБЪЕКТ аст, на ду массиви параллел", () => {
    const features = makeApartment().features;
    expect(Array.isArray(features)).toBe(true);
    expect(features.length).toBeGreaterThan(0);
    for (const feature of features) {
      expect(keysOf(feature)).toEqual(["code", "name", "value_type", "value"].sort());
      expect(typeof feature.code).toBe("string");
      expect(typeof feature.name).toBe("string");
      expect(typeof feature.value_type).toBe("string");
      expect(typeof feature.value).toBe("string");
    }
  });

  it("майдонҳои шакли КӮҲНА тамоман вуҷуд надоранд", () => {
    // Ҳар яке аз инҳо як бор саҳифаро дар браузер шикаста буд.
    const item = makeApartment() as unknown as Record<string, unknown>;
    for (const removed of [
      "public_slug",
      "unit_number",
      "floor_label",
      "feature_labels",
    ]) {
      expect(item).not.toHaveProperty(removed);
    }
  });
});

describe("қарордоди ҷавоби каталог", () => {
  it("маҷмӯи калидҳои ҷавоб баробар аст", () => {
    expect(keysOf(makeCatalogResponse())).toEqual(sorted(CATALOG_RESPONSE_FIELDS));
  });

  it("`filters` филтрҳои ТАТБИҚШУДА мебошанд, на вариантҳо", () => {
    const filters = makeCatalogResponse().filters;
    expect(keysOf(filters)).toEqual(sorted(APPLIED_FILTER_FIELDS));

    // Санҷиши ҳалкунанда: блоки `filters` НАБОЯД калидҳои МАХСУСИ метадодаро
    // дошта бошад. Маҳз ҳамин омехтагӣ `options.area.min` -> TypeError медод.
    //
    // Чор ном (`rooms`, `bedrooms`, `finishing`, `features`) дар ҳар ду шакл
    // ҲАСТАНД, вале маънои ГУНОГУН доранд, бинобар ин онҳо аз ин рӯйхат хориҷ
    // шуда, поёнтар аз рӯи НАВЪ санҷида мешаванд.
    const sharedNames = new Set<string>(["rooms", "bedrooms", "finishing", "features"]);
    for (const optionKey of FILTER_OPTION_FIELDS) {
      if (sharedNames.has(optionKey)) continue;
      expect(filters, `filters набояд «${optionKey}»-и метадодаро дошта бошад`).not.toHaveProperty(
        optionKey,
      );
    }
  });

  it("номҳои муштарак дар ду шакл навъи ГУНОГУН доранд", () => {
    const filters = makeCatalogResponse().filters;
    const options = makeFilterOptions();

    // Дар филтрҳои татбиқшуда — рӯйхати САТРҲОи хом («2», «4+»).
    // Дар метадода — рӯйхати ОБЪЕКТҲО бо шумора.
    expect(filters.rooms).toEqual([]);
    expect(options.rooms[0]).toEqual({ value: 1, count: 6 });
    expect(typeof options.rooms[0]!.value).toBe("number");

    expect(filters.finishing).toEqual([]);
    expect(options.finishing[0]).toHaveProperty("count");

    expect(filters.features).toEqual([]);
    expect(options.features[0]).toHaveProperty("name");
  });

  it("филтрҳои татбиқшуда навъи дурустро доранд", () => {
    const filters = makeAppliedFilters();
    for (const list of [
      filters.unit_type,
      filters.rooms,
      filters.bedrooms,
      filters.status,
      filters.finishing,
      filters.orientation,
      filters.features,
    ]) {
      expect(Array.isArray(list)).toBe(true);
    }
    // Ҳудудҳо `null` мешаванд, на сатри холӣ.
    expect(filters.min_price).toBeNull();
    expect(filters.available_from).toBeNull();
    // Матнҳо сатри холӣ мешаванд, на `null`.
    expect(filters.search).toBe("");
    expect(filters.currency).toBe("");
  });
});

describe("қарордоди метадодаи филтрҳо", () => {
  it("маҷмӯи калидҳо баробар аст", () => {
    expect(keysOf(makeFilterOptions())).toEqual(sorted(FILTER_OPTION_FIELDS));
  });

  it("калиди ороиш `finishing` аст (танҳо), на `finishings`", () => {
    const options = makeFilterOptions() as unknown as Record<string, unknown>;
    expect(options).toHaveProperty("finishing");
    expect(options).not.toHaveProperty("finishings");
  });

  it("валютаҳо дар блоки `price` ҷойгиранд, на дар майдони решагӣ", () => {
    const options = makeFilterOptions();
    expect(keysOf(options.price)).toEqual(
      ["min", "max", "currencies", "currency_required"].sort(),
    );
    expect(Array.isArray(options.price.currencies)).toBe(true);
    expect(options as unknown as Record<string, unknown>).not.toHaveProperty("currencies");
  });

  it("`buildings`/`floors` ҲАМВОРанд ва истиноди бозгашт доранд", () => {
    const options = makeFilterOptions();
    for (const building of options.buildings) {
      expect(keysOf(building)).toEqual(["count", "project", "slug", "title"]);
    }
    for (const floor of options.floors) {
      expect(keysOf(floor)).toEqual(["building", "count", "identifier", "label", "number"]);
      expect(typeof floor.number).toBe("number");
    }
    // Шакли КӮҲНА лона буд (`project.buildings[].floors[]`) — ҳоло не.
    expect(options.projects[0]).not.toHaveProperty("buildings");
  });

  it("`rooms`/`bedrooms` қимати АДАДӢ доранд", () => {
    for (const row of [...makeFilterOptions().rooms, ...makeFilterOptions().bedrooms]) {
      expect(keysOf(row)).toEqual(["count", "value"]);
      expect(typeof row.value).toBe("number");
    }
  });

  it("`statuses`/`finishing`/`orientations` БЕ барчасп меоянд", () => {
    const options = makeFilterOptions();
    for (const row of [...options.statuses, ...options.finishing, ...options.orientations]) {
      expect(keysOf(row)).toEqual(["count", "value"]);
      expect(row).not.toHaveProperty("label");
    }
  });

  it("`unit_types`/`features` бо `code`+`name` меоянд, на бо `value`+`label`", () => {
    const options = makeFilterOptions();
    for (const row of options.unit_types) {
      expect(keysOf(row)).toEqual(["category", "code", "count", "name"]);
    }
    for (const row of options.features) {
      expect(keysOf(row)).toEqual(["code", "count", "name", "value_type"]);
    }
  });
});

// JSON-LD-и каталог (§53).
//
// Ин тестҳо на «шакли зебо»-ро, балки ВАЪДАҲОИ бехатариро месанҷанд: нархи
// пинҳон ошкор нашавад, воҳиди банд/фурӯхта ҳамчун дастрас нишон дода
// нашавад, саҳифаи noindex маълумоти сохторӣ надиҳад ва ҳеҷ сатр блоки
// `<script>`-ро набандад.

import { describe, expect, it } from "vitest";

import {
  APARTMENT_AVAILABILITY,
  APARTMENT_JSON_LD_MAX_ITEMS,
  buildApartmentCatalogJsonLd,
  serializeJsonLd,
  type ApartmentJsonLdOptions,
} from "../jsonLd";
import type { ApartmentCatalogItem, ApartmentStatus } from "../types";
import { APARTMENT_STATUSES } from "../types";

import { makeApartment } from "./_fixtures";

const BASE = "https://demo.example";

function options(
  overrides: Partial<ApartmentJsonLdOptions> = {},
): ApartmentJsonLdOptions {
  return {
    locale: "tg",
    siteBase: BASE,
    homeUrl: `${BASE}/tg`,
    canonical: `${BASE}/tg/apartments`,
    organizationName: "Ширкати Навруз",
    organizationLogo: "https://cdn.example/logo.svg",
    siteName: "Навруз Девелопмент",
    pageTitle: "Хонаҳо",
    pageDescription: "Каталоги хонаҳо",
    items: [makeApartment()],
    indexable: true,
    detailEnabled: false,
    ...overrides,
  };
}

/** Гиреҳи graph бо навъи додашуда. */
function node(graph: Record<string, unknown> | null, type: string): Record<string, unknown> {
  const nodes = (graph?.["@graph"] ?? []) as Record<string, unknown>[];
  const found = nodes.find((entry) => {
    const value = entry["@type"];
    return Array.isArray(value) ? value.includes(type) : value === type;
  });
  if (!found) throw new Error(`гиреҳи ${type} ёфт нашуд`);
  return found;
}

/** Элементҳои `ItemList`. */
function listItems(graph: Record<string, unknown> | null): Record<string, unknown>[] {
  return (node(graph, "ItemList").itemListElement ?? []) as Record<string, unknown>[];
}

/** Худи гиреҳи хона аз элементи рӯйхат. */
function apartmentNode(graph: Record<string, unknown> | null, index = 0): Record<string, unknown> {
  return listItems(graph)[index]!.item as Record<string, unknown>;
}

describe("buildApartmentCatalogJsonLd — сохтори умумӣ", () => {
  it("graph-и пурраи CollectionPage + ItemList + breadcrumb месозад", () => {
    const graph = buildApartmentCatalogJsonLd(options());

    expect(graph?.["@context"]).toBe("https://schema.org");
    const page = node(graph, "CollectionPage");
    expect(page["@id"]).toBe(`${BASE}/tg/apartments`);
    expect(page.url).toBe(`${BASE}/tg/apartments`);
    expect(page.name).toBe("Хонаҳо");
    expect(page.description).toBe("Каталоги хонаҳо");
    expect(page.inLanguage).toBe("tg");
    expect(page.mainEntity).toEqual({ "@id": `${BASE}/tg/apartments#apartments` });
    expect(page.publisher).toEqual({ "@id": `${BASE}/#organization` });

    const list = node(graph, "ItemList");
    expect(list["@id"]).toBe(`${BASE}/tg/apartments#apartments`);
    expect(list.numberOfItems).toBe(1);

    const crumbs = node(graph, "BreadcrumbList").itemListElement as Record<string, unknown>[];
    expect(crumbs.map((crumb) => crumb.name)).toEqual(["Навруз Девелопмент", "Хонаҳо"]);
    expect(crumbs.map((crumb) => crumb.item)).toEqual([
      `${BASE}/tg`,
      `${BASE}/tg/apartments`,
    ]);
  });

  it("гиреҳи Organization бо логотип ва URL-и хона", () => {
    const organization = node(buildApartmentCatalogJsonLd(options()), "Organization");
    expect(organization["@id"]).toBe(`${BASE}/#organization`);
    expect(organization.name).toBe("Ширкати Навруз");
    expect(organization.url).toBe(`${BASE}/tg`);
    expect(organization.logo).toBe("https://cdn.example/logo.svg");
  });

  it("логотипи набуда майдони холӣ намесозад", () => {
    const organization = node(
      buildApartmentCatalogJsonLd(options({ organizationLogo: null })),
      "Organization",
    );
    expect("logo" in organization).toBe(false);
  });

  it("тартиби элементҳо ҳамон тартиби каталог аст", () => {
    const graph = buildApartmentCatalogJsonLd(
      options({
        items: [
          makeApartment({ title: "Якум" }),
          makeApartment({ title: "Дуюм" }),
          makeApartment({ title: "Сеюм" }),
        ],
      }),
    );
    expect(listItems(graph).map((entry) => entry.position)).toEqual([1, 2, 3]);
    expect(listItems(graph).map((entry) => (entry.item as { name: string }).name)).toEqual([
      "Якум",
      "Дуюм",
      "Сеюм",
    ]);
  });

  it("рӯйхат бо ҳадди аксар маҳдуд мешавад", () => {
    const items = Array.from({ length: APARTMENT_JSON_LD_MAX_ITEMS + 7 }, (_, index) =>
      makeApartment({ title: `Хона ${index}` }),
    );
    const graph = buildApartmentCatalogJsonLd(options({ items }));
    expect(listItems(graph)).toHaveLength(APARTMENT_JSON_LD_MAX_ITEMS);
    expect(node(graph, "ItemList").numberOfItems).toBe(APARTMENT_JSON_LD_MAX_ITEMS);
  });
});

describe("buildApartmentCatalogJsonLd — ҳолати noindex", () => {
  it("саҳифаи ғайрииндексшаванда ҳеҷ JSON-LD намегирад", () => {
    expect(buildApartmentCatalogJsonLd(options({ indexable: false }))).toBeNull();
  });

  it("набудани маълумот (хатои дархост) ҳеҷ JSON-LD намедиҳад", () => {
    expect(buildApartmentCatalogJsonLd(options({ items: null }))).toBeNull();
  });
});

describe("buildApartmentCatalogJsonLd — саҳифаи холӣ", () => {
  it("рӯйхати холӣ маълумоти сохта намесозад", () => {
    const graph = buildApartmentCatalogJsonLd(options({ items: [] }));
    expect(graph).not.toBeNull();
    expect(node(graph, "ItemList").numberOfItems).toBe(0);
    expect(listItems(graph)).toEqual([]);
    // Саҳифа ҳанӯз саҳифаи каталог аст — CollectionPage мемонад.
    expect(node(graph, "CollectionPage").url).toBe(`${BASE}/tg/apartments`);
  });
});

describe("buildApartmentCatalogJsonLd — нарх", () => {
  it("нархи оммавӣ offer-и дурустро медиҳад", () => {
    const graph = buildApartmentCatalogJsonLd(
      options({ items: [makeApartment({ price: "480000.00", currency: "tjs" })] }),
    );
    expect(apartmentNode(graph).offers).toEqual({
      "@type": "Offer",
      price: "480000.00",
      priceCurrency: "TJS",
      availability: "https://schema.org/InStock",
    });
  });

  it("нарх ҳамчун САТР меравад, на float", () => {
    const graph = buildApartmentCatalogJsonLd(
      options({ items: [makeApartment({ price: "1200000.50" })] }),
    );
    const offer = apartmentNode(graph).offers as Record<string, unknown>;
    expect(typeof offer.price).toBe("string");
    expect(serializeJsonLd(graph)).toContain('"price":"1200000.50"');
  });

  it("нархи ПИНҲОН ҳеҷ offer намедиҳад", () => {
    const graph = buildApartmentCatalogJsonLd(
      options({
        items: [
          makeApartment({ price: null, price_display: "public.apartments.price.hidden" }),
        ],
      }),
    );
    const node = apartmentNode(graph);
    expect("offers" in node).toBe(false);
    // Ва ҳеҷ нишонае аз калиди пинҳонӣ ба graph намеравад.
    expect(serializeJsonLd(graph)).not.toContain("price.hidden");
  });

  it("нархи манфӣ ё сифр offer намесозад", () => {
    for (const price of ["-1", "0", "0.00"]) {
      const graph = buildApartmentCatalogJsonLd(
        options({ items: [makeApartment({ price })] }),
      );
      expect("offers" in apartmentNode(graph)).toBe(false);
    }
  });

  it("нархи нодурусти сатрӣ offer намесозад", () => {
    for (const price of ["", "  ", "abc", "1,5", "1e5", "NaN"]) {
      const graph = buildApartmentCatalogJsonLd(
        options({ items: [makeApartment({ price })] }),
      );
      expect("offers" in apartmentNode(graph)).toBe(false);
    }
  });

  it("бе валютаи дуруст offer сохта намешавад", () => {
    for (const currency of ["", "T", "TJSX", "сомонӣ"]) {
      const graph = buildApartmentCatalogJsonLd(
        options({ items: [makeApartment({ currency })] }),
      );
      expect("offers" in apartmentNode(graph)).toBe(false);
    }
  });
});

describe("buildApartmentCatalogJsonLd — дастрасӣ", () => {
  it("ҳар ҳолати каталог mapping-и муайян дорад", () => {
    expect(Object.keys(APARTMENT_AVAILABILITY).sort()).toEqual([...APARTMENT_STATUSES].sort());
  });

  it("танҳо `available` ба InStock меафтад", () => {
    for (const status of APARTMENT_STATUSES) {
      const graph = buildApartmentCatalogJsonLd(
        options({ items: [makeApartment({ status })] }),
      );
      const offer = apartmentNode(graph).offers as Record<string, unknown>;
      expect(offer.availability).toBe(APARTMENT_AVAILABILITY[status]);
      expect(offer.availability === "https://schema.org/InStock").toBe(status === "available");
    }
  });

  it("воҳиди фурӯхташуда SoldOut, банд ва дастнорас OutOfStock мегиранд", () => {
    expect(APARTMENT_AVAILABILITY.sold).toBe("https://schema.org/SoldOut");
    expect(APARTMENT_AVAILABILITY.reserved).toBe("https://schema.org/OutOfStock");
    expect(APARTMENT_AVAILABILITY.not_available).toBe("https://schema.org/OutOfStock");
  });

  it("ҳолати номаълум ҳеҷ гоҳ InStock намегирад", () => {
    const broken = makeApartment({ status: "totally_unknown" as ApartmentStatus });
    const graph = buildApartmentCatalogJsonLd(options({ items: [broken] }));
    const offer = apartmentNode(graph).offers as Record<string, unknown>;
    expect(offer.availability).toBe("https://schema.org/OutOfStock");
  });
});

describe("buildApartmentCatalogJsonLd — майдонҳои хона", () => {
  it("майдонҳои физикӣ аз маълумоти воқеӣ пур мешаванд", () => {
    const node = apartmentNode(buildApartmentCatalogJsonLd(options()));
    expect(node["@type"]).toEqual(["Apartment", "Product"]);
    expect(node.name).toBe("Хонаи 2-хонагӣ");
    expect(node.numberOfRooms).toBe(2);
    expect(node.numberOfBedrooms).toBe(1);
    expect(node.numberOfBathroomsTotal).toBe(1);
    expect(node.floorSize).toEqual({
      "@type": "QuantitativeValue",
      value: "64.50",
      unitCode: "MTK",
    });
    expect(node.floorLevel).toBe("3");
    expect(node.image).toBe("https://cdn.example/apt-0001.jpg");
    expect(node.containedInPlace).toEqual({
      "@type": "Place",
      name: "Бинои А",
      url: `${BASE}/tg/projects/navruz/buildings/tower-a`,
    });
  });

  it("майдонҳои пинҳон (null) умуман намебароянд", () => {
    // Шакли backend: `number` (на `unit_number`), ададҳо `0` (на `null`) ва
    // `floor` ОБЪЕКТ (на рақам + барчаспи ҷудогона).
    const hidden = makeApartment({
      number: null,
      rooms: 0,
      bedrooms: 0,
      bathrooms: 0,
      floor: null,
      total_area: null,
      image: null,
      building: null,
    });
    const node = apartmentNode(buildApartmentCatalogJsonLd(options({ items: [hidden] })));
    for (const key of [
      "numberOfRooms",
      "numberOfBedrooms",
      "numberOfBathroomsTotal",
      "floorSize",
      "floorLevel",
      "image",
      "containedInPlace",
    ]) {
      expect(key in node).toBe(false);
    }
  });

  it("идентификатори дохилӣ ба JSON-LD намебарояд", () => {
    const serialized = serializeJsonLd(
      buildApartmentCatalogJsonLd(
        // Расм партофта мешавад, то мувофиқати тасодуфии URL-и медиа
        // натиҷаро пинҳон накунад.
        options({ items: [makeApartment({ image: null, public_id: "unit-42-internal" })] }),
      ),
    );
    expect(serialized).not.toContain("unit-42-internal");
    expect(serialized).not.toContain("public_id");
    expect(serialized).not.toContain("public_slug");
  });

  it("масоҳати нодуруст floorSize намесозад", () => {
    for (const area of ["0", "-12.5", "чор", ""]) {
      const graph = buildApartmentCatalogJsonLd(
        options({ items: [makeApartment({ total_area: area })] }),
      );
      expect("floorSize" in apartmentNode(graph)).toBe(false);
    }
  });

  it("ошёнаи 0 (партер) сарфи назар намешавад", () => {
    const graph = buildApartmentCatalogJsonLd(
      options({
        items: [makeApartment({ floor: { identifier: "floor-0", label: "Партер", number: 0 } })],
      }),
    );
    // `floorLevel` аз РАҚАМи ошёна сохта мешавад, на аз барчаспи матнӣ.
    expect(apartmentNode(graph).floorLevel).toBe("0");
  });

  it("расми ғайримутлақ партофта мешавад", () => {
    for (const image of ["/media/apt.jpg", "javascript:alert(1)", "apt.jpg"]) {
      const graph = buildApartmentCatalogJsonLd(
        options({ items: [makeApartment({ image })] }),
      );
      expect("image" in apartmentNode(graph)).toBe(false);
    }
  });
});

describe("buildApartmentCatalogJsonLd — роҳи тафсилот", () => {
  it("то Phase 4.6 ҳеҷ URL-и тафсилот дода намешавад", () => {
    const graph = buildApartmentCatalogJsonLd(options({ detailEnabled: false }));
    const node = apartmentNode(graph);
    expect("url" in node).toBe(false);
    expect("url" in (node.offers as Record<string, unknown>)).toBe(false);
    expect(serializeJsonLd(graph)).not.toContain("/tg/apartments/navruz-a-101");
  });

  it("баъди фаъол шудани route URL-и мутлақ пайдо мешавад", () => {
    const graph = buildApartmentCatalogJsonLd(options({ detailEnabled: true }));
    const node = apartmentNode(graph);
    expect(node.url).toBe(`${BASE}/tg/apartments/navruz-a-101`);
    expect((node.offers as Record<string, unknown>).url).toBe(
      `${BASE}/tg/apartments/navruz-a-101`,
    );
  });

  it("роҳи нодурусти тафсилот URL намесозад", () => {
    const graph = buildApartmentCatalogJsonLd(
      options({
        detailEnabled: true,
        items: [makeApartment({ detail_path: "https://evil.example/x" })],
      }),
    );
    expect("url" in apartmentNode(graph)).toBe(false);
  });
});

describe("serializeJsonLd", () => {
  it("блоки script-ро бастан имконнопазир аст", () => {
    const dangerous: ApartmentCatalogItem = makeApartment({
      title: '</script><script>alert("xss")</script>',
    });
    const serialized = serializeJsonLd(
      buildApartmentCatalogJsonLd(options({ items: [dangerous] })),
    );
    expect(serialized).not.toContain("</script>");
    expect(serialized).not.toContain("<script");
    // `<` ба escape мегузарад — HTML-parser блокро дигар намебандад.
    expect(serialized).toContain("\\u003c/script>");
  });

  it("ҳар аломати `<` escape мешавад", () => {
    expect(serializeJsonLd({ a: "1 < 2 <b>" })).toBe('{"a":"1 \\u003c 2 \\u003cb>"}');
  });

  it("натиҷа JSON-и дуруст мемонад", () => {
    const graph = buildApartmentCatalogJsonLd(
      options({ items: [makeApartment({ title: '«Хона» <A> & "B"' })] }),
    );
    const parsed = JSON.parse(serializeJsonLd(graph));
    expect(parsed["@graph"][3].itemListElement[0].item.name).toBe('«Хона» <A> & "B"');
  });

  it("қимати null-ро низ бехатар сериализатсия мекунад", () => {
    expect(serializeJsonLd(null)).toBe("null");
    expect(serializeJsonLd(undefined)).toBe("null");
  });
});

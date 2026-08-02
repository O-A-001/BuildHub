// Санҷиши таҳлил ва сериализатсияи ҳолати каталоги квартираҳо.
//
// Се гурӯҳи кафолат санҷида мешавад:
//   1. САНИТИЗАТСИЯ — ҳар қимати нодуруст (`rooms=abc`, `min_price=-5`,
//      `page=0`, `page_size=999`, `sort` бо матни хатарнок) партофта мешавад
//      ва ҳеҷ гоҳ ба backend намеравад.
//   2. ДЕТЕРМИНИЗМ — калидҳо алифбоӣ, массивҳо сорт ва бе такрор, қимати
//      пешфарз дар URL нест. Ҳамон филтр ҳамеша ҳамон як сатр аст.
//   3. ROUND-TRIP — `serialize(parse(x))` идемпотент аст.

import { describe, expect, it } from "vitest";

import {
  APARTMENT_PAGE_SIZES,
  APARTMENT_QUERY_KEYS,
  APARTMENT_SORTS,
  DEFAULT_APARTMENT_PAGE_SIZE,
  apartmentApiQuery,
  hasActiveApartmentFilters,
  parse,
  parseApartmentQuery,
  parseApartmentQueryWithDiagnostics,
  serialize,
  serializeApartmentQuery,
  type ApartmentQuery,
} from "../apartmentQuery";

describe("parseApartmentQuery — шаклҳои вуруд", () => {
  it("accepts a raw query string with or without the leading question mark", () => {
    expect(parseApartmentQuery("rooms=2&status=available")).toEqual({
      rooms: [2],
      status: ["available"],
    });
    expect(parseApartmentQuery("?rooms=2&status=available")).toEqual({
      rooms: [2],
      status: ["available"],
    });
  });

  it("accepts URLSearchParams", () => {
    const params = new URLSearchParams();
    params.append("rooms", "3");
    params.append("rooms", "1");
    expect(parseApartmentQuery(params)).toEqual({ rooms: [1, 3] });
  });

  it("accepts the Next server searchParams record, including repeated keys", () => {
    expect(
      parseApartmentQuery({
        rooms: ["3", "1"],
        status: "sold",
        missing: undefined,
        empty: null,
      }),
    ).toEqual({ rooms: [1, 3], status: ["sold"] });
  });

  it("treats repeated params and comma lists identically", () => {
    expect(parseApartmentQuery("rooms=1&rooms=2")).toEqual(parseApartmentQuery("rooms=1,2"));
    expect(parseApartmentQuery("status=sold&status=available")).toEqual(
      parseApartmentQuery("status=available,sold"),
    );
  });

  it("returns an empty query for empty input", () => {
    expect(parseApartmentQuery("")).toEqual({});
    expect(parseApartmentQuery({})).toEqual({});
    expect(parseApartmentQuery(new URLSearchParams())).toEqual({});
  });
});

describe("parseApartmentQuery — санитизатсия", () => {
  it("drops a non-numeric rooms value", () => {
    const { query, rejected } = parseApartmentQueryWithDiagnostics("rooms=abc");
    expect(query).toEqual({});
    expect(rejected).toEqual(["rooms=abc"]);
  });

  it("keeps the valid part of a mixed rooms list", () => {
    const { query, rejected } = parseApartmentQueryWithDiagnostics("rooms=2,abc,3");
    expect(query).toEqual({ rooms: [2, 3] });
    expect(rejected).toEqual(["rooms=abc"]);
  });

  it("drops a negative price", () => {
    const { query, rejected } = parseApartmentQueryWithDiagnostics("min_price=-5");
    expect(query).toEqual({});
    expect(rejected).toEqual(["min_price=-5"]);
  });

  it("drops a zero range bound because it filters nothing", () => {
    expect(parseApartmentQuery("min_price=0&min_area=0.00")).toEqual({});
  });

  it("canonicalises decimals so one filter has one representation", () => {
    expect(parseApartmentQuery("min_price=007.50")).toEqual({ min_price: "7.5" });
    expect(parseApartmentQuery("max_area=80.00")).toEqual({ max_area: "80" });
    expect(parseApartmentQuery("min_area=0.5")).toEqual({ min_area: "0.5" });
  });

  it("drops page numbers below one", () => {
    const { query, rejected } = parseApartmentQueryWithDiagnostics("page=0");
    expect(query).toEqual({});
    expect(rejected).toEqual(["page=0"]);
    expect(parseApartmentQuery("page=-3")).toEqual({});
  });

  it("omits page one because it is the default", () => {
    expect(parseApartmentQuery("page=1")).toEqual({});
    expect(parseApartmentQuery("page=2")).toEqual({ page: 2 });
  });

  it("drops a page size outside the allowlist", () => {
    const { query, rejected } = parseApartmentQueryWithDiagnostics("page_size=999");
    expect(query).toEqual({});
    expect(rejected).toEqual(["page_size=999"]);
    expect(parseApartmentQuery("page_size=36")).toEqual({ page_size: 36 });
    expect(parseApartmentQuery(`page_size=${DEFAULT_APARTMENT_PAGE_SIZE}`)).toEqual({});
  });

  it("drops a sort value carrying dangerous text", () => {
    const attacks = [
      "<script>alert(1)</script>",
      "price_asc; DROP TABLE properties_unit",
      "../../etc/passwd",
      "price_asc OR 1=1",
      "javascript:alert(1)",
    ];
    for (const attack of attacks) {
      const params = new URLSearchParams();
      params.set("sort", attack);
      const { query, rejected } = parseApartmentQueryWithDiagnostics(params);
      expect(query.sort).toBeUndefined();
      expect(rejected).toHaveLength(1);
      expect(serializeApartmentQuery(query)).toBe("");
    }
  });

  it("accepts every sort of the allowlist and omits only the default", () => {
    for (const sort of APARTMENT_SORTS) {
      const parsed = parseApartmentQuery(`sort=${sort}`);
      if (sort === "featured") expect(parsed).toEqual({});
      else expect(parsed).toEqual({ sort });
    }
  });

  it("drops an unknown status and an unknown finishing type", () => {
    const { query, rejected } = parseApartmentQueryWithDiagnostics(
      "status=available,hacked&finishing=turnkey,gold",
    );
    expect(query).toEqual({ status: ["available"], finishing: ["turnkey"] });
    expect(rejected.sort()).toEqual(["finishing=gold", "status=hacked"]);
  });

  it("rejects markup inside an orientation value", () => {
    const params = new URLSearchParams();
    params.set("orientation", '<img src=x onerror="alert(1)">');
    const { query, rejected } = parseApartmentQueryWithDiagnostics(params);
    expect(query.orientation).toBeUndefined();
    expect(rejected).toHaveLength(1);
  });

  it("keeps a plain orientation value, including a non-latin one", () => {
    expect(parseApartmentQuery("orientation=north_east")).toEqual({
      orientation: ["north_east"],
    });
    expect(parseApartmentQuery("orientation=%D1%88%D0%B8%D0%BC%D0%BE%D0%BB")).toEqual({
      orientation: ["шимол"],
    });
  });

  it("rejects an identifier with a path traversal or a slash", () => {
    const { query, rejected } = parseApartmentQueryWithDiagnostics(
      "project=../../secret&building=ok-building",
    );
    expect(query).toEqual({ building: ["ok-building"] });
    expect(rejected).toEqual(["project=../../secret"]);
  });

  it("normalises the currency code and drops a malformed one", () => {
    expect(parseApartmentQuery("currency=tjs")).toEqual({ currency: "TJS" });
    const { query, rejected } = parseApartmentQueryWithDiagnostics("currency=usdt");
    expect(query).toEqual({});
    expect(rejected).toEqual(["currency=usdt"]);
  });

  it("rejects a calendar-invalid available_from", () => {
    expect(parseApartmentQuery("available_from=2026-09-01")).toEqual({
      available_from: "2026-09-01",
    });
    expect(parseApartmentQuery("available_from=2026-02-30")).toEqual({});
    expect(parseApartmentQuery("available_from=2026-13-01")).toEqual({});
    expect(parseApartmentQuery("available_from=01.09.2026")).toEqual({});
  });

  it("collapses and clips the search text", () => {
    expect(parseApartmentQuery("search=%20%20A%20%20%20B%20%20")).toEqual({ search: "A B" });
    const long = "x".repeat(400);
    const parsed = parseApartmentQuery(`search=${long}`);
    expect(parsed.search).toHaveLength(100);
    expect(parseApartmentQuery("search=%20%20%20")).toEqual({});
  });

  it("ignores unknown parameters without failing", () => {
    const { query, ignored } = parseApartmentQueryWithDiagnostics(
      "rooms=2&utm_source=telegram&__proto__=x",
    );
    expect(query).toEqual({ rooms: [2] });
    expect(ignored.sort()).toEqual(["__proto__", "utm_source"]);
  });

  it("never lets a prototype-polluting key reach the result object", () => {
    const query = parseApartmentQuery("__proto__=polluted&constructor=polluted");
    expect(Object.keys(query)).toEqual([]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("drops an out-of-range room count", () => {
    expect(parseApartmentQuery("rooms=100")).toEqual({});
    expect(parseApartmentQuery("bedrooms=99")).toEqual({ bedrooms: [99] });
  });
});

describe("serializeApartmentQuery — детерминизм", () => {
  it("orders keys alphabetically", () => {
    const query: ApartmentQuery = {
      view: "list",
      status: ["sold"],
      rooms: [2],
      project: ["alpha"],
      min_price: "1000",
      currency: "TJS",
    };
    expect(serializeApartmentQuery(query)).toBe(
      "currency=TJS&min_price=1000&project=alpha&rooms=2&status=sold&view=list",
    );
  });

  it("sorts arrays and removes duplicates", () => {
    expect(serializeApartmentQuery({ rooms: [3, 1, 2, 1] })).toBe("rooms=1,2,3");
    expect(serializeApartmentQuery({ status: ["sold", "available", "sold"] })).toBe(
      "status=available,sold",
    );
    expect(serializeApartmentQuery({ project: ["b", "a", "b"] })).toBe("project=a,b");
  });

  it("produces the same string regardless of the order the state was built in", () => {
    const left: ApartmentQuery = { rooms: [2, 1], status: ["sold", "available"] };
    const right: ApartmentQuery = { status: ["available", "sold"], rooms: [1, 2] };
    expect(serializeApartmentQuery(left)).toBe(serializeApartmentQuery(right));
  });

  it("omits every default value", () => {
    expect(
      serializeApartmentQuery({
        sort: "featured",
        view: "grid",
        page: 1,
        page_size: DEFAULT_APARTMENT_PAGE_SIZE,
      }),
    ).toBe("");
  });

  it("returns an empty string for an empty state (the indexable base URL)", () => {
    expect(serializeApartmentQuery({})).toBe("");
  });

  it("re-validates hand-built state instead of trusting it", () => {
    const dirty = {
      rooms: [2, -1, 3.5],
      status: ["available", "hacked"],
      min_price: "-5",
      currency: "usdt",
      page: 0,
      page_size: 999,
      sort: "price_asc; DROP TABLE",
      orientation: ["<script>"],
    } as unknown as ApartmentQuery;
    expect(serializeApartmentQuery(dirty)).toBe("rooms=2&status=available");
  });

  it("percent-encodes values so no separator can be smuggled in", () => {
    const serialized = serializeApartmentQuery({ search: "A&B=C" });
    expect(serialized).toBe("search=A%26B%3DC");
    expect(parseApartmentQuery(serialized)).toEqual({ search: "A&B=C" });
  });
});

describe("round-trip", () => {
  const CASES: string[] = [
    "",
    "?",
    "rooms=2",
    "rooms=3,1,2,1",
    "status=sold,available&rooms=2",
    "project=alpha&building=b-1&floor=f-3&unit_type=studio",
    "min_area=45.5&max_area=80&min_price=250000&max_price=900000&currency=tjs",
    "finishing=turnkey,none&orientation=north,south",
    "features=balcony,parking&available_from=2026-09-01",
    "search=%20%20two%20%20words%20%20",
    "sort=price_desc&page=3&page_size=48&view=list",
    "sort=featured&page=1&page_size=24&view=grid",
    "rooms=abc&min_price=-5&page=0&page_size=999&sort=%3Cscript%3E",
    "utm_source=x&fbclid=y&rooms=2",
    "rooms=2&rooms=2&rooms=2",
    "orientation=%D1%88%D0%B8%D0%BC%D0%BE%D0%BB&status=available",
  ];

  it("is idempotent: serialize(parse(x)) does not change on a second pass", () => {
    for (const input of CASES) {
      const once = serializeApartmentQuery(parseApartmentQuery(input));
      const twice = serializeApartmentQuery(parseApartmentQuery(once));
      expect(twice).toBe(once);
    }
  });

  it("keeps the parsed state stable across the round trip", () => {
    for (const input of CASES) {
      const first = parseApartmentQuery(input);
      const second = parseApartmentQuery(serializeApartmentQuery(first));
      expect(second).toEqual(first);
    }
  });

  it("emits only keys the parser knows", () => {
    const known = new Set(APARTMENT_QUERY_KEYS);
    for (const input of CASES) {
      const serialized = serializeApartmentQuery(parseApartmentQuery(input));
      if (serialized.length === 0) continue;
      for (const pair of serialized.split("&")) {
        expect(known.has(pair.split("=")[0] ?? "")).toBe(true);
      }
    }
  });

  it("survives a full-state round trip without losing a filter", () => {
    const full =
      "available_from=2026-09-01&bedrooms=2,1&building=b-1&currency=tjs&features=parking,balcony" +
      "&finishing=turnkey&floor=f-3&max_area=80&max_price=900000&min_area=45.5&min_price=250000" +
      "&orientation=south&page=3&page_size=48&project=alpha&rooms=3,2&search=corner" +
      "&sort=price_desc&status=available,reserved&unit_type=studio&view=list";
    const parsed = parseApartmentQuery(full);
    expect(Object.keys(parsed).sort()).toEqual([...APARTMENT_QUERY_KEYS].sort());
    expect(serializeApartmentQuery(parsed)).toBe(
      "available_from=2026-09-01&bedrooms=1,2&building=b-1&currency=TJS&features=balcony,parking" +
        "&finishing=turnkey&floor=f-3&max_area=80&max_price=900000&min_area=45.5" +
        "&min_price=250000&orientation=south&page=3&page_size=48&project=alpha&rooms=2,3" +
        "&search=corner&sort=price_desc&status=available,reserved&unit_type=studio&view=list",
    );
  });
});

describe("apartmentApiQuery", () => {
  it("always adds the locale and keeps keys alphabetical", () => {
    expect(apartmentApiQuery({ rooms: [2] }, "tg")).toBe("locale=tg&rooms=2");
    expect(apartmentApiQuery({}, "ru")).toBe("locale=ru");
  });

  it("appends the preview token only when there is one", () => {
    expect(apartmentApiQuery({}, "tg", { previewToken: "abc.def" })).toBe(
      "locale=tg&preview_token=abc.def",
    );
    expect(apartmentApiQuery({}, "tg", { previewToken: "" })).toBe("locale=tg");
    expect(apartmentApiQuery({}, "tg", { previewToken: null })).toBe("locale=tg");
  });

  it("gives the same string for the same filter state — one cache key per filter", () => {
    const left = apartmentApiQuery({ rooms: [2, 1], status: ["sold", "available"] }, "tg");
    const right = apartmentApiQuery({ status: ["available", "sold"], rooms: [1, 2] }, "tg");
    expect(left).toBe(right);
  });
});

describe("hasActiveApartmentFilters", () => {
  it("ignores sort, view and pagination", () => {
    expect(hasActiveApartmentFilters({})).toBe(false);
    expect(
      hasActiveApartmentFilters({ sort: "price_asc", view: "list", page: 4, page_size: 48 }),
    ).toBe(false);
    expect(hasActiveApartmentFilters({ rooms: [2] })).toBe(true);
    expect(hasActiveApartmentFilters({ search: "corner" })).toBe(true);
  });

  it("does not mutate the query it was given", () => {
    const query: ApartmentQuery = { sort: "price_asc", rooms: [2] };
    hasActiveApartmentFilters(query);
    expect(query).toEqual({ sort: "price_asc", rooms: [2] });
  });
});

describe("short aliases", () => {
  it("exposes parse and serialize under the names the contract uses", () => {
    expect(parse).toBe(parseApartmentQuery);
    expect(serialize).toBe(serializeApartmentQuery);
    expect(serialize(parse("rooms=2"))).toBe("rooms=2");
  });

  it("keeps the page-size allowlist in sync with the contract", () => {
    expect([...APARTMENT_PAGE_SIZES]).toEqual([12, 24, 36, 48]);
    expect(APARTMENT_PAGE_SIZES).toContain(DEFAULT_APARTMENT_PAGE_SIZE);
  });
});

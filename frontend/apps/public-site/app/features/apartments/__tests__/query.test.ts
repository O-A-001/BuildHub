// Сериализатсияи ҳолати филтрҳо — қалби «URL манбаи ҳақиқат».

import { describe, expect, it } from "vitest";

import {
  activeApartmentChips,
  apartmentApiQuery,
  apartmentCatalogUrl,
  apartmentPriceCurrencyMissing,
  changeApartmentQuery,
  clearApartmentFilters,
  emptyApartmentQuery,
  isApartmentQueryFiltered,
  parseApartmentQuery,
  removeApartmentChip,
  sanitizeApartmentQueryForRequest,
  serializeApartmentQuery,
} from "../query";

function parse(search: string) {
  return parseApartmentQuery(new URLSearchParams(search));
}

describe("parseApartmentQuery", () => {
  it("URL-и холиро ба ҳолати пешфарз мебарорад", () => {
    expect(parse("")).toEqual(emptyApartmentQuery());
  });

  it("ҳамаи параметрҳои қарордодро мехонад", () => {
    const query = parse(
      "search=%20%20панорама%20%20&project=navruz&building=tower-a&floor=floor-3" +
        "&unit_type=flat&rooms=2,1&bedrooms=1&min_area=40&max_area=90" +
        "&min_price=200000&max_price=900000&currency=tjs&status=available" +
        "&finishing=turnkey&orientation=south&features=balcony,parking" +
        "&available_from=2026-09-01&sort=price_asc&page=3&page_size=36&view=list",
    );
    expect(query).toEqual({
      search: "панорама",
      project: "navruz",
      building: "tower-a",
      floor: "floor-3",
      unit_type: "flat",
      rooms: ["1", "2"],
      bedrooms: ["1"],
      min_area: "40",
      max_area: "90",
      min_price: "200000",
      max_price: "900000",
      currency: "TJS",
      status: ["available"],
      finishing: ["turnkey"],
      orientation: ["south"],
      features: ["balcony", "parking"],
      available_from: "2026-09-01",
      sort: "price_asc",
      page: 3,
      page_size: 36,
      view: "list",
    });
  });

  it("такрори калид (`?rooms=2&rooms=3`) ва рӯйхати вергулдорро якхела мефаҳмад", () => {
    expect(parse("rooms=2&rooms=3").rooms).toEqual(["2", "3"]);
    expect(parse("rooms=3,2").rooms).toEqual(["2", "3"]);
  });

  it("ададҳоро ҳамчун адад мураттаб мекунад (2 пеш аз 10)", () => {
    expect(parse("rooms=10,2,1").rooms).toEqual(["1", "2", "10"]);
  });

  it("параметрҳои номаълумро хомӯшона нодида мегирад", () => {
    expect(parse("utm_source=fb&hacker=1")).toEqual(emptyApartmentQuery());
  });

  it("`sort`, `page_size` ва `view`-и нодурустро ба пешфарз мебарорад", () => {
    const query = parse("sort=drop_table&page_size=999&view=matrix");
    expect(query.sort).toBe("featured");
    expect(query.page_size).toBe(24);
    expect(query.view).toBe("grid");
  });

  it("`page`-и нодурустро ба 1 мебарорад, вале рақами калонро нигоҳ медорад", () => {
    expect(parse("page=abc").page).toBe(1);
    expect(parse("page=0").page).toBe(1);
    expect(parse("page=-4").page).toBe(1);
    expect(parse("page=7").page).toBe(7);
  });

  it("ҳудуди чаппаро рост мекунад", () => {
    const query = parse("min_area=90&max_area=40&min_price=800&max_price=100");
    expect([query.min_area, query.max_area]).toEqual(["40", "90"]);
    expect([query.min_price, query.max_price]).toEqual(["100", "800"]);
  });

  it("ададҳои нодуруст ва санаи мавҷуднабударо мепартояд", () => {
    const query = parse("min_area=-5&max_price=abc&available_from=2026-02-31");
    expect(query.min_area).toBe("");
    expect(query.max_price).toBe("");
    expect(query.available_from).toBe("");
  });

  it("бино бе лоиҳа ва ошёна бе бино қабул намешавад", () => {
    expect(parse("building=tower-a&floor=floor-3").building).toBe("");
    expect(parse("project=navruz&floor=floor-3").floor).toBe("");
  });

  it("slug-и вайронро рад мекунад", () => {
    expect(parse("project=%3Cscript%3E").project).toBe("");
  });

  it("сатри ҷустуҷӯро то ҳадди иҷозатдодашуда мебурад", () => {
    expect(parse(`search=${"a".repeat(400)}`).search).toHaveLength(100);
  });

  it("`searchParams`-и серверии Next-ро низ мехонад", () => {
    const query = parseApartmentQuery({ rooms: ["3", "2"], sort: "newest", page: "2" });
    expect(query.rooms).toEqual(["2", "3"]);
    expect(query.sort).toBe("newest");
    expect(query.page).toBe(2);
  });
});

describe("serializeApartmentQuery", () => {
  it("ҳолати холиро ба сатри холӣ табдил медиҳад", () => {
    expect(serializeApartmentQuery(emptyApartmentQuery())).toBe("");
    expect(apartmentCatalogUrl("/tg/apartments", emptyApartmentQuery())).toBe("/tg/apartments");
  });

  it("тартиби параметрҳо аз тартиби клик вобаста НЕСТ", () => {
    const first = changeApartmentQuery(
      changeApartmentQuery(emptyApartmentQuery(), { rooms: ["3", "2"] }),
      { status: ["reserved", "available"] },
    );
    const second = changeApartmentQuery(
      changeApartmentQuery(emptyApartmentQuery(), { status: ["available", "reserved"] }),
      { rooms: ["2", "3"] },
    );
    expect(serializeApartmentQuery(first)).toBe(serializeApartmentQuery(second));
  });

  it("рафту баргашти parse -> serialize ҳолатро нигоҳ медорад", () => {
    const search = "search=панорама&project=navruz&rooms=1%2C2&sort=price_asc&page=3&view=list";
    const query = parse(search);
    expect(parse(serializeApartmentQuery(query))).toEqual(query);
  });

  it("қиматҳои пешфарзро ба URL намебарорад", () => {
    const query = changeApartmentQuery(emptyApartmentQuery(), { rooms: ["2"] });
    expect(serializeApartmentQuery(query)).toBe("rooms=2");
  });

  it("`apartmentApiQuery` locale илова мекунад ва пешфарзҳоро намефиристад", () => {
    // Пешфарзҳо аз URL берун мемонанд (қоидаи `lib/apartmentQuery`), то
    // калиди cache-и backend барои ҳамон филтр ҳамеша якхела бошад.
    const params = new URLSearchParams(apartmentApiQuery(emptyApartmentQuery(), "ru"));
    expect(params.get("locale")).toBe("ru");
    expect(params.get("sort")).toBeNull();
    expect(params.get("page")).toBeNull();
    expect(params.get("page_size")).toBeNull();
  });

  it("`apartmentApiQuery` қимати ғайрипешфарзро мефиристад", () => {
    const query = changeApartmentQuery(emptyApartmentQuery(), {
      sort: "price_asc",
      page_size: 48,
    });
    const params = new URLSearchParams(apartmentApiQuery({ ...query, page: 2 }, "tg"));
    expect(params.get("sort")).toBe("price_asc");
    expect(params.get("page")).toBe("2");
    expect(params.get("page_size")).toBe("48");
  });

  it("`apartmentApiQuery` токени пешнамоишро мегузаронад", () => {
    const params = new URLSearchParams(
      apartmentApiQuery(emptyApartmentQuery(), "tg", "signed-token"),
    );
    expect(params.get("preview_token")).toBe("signed-token");
  });

  it("токени пешнамоиш ҳеҷ гоҳ ба URL-и браузер намеафтад", () => {
    const url = apartmentCatalogUrl("/tg/apartments", emptyApartmentQuery());
    expect(url).not.toContain("preview_token");
  });
});

describe("changeApartmentQuery", () => {
  it("ҳар тағйири филтр ба саҳифаи 1 бармегардонад", () => {
    const query = { ...emptyApartmentQuery(), page: 5 };
    expect(changeApartmentQuery(query, { rooms: ["2"] }).page).toBe(1);
    expect(changeApartmentQuery(query, { sort: "newest" }).page).toBe(1);
  });

  it("тағйири намуди намоиш саҳифаро намегардонад", () => {
    const query = { ...emptyApartmentQuery(), page: 5 };
    expect(changeApartmentQuery(query, { view: "list" }).page).toBe(5);
  });

  it("тағйири лоиҳа бино ва ошёнаро тоза мекунад", () => {
    const query = parse("project=navruz&building=tower-a&floor=floor-3");
    const next = changeApartmentQuery(query, { project: "sitora" });
    expect(next.building).toBe("");
    expect(next.floor).toBe("");
  });

  it("тағйири бино танҳо ошёнаро тоза мекунад", () => {
    const query = parse("project=navruz&building=tower-a&floor=floor-3");
    const next = changeApartmentQuery(query, { building: "tower-b" });
    expect(next.project).toBe("navruz");
    expect(next.floor).toBe("");
  });

  it("тоза кардани лоиҳа тамоми занҷирро тоза мекунад", () => {
    const query = parse("project=navruz&building=tower-a&floor=floor-3");
    const next = changeApartmentQuery(query, { project: "" });
    expect([next.building, next.floor]).toEqual(["", ""]);
  });

  it("`clearApartmentFilters` тартиб ва намудро нигоҳ медорад", () => {
    const query = parse("rooms=2&sort=price_asc&view=list&page_size=48&page=4");
    const cleared = clearApartmentFilters(query);
    expect(cleared.rooms).toEqual([]);
    expect(cleared.sort).toBe("price_asc");
    expect(cleared.view).toBe("list");
    expect(cleared.page_size).toBe(48);
    expect(cleared.page).toBe(1);
  });
});

describe("чипҳои филтри фаъол", () => {
  it("барои ҳар қимати интихобшуда як чип медиҳад", () => {
    const query = parse("project=navruz&rooms=1,2&status=available");
    const chips = activeApartmentChips(query);
    expect(chips.map((chip) => chip.id)).toEqual([
      "project",
      "rooms:1",
      "rooms:2",
      "status:available",
    ]);
  });

  it("хориҷи чип танҳо ҳамон қиматро мебарорад", () => {
    const query = parse("rooms=1,2");
    const chips = activeApartmentChips(query);
    const first = chips[0];
    expect(first).toBeDefined();
    expect(removeApartmentChip(query, first!).rooms).toEqual(["2"]);
  });

  it("хориҷи чипи лоиҳа фарзандонашро низ мебарорад", () => {
    const query = parse("project=navruz&building=tower-a&floor=floor-3");
    const chips = activeApartmentChips(query);
    const projectChip = chips.find((chip) => chip.field === "project");
    expect(projectChip).toBeDefined();
    const next = removeApartmentChip(query, projectChip!);
    expect([next.project, next.building, next.floor]).toEqual(["", "", ""]);
  });

  it("`isApartmentQueryFiltered` route-и базавиро аз варианти филтрдор фарқ мекунад", () => {
    expect(isApartmentQueryFiltered(emptyApartmentQuery())).toBe(false);
    expect(isApartmentQueryFiltered(parse("rooms=2"))).toBe(true);
    expect(isApartmentQueryFiltered(parse("page=2"))).toBe(true);
  });
});

describe("филтри нарх ва валюта", () => {
  it("бо як валютаи tenant `currency` талаб намешавад", () => {
    const query = parse("min_price=100000");
    expect(apartmentPriceCurrencyMissing(query, ["TJS"])).toBe(false);
    expect(sanitizeApartmentQueryForRequest(query, ["TJS"]).min_price).toBe("100000");
  });

  it("бо якчанд валюта нархи бе `currency` ба backend намеравад", () => {
    const query = parse("min_price=100000&max_price=500000");
    expect(apartmentPriceCurrencyMissing(query, ["TJS", "USD"])).toBe(true);
    const sanitized = sanitizeApartmentQueryForRequest(query, ["TJS", "USD"]);
    expect([sanitized.min_price, sanitized.max_price]).toEqual(["", ""]);
  });

  it("бо валютаи интихобшуда нарх мегузарад", () => {
    const query = parse("min_price=100000&currency=USD");
    expect(apartmentPriceCurrencyMissing(query, ["TJS", "USD"])).toBe(false);
    expect(sanitizeApartmentQueryForRequest(query, ["TJS", "USD"]).min_price).toBe("100000");
  });
});

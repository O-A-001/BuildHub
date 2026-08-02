// E2E-и каталоги оммавии квартираҳо — рӯйхат, ҷустуҷӯ, тартиб, саҳифабандӣ,
// намуди намоиш ва ҳолати URL (§66-и супориши Phase 4.5).
//
// Ҳамаи сенарияҳо ба стеки ВОҚЕӢ мезананд: nginx -> public-site (SSR) ->
// `/api/public/v1/apartments/`. Ҳеҷ mock, ҳеҷ `waitForTimeout` — ҳар интизорӣ
// ба ҳодисаи воқеӣ (ҷавоби API) ё ба ҳолати DOM баста аст.

import {
  APT_DRAFT_UNIT_NUMBER,
  PUBLISHED_SPECS,
  SEL,
  TEXT_TG,
  apartmentTest as test,
  applyCatalogChange,
  buildingScope,
  cardTitles,
  expect,
  field,
  openCatalog,
} from "../support/apartments";

/** Тартиби рақами квартира дар сарлавҳаи корт («Хонаи APT-E2E-101»). */
function numbersOf(titles: string[]): string[] {
  return titles.map((title) => title.replace(/^\D+/, "").trim());
}

test.describe("Phase 4.5 — каталоги квартираҳо", () => {
  test("каталоги tenant ҳамаи квартираҳои нашршударо нишон медиҳад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments);

    await expect(page.locator("h1")).toHaveText(TEXT_TG.pageTitle);
    const titles = await cardTitles(page);
    for (const spec of PUBLISHED_SPECS) {
      expect(titles.some((title) => title.includes(spec.number))).toBe(true);
    }
    // Шумораи эълоншуда ҳадди ақал ҳамаи квартираҳои фикстураро дар бар
    // мегирад (tenant метавонад объекти нашршудаи дигар ҳам дошта бошад).
    const announced = Number(
      (await page.locator(SEL.count).innerText()).replace(/\D+/g, ""),
    );
    expect(announced).toBeGreaterThanOrEqual(PUBLISHED_SPECS.length);
  });

  test("квартираи DRAFT дар каталог НЕСТ", async ({ page, apartments }) => {
    await openCatalog(page, apartments);
    const titles = await cardTitles(page);
    expect(titles.some((title) => title.includes(APT_DRAFT_UNIT_NUMBER))).toBe(
      false,
    );
  });

  test("ҷустуҷӯ аз рӯи рақами квартира натиҷаро танг мекунад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments);
    await applyCatalogChange(page, async () => {
      await page.locator(field("apt-panel", "search")).fill("APT-E2E-107");
    });

    const titles = await cardTitles(page);
    expect(titles).toHaveLength(1);
    expect(titles[0]).toContain("APT-E2E-107");
    expect(new URL(page.url()).searchParams.get("search")).toBe("APT-E2E-107");
  });

  test("ҷустуҷӯи бенатиҷа ҳолати холиро бо тугмаи тозакунӣ медиҳад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments);
    await applyCatalogChange(page, async () => {
      await page.locator(field("apt-panel", "search")).fill("APT-E2E-НЕСТ-000");
    });

    await expect(page.locator(SEL.empty)).toBeVisible();
    await expect(page.locator(SEL.empty)).toContainText(TEXT_TG.emptyTitle);
    await expect(page.locator(SEL.card)).toHaveCount(0);

    await applyCatalogChange(page, async () => {
      await page.locator(`${SEL.empty} button`).click();
    });
    await expect(page.locator(SEL.card).first()).toBeVisible();
  });

  test("тартиби «нарх: аз арзон» ва «нарх: аз қиммат» баръакси ҳамдигаранд", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    await applyCatalogChange(page, async () => {
      await page.locator(SEL.sort).selectOption("price_asc");
    });
    const ascending = numbersOf(await cardTitles(page));

    await applyCatalogChange(page, async () => {
      await page.locator(SEL.sort).selectOption("price_desc");
    });
    const descending = numbersOf(await cardTitles(page));

    // Квартираи бе нархи ошкор (`show_price=false`) дар ҲАРДУ тартиб охир
    // меистад (§6), бинобар ин муқоиса танҳо ба қисми нархдор дахл дорад.
    const priced = (order: string[]) =>
      order.filter((number) => number !== "APT-E2E-104");
    expect(priced(descending)).toEqual([...priced(ascending)].reverse());
    expect(ascending[0]).toBe("APT-E2E-101");
  });

  test("тартиби масоҳат аз хурд ба калон мерасонад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));
    await applyCatalogChange(page, async () => {
      await page.locator(SEL.sort).selectOption("area_asc");
    });

    const order = numbersOf(await cardTitles(page));
    const expected = [...PUBLISHED_SPECS]
      .sort((left, right) => Number(left.area) - Number(right.area))
      .map((spec) => spec.number);
    expect(order).toEqual(expected);
  });

  test("тартиби «ҳуҷраҳо: аз зиёд» аввал квартираҳои калонро медиҳад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));
    await applyCatalogChange(page, async () => {
      await page.locator(SEL.sort).selectOption("rooms_desc");
    });

    const order = numbersOf(await cardTitles(page));
    const roomsOf = (number: string) =>
      PUBLISHED_SPECS.find((spec) => spec.number === number)?.rooms ?? 0;
    for (let index = 1; index < order.length; index += 1) {
      expect(roomsOf(order[index - 1]!)).toBeGreaterThanOrEqual(
        roomsOf(order[index]!),
      );
    }
  });

  test("тартиби пешфарз «Тавсияшуда» онҳоро аввал мегузорад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));
    expect(new URL(page.url()).searchParams.get("sort")).toBeNull();

    const order = numbersOf(await cardTitles(page));
    const featured = PUBLISHED_SPECS.filter((spec) => spec.featured).map(
      (spec) => spec.number,
    );
    expect(featured.length).toBeGreaterThan(0);
    for (const number of featured) {
      expect(order.indexOf(number)).toBeLessThan(featured.length);
    }
  });

  test("саҳифабандӣ бо page_size=12 ду саҳифа медиҳад ва саҳифаи 2 кор мекунад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(
      page,
      apartments,
      buildingScope(apartments, { page_size: "12" }),
    );
    await expect(page.locator(SEL.pagination)).toBeVisible();
    const firstPage = await cardTitles(page);
    expect(firstPage).toHaveLength(12);

    await applyCatalogChange(page, async () => {
      await page.locator(SEL.nextPage).click();
    });

    expect(new URL(page.url()).searchParams.get("page")).toBe("2");
    const secondPage = await cardTitles(page);
    expect(secondPage.length).toBe(PUBLISHED_SPECS.length - 12);
    // Саҳифаи дуюм ҲЕҶ такрори саҳифаи аввалро надорад.
    for (const title of secondPage) expect(firstPage).not.toContain(title);
    await expect(page.locator(SEL.currentPage)).toHaveText("2");
  });

  test("тағйири андозаи саҳифа ҳамаи натиҷаро ба як саҳифа мегузорад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(
      page,
      apartments,
      buildingScope(apartments, { page_size: "12" }),
    );
    await applyCatalogChange(page, async () => {
      await page.locator(SEL.pageSize).selectOption("24");
    });

    await expect(page.locator(SEL.pagination)).toHaveCount(0);
    expect(await cardTitles(page)).toHaveLength(PUBLISHED_SPECS.length);
  });

  test("гузариши «Тӯрӣ» -> «Рӯйхат» ҳамон маълумотро ҳамчун ҷадвал медиҳад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));
    await expect(page.locator(SEL.grid)).toBeVisible();

    await applyCatalogChange(page, async () => {
      await page.locator(`${SEL.viewToggle} button[data-view="list"]`).click();
    });

    await expect(page.locator(SEL.list)).toBeVisible();
    await expect(page.locator(SEL.grid)).toHaveCount(0);
    // Ҷадвал сарлавҳаи дастрас дорад ва ҳамон шумораи сатрро.
    await expect(page.locator(`${SEL.list} caption`)).not.toBeEmpty();
    await expect(page.locator(`${SEL.list} tbody tr`)).toHaveCount(
      PUBLISHED_SPECS.length,
    );
    expect(new URL(page.url()).searchParams.get("view")).toBe("list");
  });

  test("ҳолати филтрҳо пас аз reload-и саҳифа нигоҳ дошта мешавад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments);
    await applyCatalogChange(page, async () => {
      await page.locator(SEL.sort).selectOption("area_desc");
    });
    await applyCatalogChange(page, async () => {
      await page.locator(field("apt-panel", "min-area")).fill("70");
    });

    const before = page.url();
    const titlesBefore = await cardTitles(page);

    await page.reload();
    await expect(page.locator(SEL.root)).toHaveAttribute(
      "data-status",
      "ready",
    );

    expect(page.url()).toBe(before);
    await expect(page.locator(SEL.sort)).toHaveValue("area_desc");
    await expect(page.locator(field("apt-panel", "min-area"))).toHaveValue(
      "70",
    );
    expect(await cardTitles(page)).toEqual(titlesBefore);
  });

  test("тугмаҳои back/forward-и браузер ҳолати каталогро барқарор мекунанд", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));
    const initial = await cardTitles(page);

    await applyCatalogChange(page, async () => {
      await page.locator(field("apt-panel", "min-area")).fill("90");
    });
    const filtered = await cardTitles(page);
    expect(filtered.length).toBeLessThan(initial.length);

    await applyCatalogChange(page, async () => {
      await page.goBack();
    });
    expect(await cardTitles(page)).toEqual(initial);
    await expect(page.locator(field("apt-panel", "min-area"))).toHaveValue("");

    await applyCatalogChange(page, async () => {
      await page.goForward();
    });
    expect(await cardTitles(page)).toEqual(filtered);
    await expect(page.locator(field("apt-panel", "min-area"))).toHaveValue(
      "90",
    );
  });

  test("саҳифаи берун аз ҳудуд хатои устувор медиҳад, на экрани холии беном", async ({
    page,
    apartments,
  }) => {
    await page.goto(`${apartments.origin}${apartments.catalogPath}?page=99`);

    await expect(page.locator(SEL.error)).toBeVisible();
    await expect(page.locator(SEL.error)).toContainText(TEXT_TG.pageOutOfRange);
    await expect(page.locator(SEL.card)).toHaveCount(0);
  });

  test("тартиби нодуруст: UI ба пешфарз бармегардад, API хатои устувор медиҳад", async ({
    page,
    apartments,
  }) => {
    // Қабати 1 — худи API: тартиби берун аз allowlist ҳатман коди устувор
    // медиҳад (§6-и қарордод), на ҷавоби «беэътино».
    const direct = await apartments.request.get(
      `${apartments.baseURL}/api/public/v1/apartments/?locale=tg&sort=cheapest`,
      { headers: { Host: new URL(apartments.origin).host } },
    );
    expect(direct.status()).toBe(400);
    expect((await direct.json()).error.code).toBe(
      "apartment_catalog_invalid_sort",
    );

    // Қабати 2 — UI: сериализатори URL қимати нодурустро НАМЕГУЗАРОНАД, пас
    // корбар ба ҷои экрани хато рӯйхати муқаррариро бо тартиби пешфарз
    // мебинад ва URL тоза мешавад.
    await page.goto(
      `${apartments.origin}${apartments.catalogPath}?sort=cheapest`,
    );
    await expect(page.locator(SEL.root)).toHaveAttribute(
      "data-status",
      "ready",
    );
    await expect(page.locator(SEL.error)).toHaveCount(0);
    await expect(page.locator(SEL.sort)).toHaveValue("featured");
    expect(await cardTitles(page)).not.toHaveLength(0);
  });
});

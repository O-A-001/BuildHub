// E2E-и филтрҳои каталог: лоиҳа/бино/ошёна (бо вобастагӣ), ҳуҷраҳо, масоҳат,
// нарх, ҳолат, самт, навъ, хусусиятҳо, филтрҳои омехта, чипҳо ва «тоза
// кардани ҳама» (§66-и супориши Phase 4.5).

import {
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
  optionBox,
} from "../support/apartments";

function numbersOf(titles: string[]): string[] {
  return titles.map((title) => title.replace(/^\D+/, "").trim());
}

/** Рақамҳои квартираҳое, ки ба шарт мувофиқанд (интизории ҳисобшуда). */
function expectedNumbers(
  predicate: (spec: (typeof PUBLISHED_SPECS)[number]) => boolean,
): string[] {
  return PUBLISHED_SPECS.filter(predicate).map((spec) => spec.number);
}

test.describe("Phase 4.5 — филтрҳои каталог", () => {
  test("филтри лоиҳа рӯйхати вариантҳои воқеиро дорад ва натиҷаро танг мекунад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments);
    const project = page.locator(field("apt-panel", "project"));

    // Варианти лоиҳаи фикстура ҲАТМАН дар рӯйхат аст — вагарна метадодаи
    // филтрҳо ба саҳифа нарасидааст.
    await expect(
      project.locator(`option[value="${apartments.data.projectSlug}"]`),
    ).toHaveCount(1);

    await applyCatalogChange(page, async () => {
      await project.selectOption(apartments.data.projectSlug);
    });
    expect(new URL(page.url()).searchParams.get("project")).toBe(
      apartments.data.projectSlug,
    );

    const numbers = numbersOf(await cardTitles(page));
    for (const spec of PUBLISHED_SPECS) expect(numbers).toContain(spec.number);
  });

  test("филтри бино танҳо квартираҳои ҳамон биноро мемонад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments);
    await applyCatalogChange(page, async () => {
      await page
        .locator(field("apt-panel", "project"))
        .selectOption(apartments.data.projectSlug);
    });
    await applyCatalogChange(page, async () => {
      await page
        .locator(field("apt-panel", "building"))
        .selectOption(apartments.data.buildingSlug);
    });

    expect(numbersOf(await cardTitles(page)).sort()).toEqual(
      expectedNumbers(() => true).sort(),
    );
  });

  test("филтри ошёна натиҷаро то ҳамон ошёна маҳдуд мекунад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments);
    await applyCatalogChange(page, async () => {
      await page
        .locator(field("apt-panel", "project"))
        .selectOption(apartments.data.projectSlug);
    });
    await applyCatalogChange(page, async () => {
      await page
        .locator(field("apt-panel", "building"))
        .selectOption(apartments.data.buildingSlug);
    });
    await applyCatalogChange(page, async () => {
      await page
        .locator(field("apt-panel", "floor"))
        .selectOption(apartments.data.floorIdentifiers.two);
    });

    expect(numbersOf(await cardTitles(page)).sort()).toEqual(
      expectedNumbers((spec) => spec.floor === 2).sort(),
    );
  });

  test("вобастагӣ: то интихоби лоиҳа бино ғайрифаъол аст, тағйири лоиҳа биноро reset мекунад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments);
    const project = page.locator(field("apt-panel", "project"));
    const building = page.locator(field("apt-panel", "building"));
    const floor = page.locator(field("apt-panel", "floor"));

    await expect(building).toBeDisabled();
    await expect(floor).toBeDisabled();

    await applyCatalogChange(page, async () => {
      await project.selectOption(apartments.data.projectSlug);
    });
    await expect(building).toBeEnabled();
    await expect(floor).toBeDisabled();

    await applyCatalogChange(page, async () => {
      await building.selectOption(apartments.data.buildingSlug);
    });
    await applyCatalogChange(page, async () => {
      await floor.selectOption(apartments.data.floorIdentifiers.one);
    });
    expect(new URL(page.url()).searchParams.get("floor")).toBe(
      apartments.data.floorIdentifiers.one,
    );

    // Бозгашт ба «Ҳама» дар лоиҳа -> бино ва ошёна ҲАМ аз URL ва ҲАМ аз DOM
    // мебароянд (§9-и қарордод).
    await applyCatalogChange(page, async () => {
      await project.selectOption("");
    });
    const params = new URL(page.url()).searchParams;
    expect(params.get("project")).toBeNull();
    expect(params.get("building")).toBeNull();
    expect(params.get("floor")).toBeNull();
    await expect(building).toBeDisabled();
    await expect(floor).toBeDisabled();
  });

  test("филтри шумораи ҳуҷраҳо (интихоби бисёр) кор мекунад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    await applyCatalogChange(page, async () => {
      await page.locator(optionBox("apt-panel", "rooms", "1")).check();
    });
    expect(numbersOf(await cardTitles(page)).sort()).toEqual(
      expectedNumbers((spec) => spec.rooms === 1).sort(),
    );

    await applyCatalogChange(page, async () => {
      await page.locator(optionBox("apt-panel", "rooms", "4")).check();
    });
    expect(numbersOf(await cardTitles(page)).sort()).toEqual(
      expectedNumbers((spec) => spec.rooms === 1 || spec.rooms === 4).sort(),
    );
    expect(new URL(page.url()).searchParams.get("rooms")).toBe("1,4");
  });

  test("филтри масоҳат (аз/то) ҳудудро эҳтиром мекунад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    await applyCatalogChange(page, async () => {
      await page.locator(field("apt-panel", "min-area")).fill("70");
    });
    await applyCatalogChange(page, async () => {
      await page.locator(field("apt-panel", "max-area")).fill("100");
    });

    expect(numbersOf(await cardTitles(page)).sort()).toEqual(
      expectedNumbers(
        (spec) => Number(spec.area) >= 70 && Number(spec.area) <= 100,
      ).sort(),
    );
  });

  test("филтри нарх (аз/то) танҳо квартираҳои нархи ошкордоштаро медиҳад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    await applyCatalogChange(page, async () => {
      await page.locator(field("apt-panel", "min-price")).fill("400000");
    });

    const numbers = numbersOf(await cardTitles(page));
    expect(numbers.sort()).toEqual(
      expectedNumbers(
        (spec) => spec.showPrice && Number(spec.price) >= 400000,
      ).sort(),
    );
    // Квартираи бе нархи ошкор ҲЕҶ ГОҲ ба филтри нарх намеафтад — вагарна
    // филтр канали ошкоршавии нархи пинҳон мешуд (§4).
    expect(numbers).not.toContain("APT-E2E-104");
  });

  test("филтри ҳолат: танҳо «Дастрас»", async ({ page, apartments }) => {
    await openCatalog(page, apartments, buildingScope(apartments));
    await applyCatalogChange(page, async () => {
      await page.locator(optionBox("apt-panel", "status", "available")).check();
    });

    expect(numbersOf(await cardTitles(page)).sort()).toEqual(
      expectedNumbers((spec) => spec.publicStatus === "available").sort(),
    );
  });

  test("филтри самт (orientation) кор мекунад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));
    await applyCatalogChange(page, async () => {
      await page
        .locator(optionBox("apt-panel", "orientation", "north"))
        .check();
    });

    expect(numbersOf(await cardTitles(page)).sort()).toEqual(
      expectedNumbers((spec) => spec.orientation === "north").sort(),
    );
  });

  test("филтрҳое, ки варианти воқеӣ надоранд, тамоман render намешаванд", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    // Tenant-и demo `UnitType` ва `UnitFeatureDefinition` надорад, бинобар ин
    // қоидаи «филтри холӣ нест» бояд ин гурӯҳҳоро пинҳон кунад — на рӯйхати
    // холии гумроҳкунанда нишон диҳад.
    await expect(
      page
        .locator(`${SEL.panel} fieldset legend`)
        .filter({ hasText: "Хусусиятҳо" }),
    ).toHaveCount(0);
    await expect(
      page.locator(`${SEL.panel} input[name="features"]`),
    ).toHaveCount(0);
    const unitType = page.locator(field("apt-panel", "unit-type"));
    await expect(unitType.locator("option")).toHaveCount(1);
    await expect(unitType.locator("option")).toHaveText(["Ҳама"]);
  });

  test("филтрҳои омехта (ҳуҷра + масоҳат + ҳолат) якҷоя татбиқ мешаванд", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    await applyCatalogChange(page, async () => {
      await page.locator(optionBox("apt-panel", "rooms", "3")).check();
    });
    await applyCatalogChange(page, async () => {
      await page.locator(field("apt-panel", "min-area")).fill("75");
    });
    await applyCatalogChange(page, async () => {
      await page.locator(optionBox("apt-panel", "status", "available")).check();
    });

    expect(numbersOf(await cardTitles(page)).sort()).toEqual(
      expectedNumbers(
        (spec) =>
          spec.rooms === 3 &&
          Number(spec.area) >= 75 &&
          spec.publicStatus === "available",
      ).sort(),
    );
  });

  test("чипҳои филтри фаъол пайдо мешаванд ва як чип филтрро мебарорад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));
    await applyCatalogChange(page, async () => {
      await page.locator(optionBox("apt-panel", "rooms", "2")).check();
    });
    await applyCatalogChange(page, async () => {
      await page.locator(field("apt-panel", "min-area")).fill("50");
    });

    await expect(page.locator(SEL.chips)).toBeVisible();
    await expect(
      page.locator(`${SEL.chip}[data-chip="rooms:2"]`),
    ).toBeVisible();
    await expect(
      page.locator(`${SEL.chip}[data-chip="min_area"]`),
    ).toBeVisible();

    await applyCatalogChange(page, async () => {
      await page.locator(`${SEL.chip}[data-chip="rooms:2"]`).click();
    });
    await expect(page.locator(`${SEL.chip}[data-chip="rooms:2"]`)).toHaveCount(
      0,
    );
    await expect(
      page.locator(optionBox("apt-panel", "rooms", "2")),
    ).not.toBeChecked();
    expect(new URL(page.url()).searchParams.get("rooms")).toBeNull();
  });

  test("«Ҳамаи филтрҳоро тоза кардан» филтрҳоро мебарорад, вале тартиб ва намудро нигоҳ медорад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));
    await applyCatalogChange(page, async () => {
      await page.locator(SEL.sort).selectOption("area_desc");
    });
    await applyCatalogChange(page, async () => {
      await page.locator(`${SEL.viewToggle} button[data-view="list"]`).click();
    });
    await applyCatalogChange(page, async () => {
      await page.locator(optionBox("apt-panel", "rooms", "2")).check();
    });

    await expect(page.locator(SEL.chipsClear)).toHaveText(TEXT_TG.clearAll);
    await applyCatalogChange(page, async () => {
      await page.locator(SEL.chipsClear).click();
    });

    const params = new URL(page.url()).searchParams;
    expect(params.get("rooms")).toBeNull();
    expect(params.get("building")).toBeNull();
    expect(params.get("sort")).toBe("area_desc");
    expect(params.get("view")).toBe("list");
    await expect(page.locator(SEL.chips)).toHaveCount(0);
  });

  test("тағйири филтр саҳифаро ба 1 бармегардонад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(
      page,
      apartments,
      buildingScope(apartments, { page_size: "12", page: "2" }),
    );
    expect(new URL(page.url()).searchParams.get("page")).toBe("2");

    await applyCatalogChange(page, async () => {
      await page.locator(optionBox("apt-panel", "rooms", "2")).check();
    });

    expect(new URL(page.url()).searchParams.get("page")).toBeNull();
    await expect(page.locator(SEL.card).first()).toBeVisible();
  });

  test("тугмаи тозакунии панель то пайдо шудани филтр ғайрифаъол аст", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments);
    await expect(page.locator(SEL.panelClear)).toBeDisabled();

    await applyCatalogChange(page, async () => {
      await page.locator(optionBox("apt-panel", "rooms", "1")).check();
    });
    await expect(page.locator(SEL.panelClear)).toBeEnabled();
  });
});

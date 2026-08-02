// Регрессияи «runner-и суст» (@slow-ci).
//
// Ин се сенария маҳз он камбудиҳоро мегиранд, ки дар мошини зуд ҲЕҶ ГОҲ дида
// намешаванд ва танҳо дар runner-и дуядрагии CI пайдо мешаванд:
//
//   1. ҷавоби дархости КӮҲНА баъди ҷавоби НАВ мерасад ва рӯи он менависад
//      (муҳофизи Phase 3: abort + рақами пайдарпайӣ);
//   2. drawer пеш аз hydration клик мехӯрад ва «ҳеҷ коре намекунад»;
//   3. гузариши саҳифа дар вақти боркунии қаблӣ ҳолати омехта месозад.
//
// Онҳо бо `E2E_CPU_THROTTLE=20 CI=1` ВОҚЕАН давонда мешаванд: CPU-и браузер
// 20 карат суст мешавад, вале ҳеҷ assertion суст намешавад — ҳар интизорӣ ба
// ҳодиса ё ҳолат баста аст, на ба вақт.

import {
  PUBLISHED_SPECS,
  SEL,
  apartmentTest as test,
  applyCatalogChange,
  buildingScope,
  cardTitles,
  expect,
  field,
  isCatalogResponse,
  openCatalog,
  optionBox,
  throttleCpu,
} from "../support/apartments";

function numbersOf(titles: string[]): string[] {
  return titles.map((title) => title.replace(/^\D+/, "").trim());
}

test.describe("Phase 4.5 — регрессияи runner-и суст", () => {
  test.beforeEach(async ({ page }) => {
    await throttleCpu(page);
  });

  test("@slow-ci тағйири зуди филтр: ҷавоби кӯҳна натиҷаи навро пахш намекунад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    // Ду тағйири филтр ПАЙ ДАР ПАЙ бе интизорӣ: дархости аввал ҳанӯз дар роҳ
    // аст, вақте дуюм оғоз мешавад. Танҳо ҳолати ОХИРИН бояд бимонад.
    const settled = page.waitForResponse(
      (response) =>
        isCatalogResponse(response) && response.url().includes("rooms=4"),
    );
    await page.locator(optionBox("apt-panel", "rooms", "1")).check();
    await page.locator(optionBox("apt-panel", "rooms", "1")).uncheck();
    await page.locator(optionBox("apt-panel", "rooms", "4")).check();
    await settled;

    await expect(page.locator(SEL.root)).toHaveAttribute(
      "data-status",
      "ready",
    );
    expect(new URL(page.url()).searchParams.get("rooms")).toBe("4");

    const expected = PUBLISHED_SPECS.filter((spec) => spec.rooms === 4).map(
      (spec) => spec.number,
    );
    // Assertion-и ҳолат: рӯйхат бояд ба ҲОЛАТИ ОХИРИНИ URL мувофиқ шавад ва
    // дар он монад — агар ҷавоби кӯҳна рӯи нав нависад, ин интизорӣ мешиканад.
    await expect
      .poll(async () =>
        numbersOf(await cardTitles(page))
          .sort()
          .join(","),
      )
      .toBe([...expected].sort().join(","));
    await expect(page.locator(SEL.card)).toHaveCount(expected.length);
  });

  test("@slow-ci drawer-и мобилӣ зери CPU-и суст боэътимод кушода ва пӯшида мешавад", async ({
    page,
    apartments,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openCatalog(page, apartments, buildingScope(apartments));

    const trigger = page.locator(SEL.drawerTrigger);
    // Клик фавран пас аз тайёр шудани каталог — hydration метавонад ҳанӯз
    // тамом нашуда бошад. `toBeVisible` ҳолатро месанҷад, на вақтро.
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(page.locator(SEL.drawer)).toBeVisible();

    await applyCatalogChange(page, async () => {
      await page.locator(optionBox("apt-drawer", "rooms", "2")).check();
    });
    expect(new URL(page.url()).searchParams.get("rooms")).toBe("2");

    await page.keyboard.press("Escape");
    await expect(page.locator(SEL.drawer)).toHaveCount(0);
    await expect(trigger).toBeFocused();

    // Пас аз пӯшидан ҳолати филтр наафтодааст.
    await expect(page.locator(SEL.chip).first()).toBeVisible();
    expect(new URL(page.url()).searchParams.get("rooms")).toBe("2");
  });

  test("@slow-ci саҳифабандӣ зери CPU-и суст саҳифаҳоро омехта намекунад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(
      page,
      apartments,
      buildingScope(apartments, { page_size: "12" }),
    );
    const firstPage = await cardTitles(page);
    expect(firstPage).toHaveLength(12);

    await applyCatalogChange(page, async () => {
      await page.locator(SEL.nextPage).click();
    });
    const secondPage = await cardTitles(page);
    expect(secondPage).toHaveLength(PUBLISHED_SPECS.length - 12);
    for (const title of secondPage) expect(firstPage).not.toContain(title);

    await applyCatalogChange(page, async () => {
      await page.locator(SEL.previousPage).click();
    });
    expect(await cardTitles(page)).toEqual(firstPage);
    // Филтри нав саҳифаро ба 1 бармегардонад, ҳатто агар браузер суст бошад.
    await applyCatalogChange(page, async () => {
      await page.locator(field("apt-panel", "min-area")).fill("70");
    });
    expect(new URL(page.url()).searchParams.get("page")).toBeNull();
  });
});

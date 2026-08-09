// Филтрҳои СЕРВЕРИИ рӯйхати воҳидҳо.
//
// Ҳар филтр воқеан ба `GET /units/` меравад, бинобар ин тест воҳиди ХУДРО бо
// қиматҳои беназир месозад ва баъд онро аз тамоми пойгоҳ меёбад — на аз рӯи
// саҳифаи боршуда. Ҳолати филтр дар URL нигоҳ дошта мешавад.

import { test, expect } from "../support/fixtures";
import { uniqueSuffix } from "../support/backend";
import { TG } from "../support/text";
import { applyFilter, filtersReady, gotoProtected } from "../support/helpers";

/** Бахши «Филтрҳои иловагӣ» пӯшида аст — аввал онро мекушоем. */
async function openMoreFilters(page: Parameters<typeof gotoProtected>[0]): Promise<void> {
  // Аввал hydration, баъд кушодан: `<details>` бе JS низ кушода мешавад ва
  // майдони намоён ҳанӯз маънои майдони кории филтрро надорад.
  await filtersReady(page);
  await page.getByText(TG.moreFilters, { exact: true }).click();
  await expect(page.locator("#bh-internal-code")).toBeVisible();
}

test.describe("units list filters", () => {
  test("finds a unit by its internal code and keeps the filter in the URL", async ({
    authedPage,
    backend,
  }) => {
    const internalCode = uniqueSuffix("FLT");
    const unit = await backend.createUnit({
      extra: { internal_code: internalCode, total_area: "93.00", finishing_type: "turnkey" },
    });

    await gotoProtected(authedPage, "/units");
    await openMoreFilters(authedPage);
    await authedPage.locator("#bh-internal-code").fill(internalCode);
    // Аввал тасдиқи он ки филтр ВОҚЕАН сабт шуд (таъсири client), баъд натиҷаи
    // server. Ин ду сабаби гуногуни нокомиро ҷудо мекунад: «воридкарда гум шуд»
    // ва «server дер ҷавоб дод».
    await expect(authedPage).toHaveURL(new RegExp(`internal_code=${internalCode}`));

    const rows = authedPage.locator("table tbody tr");
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator("td").nth(1)).toHaveText(unit.number);
    await expect(rows.first().locator("td").nth(2)).toHaveText(internalCode);
    await expect(authedPage).toHaveURL(new RegExp(`internal_code=${internalCode}`));
  });

  test("narrows the result by the area range served by the API", async ({
    authedPage,
    backend,
  }) => {
    const internalCode = uniqueSuffix("ARE");
    await backend.createUnit({ extra: { internal_code: internalCode, total_area: "93.00" } });

    await gotoProtected(authedPage, "/units");
    await openMoreFilters(authedPage);
    await applyFilter(
      authedPage,
      () => authedPage.locator("#bh-internal-code").fill(internalCode),
      `internal_code=${internalCode}`
    );
    await expect(authedPage).toHaveURL(new RegExp(`internal_code=${internalCode}`));
    await expect(authedPage.locator("table tbody tr")).toHaveCount(1);

    // Ҳадди поёнӣ аз масоҳати воҳид зиёдтар — натиҷа холӣ мешавад.
    await applyFilter(
      authedPage,
      () => authedPage.locator("#bh-min-area").fill("500"),
      "min_area=500"
    );
    await expect(authedPage.getByText(TG.noResults)).toBeVisible();
    await expect(authedPage).toHaveURL(/min_area=500/);

    // Ҳадди воқеӣ — воҳид боз пайдо мешавад.
    await applyFilter(
      authedPage,
      () => authedPage.locator("#bh-min-area").fill("90"),
      "min_area=90"
    );
    await expect(authedPage.locator("table tbody tr")).toHaveCount(1);
  });

  test("filters by the featured flag and by finishing type", async ({ authedPage, backend }) => {
    const internalCode = uniqueSuffix("FEA");
    await backend.createUnit({
      extra: { internal_code: internalCode, is_featured: true, finishing_type: "turnkey" },
    });

    await gotoProtected(authedPage, "/units");
    await openMoreFilters(authedPage);
    await applyFilter(
      authedPage,
      () => authedPage.locator("#bh-internal-code").fill(internalCode),
      `internal_code=${internalCode}`
    );
    await expect(authedPage).toHaveURL(new RegExp(`internal_code=${internalCode}`));
    await expect(authedPage.locator("table tbody tr")).toHaveCount(1);

    await applyFilter(
      authedPage,
      () => authedPage.locator("#bh-featured").selectOption("true"),
      "is_featured=true"
    );
    await expect(authedPage.locator("table tbody tr")).toHaveCount(1);
    await expect(authedPage).toHaveURL(/is_featured=true/);

    // Ороиши дигар — воҳид намемонад.
    await applyFilter(
      authedPage,
      () => authedPage.locator("#bh-finishing").selectOption("rough"),
      "finishing_type=rough"
    );
    await expect(authedPage.getByText(TG.noResults)).toBeVisible();

    await applyFilter(
      authedPage,
      () => authedPage.locator("#bh-finishing").selectOption("turnkey"),
      "finishing_type=turnkey"
    );
    await expect(authedPage.locator("table tbody tr")).toHaveCount(1);
  });

  test("clears every filter back to the default list", async ({ authedPage, backend }) => {
    const internalCode = uniqueSuffix("CLR");
    await backend.createUnit({ extra: { internal_code: internalCode } });

    await gotoProtected(authedPage, "/units");
    await openMoreFilters(authedPage);
    await applyFilter(
      authedPage,
      () => authedPage.locator("#bh-internal-code").fill(internalCode),
      `internal_code=${internalCode}`
    );
    await expect(authedPage).toHaveURL(new RegExp(`internal_code=${internalCode}`));
    await expect(authedPage.locator("table tbody tr")).toHaveCount(1);

    await authedPage.getByRole("button", { name: "Тоза кардан" }).click();

    await expect(authedPage).toHaveURL(/\/units$/);
    const expected = await backend.units({ page_size: 25 });
    await expect(authedPage.locator("table tbody tr")).toHaveCount(Math.min(expected.count, 25));
  });
});

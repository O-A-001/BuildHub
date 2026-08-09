// Рӯйхати воҳидҳо: рендер, идораи саҳифабандӣ ва гузариш ба тафсилот.
//
// Идораи саҳифабандӣ бо РОЛҲО ҷустуҷӯ мешавад («Қаблӣ»/«Баъдӣ» ва рӯйхати
// «Дар саҳифа»), на бо `id`-и мушаххас: дар код ду варианти компоненти
// `Pagination` вуҷуд дорад ва тест набояд ба яке аз онҳо часпида бошад.

import { test, expect } from "../support/fixtures";
import { TG } from "../support/text";
import { gotoProtected } from "../support/helpers";

const UNIT_DETAIL_PATH = /\/units\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Сатри «Нишон дода шуд: 1–25 аз 66» (аломати «:» дар вариантҳо фарқ мекунад). */
function showingFrom(from: number): RegExp {
  return new RegExp(`${TG.showing}:?\\s*${from}\\s*[–-]`);
}

test.describe("units list", () => {
  test("renders rows and server-side pagination controls", async ({ authedPage, backend }) => {
    const expected = await backend.units({ page_size: 25 });
    expect(expected.count, "demo stack must contain units").toBeGreaterThan(0);

    await gotoProtected(authedPage, "/units");
    await expect(authedPage.getByRole("heading", { name: TG.unitsTitle })).toBeVisible();

    const rows = authedPage.locator("table tbody tr");
    await expect(rows).toHaveCount(Math.min(expected.count, 25));

    // Идораи саҳифабандӣ.
    await expect(authedPage.getByRole("combobox", { name: TG.perPage })).toHaveValue("25");
    await expect(authedPage.getByRole("button", { name: TG.previous })).toBeDisabled();
    await expect(authedPage.getByText(showingFrom(1))).toBeVisible();
    await expect(authedPage.getByRole("button", { name: TG.next })).toBeEnabled();
  });

  test("moves to the next page and keeps the page in the URL", async ({ authedPage, backend }) => {
    const expected = await backend.units({ page_size: 25 });
    // `seed_property_inventory --demo` пешфарз 2 бино × 5 ошёна × 4 хона = 40
    // воҳид месозад, яъне саҳифаи дуюм ҲАМЕША ҳаст. Пештар ин ҷо `test.skip`
    // буд: камшавии seed сенарияро ХОМӮШОНА мегузаронид ва гейт сабз мемонд,
    // зеро «skipped» на дар `failed` меафтад ва на дар `--min-total`.
    expect(expected.count, "seed-и demo бояд >25 воҳид диҳад").toBeGreaterThan(25);

    await gotoProtected(authedPage, "/units");
    await expect(authedPage.getByText(showingFrom(1))).toBeVisible();
    const numbers = authedPage.locator("table tbody tr td:nth-child(2)");
    const firstNumber = (await numbers.first().innerText()).trim();

    await authedPage.getByRole("button", { name: TG.next }).click();

    await expect(authedPage).toHaveURL(/[?&]page=2/);
    await expect(authedPage.getByText(showingFrom(26))).toBeVisible();
    await expect(numbers.first()).not.toHaveText(firstNumber);
    await expect(authedPage.getByRole("button", { name: TG.previous })).toBeEnabled();
  });

  test("opens a unit detail page from the list", async ({ authedPage, backend }) => {
    const first = (await backend.units({ page_size: 1 })).results[0];
    expect(first, "demo stack must contain units").toBeTruthy();
    if (!first) return;

    await gotoProtected(authedPage, "/units");
    await authedPage.getByRole("link", { name: first.number, exact: true }).first().click();

    await authedPage.waitForURL(UNIT_DETAIL_PATH);
    await expect(authedPage.getByRole("heading", { name: first.number })).toBeVisible();
    await expect(authedPage.getByRole("heading", { name: TG.actionsTitle })).toBeVisible();
    await expect(
      authedPage.getByRole("heading", { name: TG.pricingSection, exact: true })
    ).toBeVisible();
  });
});

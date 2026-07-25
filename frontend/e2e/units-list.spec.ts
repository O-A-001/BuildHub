// Рӯйхати воҳидҳо: рендер, идораи саҳифабандӣ ва гузариш ба тафсилот.

import { test, expect } from "./support/fixtures";
import { TG } from "./support/text";
import { gotoProtected } from "./support/helpers";

const UNIT_DETAIL_PATH = /\/units\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

test.describe("units list", () => {
  test("renders rows and server-side pagination controls", async ({ authedPage, backend }) => {
    const expected = await backend.units({ page_size: 25 });
    expect(expected.count, "demo stack must contain units").toBeGreaterThan(0);

    await gotoProtected(authedPage, "/units");
    await expect(authedPage.getByRole("heading", { name: TG.unitsTitle })).toBeVisible();

    const rows = authedPage.locator("table tbody tr");
    await expect(rows).toHaveCount(Math.min(expected.count, 25));

    // Идораи саҳифабандӣ.
    await expect(authedPage.locator("#bh-page-size")).toHaveValue("25");
    await expect(authedPage.getByRole("button", { name: TG.previous })).toBeDisabled();
    await expect(authedPage.getByText(new RegExp(`${TG.showing}\\s+1`))).toBeVisible();

    const totalPages = Math.max(1, Math.ceil(expected.count / 25));
    await expect(
      authedPage.getByText(new RegExp(`${TG.page}\\s+1\\s+аз\\s+${totalPages}`))
    ).toBeVisible();
  });

  test("moves to the next page and keeps the page in the URL", async ({ authedPage, backend }) => {
    const expected = await backend.units({ page_size: 25 });
    test.skip(expected.count <= 25, "not enough units for a second page");

    await gotoProtected(authedPage, "/units");
    const firstNumber = await authedPage.locator("table tbody tr td:nth-child(2)").first().innerText();

    await authedPage.getByRole("button", { name: TG.next }).click();

    await expect(authedPage).toHaveURL(/[?&]page=2/);
    await expect(authedPage.getByText(new RegExp(`${TG.page}\\s+2\\s+аз`))).toBeVisible();
    await expect(
      authedPage.locator("table tbody tr td:nth-child(2)").first()
    ).not.toHaveText(firstNumber);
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

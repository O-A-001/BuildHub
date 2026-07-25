// Тағйири нарх аз рӯи UI.
//
// Тест воҳиди ХУДРО месозад, то маълумоти намоишӣ вайрон нашавад ва натиҷа
// такроршаванда бошад.

import { test, expect } from "./support/fixtures";
import { TG } from "./support/text";
import { definitionValue, expectMoney, gotoProtected } from "./support/helpers";

test.describe("unit pricing", () => {
  test("changes the base price and shows the new value on the detail page", async ({
    authedPage,
    backend,
  }) => {
    const unit = await backend.createUnit({ basePrice: "300000.00" });
    const newBase = "481275";

    await gotoProtected(authedPage, `/units/${unit.id}/pricing`);
    await expect(
      authedPage.getByRole("heading", { name: new RegExp(TG.changePriceTitle) })
    ).toBeVisible();

    // Пеш аз тағйир — қимати ҷорӣ.
    await expectMoney(definitionValue(authedPage, TG.basePrice).first(), "300000");

    await authedPage.locator("#bh-price-base").fill(newBase);
    await authedPage.locator("#bh-price-reason").fill("e2e: price update");

    // Пешнамоиш ҳамон формулаи backend-ро истифода мебарад.
    await expectMoney(authedPage.locator(".card").filter({ hasText: TG.basePrice }).first(), newBase);

    await authedPage.getByRole("button", { name: TG.save }).click();

    // Баъди муваффақият барнома ба тафсилот бармегардад.
    await authedPage.waitForURL(`**/units/${unit.id}`);
    await expect(authedPage.getByRole("heading", { name: unit.number })).toBeVisible();
    await expectMoney(definitionValue(authedPage, TG.basePrice), newBase);

    // Ва backend воқеан навсозӣ шуд (нархи UI хаёлӣ нест).
    const stored = await backend.unit(unit.id);
    expect(stored.base_price).toBe("481275.00");
    expect(stored.row_version).toBeGreaterThan(unit.row_version);
  });
});

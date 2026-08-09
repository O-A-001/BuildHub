// Тағйири нарх аз рӯи UI.
//
// Тест воҳиди ХУДРО месозад, то маълумоти намоишӣ вайрон нашавад ва натиҷа
// такроршаванда бошад.

import { test, expect } from "../support/fixtures";
import { TG } from "../support/text";
import { definitionValue, expectMoney, gotoProtected, saveAndOpen } from "../support/helpers";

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

    // Баъди муваффақият барнома ба тафсилот бармегардад.
    await saveAndOpen(
      authedPage,
      () => authedPage.getByRole("button", { name: TG.save }).click(),
      `/units/${unit.id}/change-price/`,
      `**/units/${unit.id}`
    );
    await expect(authedPage.getByRole("heading", { name: unit.number })).toBeVisible();
    await expectMoney(definitionValue(authedPage, TG.basePrice), newBase);

    // Ва backend воқеан навсозӣ шуд (нархи UI хаёлӣ нест).
    const stored = await backend.unit(unit.id);
    expect(stored.base_price).toBe("481275.00");
    expect(stored.row_version).toBeGreaterThan(unit.row_version);
  });

  test("applies a percent discount and shows the SERVER-computed final price", async ({
    authedPage,
    backend,
  }) => {
    const unit = await backend.createUnit({ basePrice: "400000.00" });

    await gotoProtected(authedPage, `/units/${unit.id}/pricing`);
    await expect(
      authedPage.getByRole("heading", { name: new RegExp(TG.changePriceTitle) })
    ).toBeVisible();

    await authedPage.locator("#bh-price-dtype").selectOption("percent");
    await authedPage.locator("#bh-price-dvalue").fill("10");
    await authedPage.locator("#bh-price-reason").fill("e2e: campaign");

    // Пешнамоиши маҳаллӣ ҳамон формулаи backend-ро истифода мебарад.
    await expectMoney(
      authedPage.locator(".card").filter({ hasText: TG.finalPrice }).first(),
      "360000"
    );

    await saveAndOpen(
      authedPage,
      () => authedPage.getByRole("button", { name: TG.save }).click(),
      `/units/${unit.id}/change-price/`,
      `**/units/${unit.id}`
    );

    // Қимати намоён аз SERVER меояд, на аз ҳисоби frontend.
    const stored = await backend.unit(unit.id);
    expect(stored.discount_type).toBe("percent");
    expect(stored.discount_value).toBe("10.00");
    expect(stored.discount_amount).toBe("40000.00");
    expect(stored.final_price).toBe("360000.00");
    await expectMoney(definitionValue(authedPage, TG.finalPrice), "360000");
    await expectMoney(definitionValue(authedPage, TG.discountAmount), "40000");
    await expect(definitionValue(authedPage, TG.discountType)).toHaveText(TG.discountPercent);
  });

  test("changes the pricing area type so the server derives the base price", async ({
    authedPage,
    backend,
  }) => {
    const unit = await backend.createUnit({
      extra: { total_area: "50.00", living_area: "30.00", base_price: "250000.00" },
    });

    await gotoProtected(authedPage, `/units/${unit.id}/pricing`);
    await authedPage.locator("#bh-price-ppm").fill("8000");
    await authedPage.locator("#bh-price-area").selectOption("living");
    await authedPage.locator("#bh-price-reason").fill("e2e: per-m2 on living area");

    await saveAndOpen(
      authedPage,
      () => authedPage.getByRole("button", { name: TG.save }).click(),
      `/units/${unit.id}/change-price/`,
      `**/units/${unit.id}`
    );

    // 8000 * 30.00 (масоҳати зист) = 240000 — ҳисоби SERVER.
    const stored = await backend.unit(unit.id);
    expect(stored.pricing_area_type).toBe("living");
    expect(stored.price_per_m2).toBe("8000.00");
    expect(stored.base_price).toBe("240000.00");
    await expectMoney(definitionValue(authedPage, TG.basePrice), "240000");
  });

  test("lists the latest price changes on the pricing page", async ({ authedPage, backend }) => {
    const unit = await backend.createUnit({ basePrice: "200000.00" });
    await backend.bumpUnitVersion(unit.id);

    await gotoProtected(authedPage, `/units/${unit.id}/pricing`);

    await expect(
      authedPage.getByRole("heading", { name: TG.recentPriceHistory })
    ).toBeVisible();
    await expect(authedPage.getByText("e2e: concurrent edit")).toBeVisible();
  });
});

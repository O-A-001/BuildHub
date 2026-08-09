// Таҳрири воҳид аз рӯи UI.
//
// Ду чизи муҳим санҷида мешавад:
//  1. майдонҳои нави домен воқеан нигоҳ дошта мешаванд (`PATCH /units/{id}/`
//     бо `expected_version`);
//  2. майдонҳои ПУЛ ҳангоми таҳрир ғайрифаъоланд — онҳо танҳо аз саҳифаи
//     «Тағйири нарх» мегузаранд.

import { test, expect } from "../support/fixtures";
import { uniqueSuffix } from "../support/backend";
import { TG } from "../support/text";
import { definitionValue, formReady, gotoProtected, saveAndOpen } from "../support/helpers";

test.describe("unit edit", () => {
  test("saves the new domain fields and bumps the record version", async ({
    authedPage,
    backend,
  }) => {
    const unit = await backend.createUnit();
    const internalCode = uniqueSuffix("EDIT");

    await gotoProtected(authedPage, `/units/${unit.id}/edit`);
    await expect(
      authedPage.getByRole("heading", { name: new RegExp(TG.editUnitTitle) })
    ).toBeVisible();
    await formReady(authedPage);

    await authedPage.locator("#bh-unit-label").fill("e2e label");
    await authedPage.locator("#bh-unit-internal_code").fill(internalCode);
    await authedPage.locator("#bh-unit-bedrooms").fill("1");
    await authedPage.locator("#bh-unit-finishing_type").selectOption("turnkey");
    await authedPage.locator("#bh-unit-view_type").selectOption("park");
    await authedPage.locator("#bh-unit-is_featured").selectOption("1");
    await authedPage.locator("#bh-unit-sales_note").fill("e2e: updated note");

    await saveAndOpen(
      authedPage,
      () => authedPage.getByRole("button", { name: TG.save }).click(),
      `/units/${unit.id}/`,
      `**/units/${unit.id}`
    );
    await expect(definitionValue(authedPage, TG.internalCode)).toHaveText(internalCode);
    await expect(definitionValue(authedPage, TG.finishingType)).toHaveText(TG.finishingTurnkey);
    await expect(definitionValue(authedPage, TG.salesNote)).toHaveText("e2e: updated note");

    const stored = await backend.unit(unit.id);
    expect(stored.label).toBe("e2e label");
    expect(stored.internal_code).toBe(internalCode);
    expect(stored.bedrooms).toBe(1);
    expect(stored.finishing_type).toBe("turnkey");
    expect(stored.view_type).toBe("park");
    expect(stored.is_featured).toBe(true);
    expect(stored.sales_note).toBe("e2e: updated note");
    expect(stored.row_version).toBeGreaterThan(unit.row_version);
    // Нарх даст нахӯрд.
    expect(stored.base_price).toBe(unit.base_price);
  });

  test("keeps the money fields read-only and points at the pricing page", async ({
    authedPage,
    backend,
  }) => {
    const unit = await backend.createUnit();

    await gotoProtected(authedPage, `/units/${unit.id}/edit`);
    await formReady(authedPage);

    await expect(authedPage.locator("#bh-unit-base_price")).toBeDisabled();
    await expect(authedPage.locator("#bh-unit-price_per_m2")).toBeDisabled();
    await expect(authedPage.locator("#bh-unit-currency")).toBeDisabled();
    await expect(authedPage.locator("#bh-unit-discount_type")).toBeDisabled();
    await expect(authedPage.locator("#bh-unit-discount_value")).toBeDisabled();
    // `pricing_area_type` дар `UnitWriteSerializer` мемонад.
    await expect(authedPage.locator("#bh-unit-pricing_area_type")).toBeEnabled();

    await expect(
      authedPage.getByRole("link", { name: TG.changePriceTitle })
    ).toHaveAttribute("href", `/units/${unit.id}/pricing`);
  });
});

// Сохтани воҳид бо майдонҳои нави Phase 2 аз рӯи UI.
//
// Тест ҳамаи қадамҳои корбарро мегузарад: форма -> `POST /units/` -> тафсилот.
// Натиҷа ҲАМ дар саҳифа ва ҲАМ дар backend тафтиш мешавад, то UI қимати
// хаёлӣ нишон надиҳад.

import { test, expect } from "../support/fixtures";
import { uniqueSuffix } from "../support/backend";
import { TG } from "../support/text";
import { definitionValue, formReady, gotoProtected, saveAndOpen } from "../support/helpers";

const UNIT_DETAIL_PATH = /\/units\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

test.describe("unit create", () => {
  test("creates a unit with the new Phase-2 fields and shows them on the detail page", async ({
    authedPage,
    backend,
  }) => {
    const scope = await backend.sampleScope();
    const number = uniqueSuffix("NEW");
    const internalCode = uniqueSuffix("IC");
    // `cadastral_number` низ дар доираи ширкат ягона аст — вагарна такрори
    // маҷмӯа бо `duplicate_unit` меафтад.
    const cadastralNumber = uniqueSuffix("CAD");

    await gotoProtected(authedPage, "/units/new");
    await expect(authedPage.getByRole("heading", { name: TG.newUnitTitle })).toBeVisible();
    await formReady(authedPage);

    // Ҳамаи ҳафт бахши форма мавҷуданд.
    for (const section of [
      TG.formBasics,
      TG.formHierarchy,
      TG.formAreasRooms,
      TG.formAttributes,
      TG.formSales,
      TG.pricingSection,
      TG.formNotes,
    ]) {
      await expect(authedPage.getByRole("heading", { name: section, exact: true })).toBeVisible();
    }

    await authedPage.locator("#bh-unit-number").fill(number);
    await authedPage.locator("#bh-unit-internal_code").fill(internalCode);
    await authedPage.locator("#bh-unit-cadastral_number").fill(cadastralNumber);
    await authedPage.locator("#bh-unit-external_reference").fill("CRM-E2E");

    await authedPage.locator("#bh-unit-project").selectOption(scope.project);
    await expect(
      authedPage.locator(`#bh-unit-building option[value="${scope.building}"]`)
    ).toHaveCount(1);
    await authedPage.locator("#bh-unit-building").selectOption(scope.building);

    await authedPage.locator("#bh-unit-rooms").fill("3");
    await authedPage.locator("#bh-unit-bedrooms").fill("2");
    await authedPage.locator("#bh-unit-balconies_count").fill("1");
    await authedPage.locator("#bh-unit-total_area").fill("81.40");
    await authedPage.locator("#bh-unit-living_area").fill("45.00");
    await authedPage.locator("#bh-unit-terrace_area").fill("6.50");

    await authedPage.locator("#bh-unit-finishing_type").selectOption("turnkey");
    await authedPage.locator("#bh-unit-view_type").selectOption("park");
    await authedPage.locator("#bh-unit-condition").selectOption("new");
    await authedPage.locator("#bh-unit-is_corner").selectOption("1");

    await authedPage.locator("#bh-unit-availability_date").fill("2027-03-01");
    await authedPage.locator("#bh-unit-is_featured").selectOption("1");
    await authedPage.locator("#bh-unit-is_public").selectOption("1");

    await authedPage.locator("#bh-unit-pricing_area_type").selectOption("total");
    await authedPage.locator("#bh-unit-base_price").fill("640000");

    await authedPage.locator("#bh-unit-sales_note").fill("e2e: corner unit");
    await authedPage.locator("#bh-unit-price_note").fill("e2e: launch price");

    await saveAndOpen(
      authedPage,
      () => authedPage.getByRole("button", { name: TG.save }).click(),
      "/api/v1/units/",
      UNIT_DETAIL_PATH
    );
    const created = UNIT_DETAIL_PATH.exec(new URL(authedPage.url()).pathname)?.[1];
    expect(created, "the detail URL must contain the new unit id").toBeTruthy();
    if (!created) return;
    backend.trackUnit(created);

    // Саҳифаи тафсилот майдонҳои навро нишон медиҳад.
    await expect(authedPage.getByRole("heading", { name: number })).toBeVisible();
    await expect(definitionValue(authedPage, TG.internalCode)).toHaveText(internalCode);
    await expect(definitionValue(authedPage, TG.cadastralNumber)).toHaveText(cadastralNumber);
    await expect(definitionValue(authedPage, TG.bedrooms)).toHaveText("2");
    // Enum ҳамчун label, на ҳамчун рамзи хом.
    await expect(definitionValue(authedPage, TG.finishingType)).toHaveText(TG.finishingTurnkey);
    await expect(definitionValue(authedPage, TG.viewTypeField)).toHaveText(TG.viewTypePark);
    await expect(authedPage.getByText("turnkey", { exact: true })).toHaveCount(0);
    await expect(authedPage.getByText("park", { exact: true })).toHaveCount(0);
    await expect(definitionValue(authedPage, TG.salesNote)).toHaveText("e2e: corner unit");
    await expect(
      authedPage.getByRole("heading", { name: TG.availabilitySection })
    ).toBeVisible();

    // Ва backend воқеан ҳамон қиматҳоро нигоҳ дошт.
    const stored = await backend.unit(created);
    expect(stored.number).toBe(number);
    expect(stored.internal_code).toBe(internalCode);
    expect(stored.cadastral_number).toBe(cadastralNumber);
    expect(stored.external_reference).toBe("CRM-E2E");
    expect(stored.rooms).toBe(3);
    expect(stored.bedrooms).toBe(2);
    expect(stored.total_area).toBe("81.40");
    expect(stored.terrace_area).toBe("6.50");
    expect(stored.finishing_type).toBe("turnkey");
    expect(stored.view_type).toBe("park");
    expect(stored.condition).toBe("new");
    expect(stored.is_featured).toBe(true);
    expect(stored.is_public).toBe(true);
    expect(stored.availability_date).toBe("2027-03-01");
    expect(stored.sales_note).toBe("e2e: corner unit");
    expect(stored.price_note).toBe("e2e: launch price");
    expect(stored.base_price).toBe("640000.00");
  });

  test("blocks a client-side invalid form before any request is sent", async ({
    authedPage,
    backend,
  }) => {
    const scope = await backend.sampleScope();
    const before = (await backend.units({ page_size: 1 })).count;

    await gotoProtected(authedPage, "/units/new");
    await formReady(authedPage);
    await authedPage.locator("#bh-unit-number").fill(uniqueSuffix("BAD"));
    await authedPage.locator("#bh-unit-project").selectOption(scope.project);
    await expect(
      authedPage.locator(`#bh-unit-building option[value="${scope.building}"]`)
    ).toHaveCount(1);
    await authedPage.locator("#bh-unit-building").selectOption(scope.building);

    // Хобгоҳҳо аз ҳуҷраҳо зиёд — тафтиши маҳаллӣ бояд пеши роҳро гирад.
    await authedPage.locator("#bh-unit-rooms").fill("2");
    await authedPage.locator("#bh-unit-bedrooms").fill("5");
    await authedPage.getByRole("button", { name: TG.save }).click();

    await expect(authedPage.locator(".error")).toContainText(TG.bedrooms);
    expect(new URL(authedPage.url()).pathname).toBe("/units/new");
    expect((await backend.units({ page_size: 1 })).count).toBe(before);
  });
});

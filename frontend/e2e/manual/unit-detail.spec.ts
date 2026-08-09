// Саҳифаи тафсилоти воҳид: ҳамаи бахшҳо ва майдонҳои Phase 2.
//
// Ду қоидаи UI санҷида мешаванд:
//  * коди хоми enum ҲЕҶ ГОҲ намоён намешавад — танҳо label-и луғат;
//  * майдони холӣ бо «—» нишон дода мешавад, на бо `null`/`undefined`.

import { test, expect } from "../support/fixtures";
import { uniqueSuffix } from "../support/backend";
import { TG } from "../support/text";
import { definitionValue, gotoProtected } from "../support/helpers";

test.describe("unit detail", () => {
  test("renders every Phase-2 section and localizes each enum", async ({
    authedPage,
    backend,
  }) => {
    const internalCode = uniqueSuffix("DET");
    // `cadastral_number` низ дар доираи ширкат ягона аст.
    const cadastralNumber = uniqueSuffix("CAD");
    const unit = await backend.createUnit({
      extra: {
        internal_code: internalCode,
        cadastral_number: cadastralNumber,
        external_reference: "CRM-DET",
        bedrooms: 1,
        terrace_area: "4.20",
        finishing_type: "turnkey",
        view_type: "park",
        condition: "new",
        is_featured: true,
        is_public: true,
        availability_date: "2027-05-01",
        sales_note: "e2e: detail note",
        price_note: "e2e: price note",
      },
    });

    await gotoProtected(authedPage, `/units/${unit.id}`);
    await expect(authedPage.getByRole("heading", { name: unit.number })).toBeVisible();

    for (const section of [
      "Шиносоӣ",
      "Иерархия",
      "Масоҳатҳо",
      "Хусусиятҳои асосӣ",
      TG.pricingSection,
      "Фурӯш",
      TG.availabilitySection,
      "Тағйироти охирини ҳолат",
      TG.recentPriceHistory,
      "Маълумоти системавӣ",
    ]) {
      await expect(
        authedPage.getByRole("heading", { name: section, exact: true })
      ).toBeVisible();
    }

    await expect(definitionValue(authedPage, TG.internalCode)).toHaveText(internalCode);
    await expect(definitionValue(authedPage, TG.cadastralNumber)).toHaveText(cadastralNumber);
    await expect(definitionValue(authedPage, TG.bedrooms)).toHaveText("1");
    await expect(definitionValue(authedPage, TG.finishingType)).toHaveText(TG.finishingTurnkey);
    await expect(definitionValue(authedPage, TG.viewTypeField)).toHaveText(TG.viewTypePark);
    await expect(definitionValue(authedPage, TG.isFeatured)).toHaveText("Ҳа");
    await expect(definitionValue(authedPage, TG.salesNote)).toHaveText("e2e: detail note");

    // Рамзҳои хоми enum дар саҳифа набояд бошанд.
    for (const code of ["turnkey", "park", "new", "total", "none"]) {
      await expect(authedPage.getByText(code, { exact: true })).toHaveCount(0);
    }
    // Ва ҳеҷ `null`/`undefined` ба корбар намерасад.
    await expect(authedPage.getByText("null", { exact: true })).toHaveCount(0);
    await expect(authedPage.getByText("undefined", { exact: true })).toHaveCount(0);
  });

  test("shows a dash for the fields that were never filled", async ({ authedPage, backend }) => {
    const unit = await backend.createUnit();

    await gotoProtected(authedPage, `/units/${unit.id}`);
    await expect(authedPage.getByRole("heading", { name: unit.number })).toBeVisible();

    await expect(definitionValue(authedPage, TG.cadastralNumber)).toHaveText("—");
    await expect(definitionValue(authedPage, TG.salesNote)).toHaveText("—");
    await expect(definitionValue(authedPage, "Мӯҳлати захира")).toHaveText("—");
  });

  test("lists the recent status history after a status change", async ({
    authedPage,
    backend,
  }) => {
    const unit = await backend.createUnit();
    const allowed = await backend.allowedActions(unit.id);
    const transition = allowed.allowed_status_transitions[0];
    expect(transition, "unit must expose at least one status transition").toBeTruthy();
    if (!transition) return;

    await backend.post(`/units/${unit.id}/change-status/`, {
      to_status: transition.to_status,
      reason: "e2e: detail history",
      expected_version: unit.row_version,
    });

    await gotoProtected(authedPage, `/units/${unit.id}`);
    await expect(
      authedPage.getByRole("heading", { name: "Тағйироти охирини ҳолат" })
    ).toBeVisible();
    await expect(authedPage.getByText("e2e: detail history")).toBeVisible();
  });
});

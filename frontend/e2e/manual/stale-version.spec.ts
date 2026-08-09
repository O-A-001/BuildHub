// Ихтилофи версия (409 `stale_version`).
//
// Сенария: форма бо `row_version = N` бор мешавад, сипас корбари ДИГАР (дар ин
// ҷо — дархости мустақими API) сабтро тағйир медиҳад ва версия ба N+1 мебарояд.
// Пешниҳоди формаи кӯҳна бояд паёми фаҳмо диҳад, на хатои хомӯш.

import { test, expect } from "../support/fixtures";
import { TG } from "../support/text";
import { gotoProtected } from "../support/helpers";

test.describe("optimistic locking", () => {
  test("surfaces a stale-version message when the record changed meanwhile", async ({
    authedPage,
    backend,
  }) => {
    const unit = await backend.createUnit({ basePrice: "250000.00" });

    // Форма версияи ҷориро мегирад.
    await gotoProtected(authedPage, `/units/${unit.id}/pricing`);
    await expect(
      authedPage.getByRole("heading", { name: new RegExp(TG.changePriceTitle) })
    ).toBeVisible();
    await authedPage.locator("#bh-price-base").fill("777333");
    await authedPage.locator("#bh-price-reason").fill("e2e: stale submit");

    // «Корбари дигар» версияро боло мебарад.
    const bumped = await backend.bumpUnitVersion(unit.id);
    expect(bumped.row_version).toBeGreaterThan(unit.row_version);

    await authedPage.getByRole("button", { name: TG.save }).click();

    // Паём намоён аст ва барнома дар ҳамон саҳифа мемонад.
    await expect(authedPage.locator(".error").filter({ hasText: TG.staleVersion })).toBeVisible();
    expect(new URL(authedPage.url()).pathname).toBe(`/units/${unit.id}/pricing`);

    // Пешниҳоди кӯҳна навишта НАШУД.
    const stored = await backend.unit(unit.id);
    expect(stored.base_price).toBe("250000.00");
  });
});

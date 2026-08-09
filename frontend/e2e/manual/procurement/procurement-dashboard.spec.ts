// §27.17 — саҳифаи асосӣ ва таҳлили ТАЪМИНОТ бо маълумоти ВОҚЕӢ.
//
// Обзор рӯйхатҳои охиринро аз API-и зинда мегирад; таҳлил аз endpoint-и
// `analytics/summary/` (роҳи собит ПЕШ аз router — дарси Phase 4/5).
// Ҳарду интизорӣ ба ҶАВОБИ ВОҚЕИИ GET баста мешавад, на ба вақт.

import {
  PROCUREMENT_ROUTES,
  expect,
  gotoP6WithData,
  p6Heading,
  test,
  tg,
} from "../../support/procurement";

test.describe("procurement dashboards", () => {
  test("renders the module home with live request data", async ({ authedPage, p6 }) => {
    // Маълумоти воқеӣ, ки маҳз ҳамин тест сохт — обзор набояд холӣ бошад.
    const { unit, material } = await p6.materialWithUnit();
    await p6.createPurchaseRequest([
      { material: material.id, quantity: "3", unit: unit.id, estimated_price: "7.0000" },
    ]);

    await gotoP6WithData(authedPage, PROCUREMENT_ROUTES.home, "/api/v1/procurement/purchase-requests/");
    await expect(p6Heading(authedPage).first()).toContainText(
      tg("procurement.common.moduleTitle")
    );
  });

  test("renders procurement analytics from the live summary endpoint", async ({ authedPage }) => {
    await gotoP6WithData(
      authedPage,
      PROCUREMENT_ROUTES.analytics,
      "/api/v1/procurement/analytics/"
    );
    await expect(p6Heading(authedPage).first()).toBeVisible();
  });
});

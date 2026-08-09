// §27.17 — саҳифаи асосӣ ва таҳлили АНБОР бо маълумоти воқеӣ.
//
// Таҳлили анбор аз endpoint-ҳои собити `analytics/stock|consumption|movements`
// мехонад (роҳи собит ПЕШ аз router — дарси Phase 4/5). Интизорӣ ба ҷавоби
// воқеии GET баста мешавад.

import {
  WAREHOUSE_ROUTES,
  expect,
  gotoP6WithData,
  p6Heading,
  test,
  tg,
} from "../../support/procurement";

test.describe("warehouse dashboards", () => {
  test("renders the module home with live data", async ({ authedPage, p6 }) => {
    // Маълумоти воқеии худи тест — рӯйхатҳо холӣ намемонанд.
    const { material } = await p6.materialWithUnit();
    const warehouse = await p6.createWarehouse();
    await p6.seedStock(warehouse.id, material.id, "6");

    await gotoP6WithData(authedPage, WAREHOUSE_ROUTES.overview, "/api/v1/warehouse/");
    await expect(p6Heading(authedPage).first()).toContainText(tg("warehouse.common.moduleTitle"));
  });

  test("renders warehouse analytics from the live endpoints", async ({ authedPage }) => {
    await gotoP6WithData(authedPage, WAREHOUSE_ROUTES.analytics, "/api/v1/warehouse/analytics/");
    await expect(p6Heading(authedPage).first()).toBeVisible();
  });
});

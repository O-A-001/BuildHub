// §27.17 — рӯйхат ва таҳлили ТАҶҲИЗОТ бо маълумоти воқеӣ.
//
// Рӯйхат таҷҳизоти навсохтаи ҲАМИН тестро нишон медиҳад; таҳлил аз
// endpoint-и собити `/equipment/analytics/` мехонад. Интизорӣ ба ҷавоби
// воқеии GET баста мешавад, на ба вақт.

import {
  EQUIPMENT_ROUTES,
  expect,
  gotoP6WithData,
  p6Heading,
  test,
  tg,
} from "../../support/procurement";

test.describe("equipment dashboards", () => {
  test("renders the equipment list with a real machine", async ({ authedPage, p6 }) => {
    const created = await p6.createEquipment();

    await gotoP6WithData(authedPage, EQUIPMENT_ROUTES.list, "/api/v1/equipment/equipment/");
    // Сарлавҳаи саҳифаи рӯйхат — `equipment.items.title` («Парки таҷҳизот»).
    await expect(p6Heading(authedPage).first()).toContainText(tg("equipment.items.title"));
    // Коди ВОҚЕИИ таҷҳизоти навсохта дар рӯйхат намоён аст.
    await expect(authedPage.getByText(created.code).first()).toBeVisible();
  });

  test("renders equipment analytics from the live endpoint", async ({ authedPage }) => {
    await gotoP6WithData(authedPage, EQUIPMENT_ROUTES.analytics, "/api/v1/equipment/analytics/");
    await expect(p6Heading(authedPage).first()).toBeVisible();
  });
});

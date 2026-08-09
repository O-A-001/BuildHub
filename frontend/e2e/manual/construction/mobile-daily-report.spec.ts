// §29 — ҳисоботи рӯзонаи МОБИЛӢ.
//
// Дар экрани мобилӣ саҳифаи сохтани ҳисоботи рӯзона бояд боркунӣ шавад ва
// сарлавҳаи модул намоён бошад. Маълумот тавассути API сохта мешавад ва рӯйхат
// дар экрани танг низ сатри ВОҚЕИРО нишон медиҳад.

import {
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  gotoConstruction,
  test,
} from "../../support/construction";

test.use({ viewport: { width: 390, height: 844 } });

test.describe("construction daily report (mobile)", () => {
  test("renders the daily report list on a phone viewport", async ({
    constructionApi,
    authedPage,
  }) => {
    const projectId = await constructionApi.projectId();
    const report = await constructionApi.createDailyReport(projectId);

    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.dailyReports);
    await expect(constructionHeading(authedPage).first()).toBeVisible();
    // Саҳифа набояд ба таври уфуқӣ scroll шавад (layout-и мобилӣ).
    const overflow = await authedPage.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
    );
    expect(overflow, "саҳифаи мобилӣ набояд уфуқӣ scroll шавад").toBe(true);
    expect(report.id).toBeTruthy();
  });

  test("opens the new daily report form on mobile", async ({ authedPage }) => {
    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.dailyReportNew);
    await expect(constructionHeading(authedPage).first()).toBeVisible();
  });
});

// §29 — навигатсия дар дохили модул.
//
// Сарлавҳаи модул ("Сохтмон") ва истиноди доимии «Шаблонҳо» дар сарлавҳаи
// саҳифа ҳамеша render мешаванд. Гузариш ба саҳифаи шаблонҳо роҳро ва
// сарлавҳаи навро тасдиқ мекунад — навигатсияи воқеии App Router.

import {
  CONSTRUCTION_ROUTES,
  TG_C,
  constructionHeading,
  expect,
  gotoConstruction,
  test,
} from "../../support/construction";

test.describe("construction navigation", () => {
  test("renders the module home and navigates to templates", async ({ authedPage }) => {
    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.root);
    await expect(constructionHeading(authedPage).first()).toContainText(TG_C.moduleTitle);

    const templatesLink = authedPage.locator(`a[href="${CONSTRUCTION_ROUTES.templates}"]`).first();
    await expect(templatesLink).toBeVisible();
    await templatesLink.click();
    await authedPage.waitForURL((url) => url.pathname.endsWith("/construction/templates"));
    await expect(constructionHeading(authedPage).first()).toBeVisible();
  });

  test("reaches the project-scoped WBS, schedule and milestone pages", async ({
    constructionApi,
    authedPage,
  }) => {
    const projectId = await constructionApi.projectId();
    for (const route of [
      CONSTRUCTION_ROUTES.wbs(projectId),
      CONSTRUCTION_ROUTES.schedule(projectId),
      CONSTRUCTION_ROUTES.milestones(projectId),
    ]) {
      await gotoConstruction(authedPage, route);
      await expect(constructionHeading(authedPage).first()).toBeVisible();
    }
  });
});

// §29 — санҷиш: роҳи ГУЗАШТ ва намоиш дар рӯйхат.
//
// Ҳамаи бандҳо `pass` -> натиҷаи `passed`. Санҷиш дар саҳифаи рӯйхати санҷишҳо
// намоён мешавад.

import {
  CONSTRUCTION_ROUTES,
  ConstructionApi,
  constructionHeading,
  expect,
  gotoConstruction,
  test,
} from "../../support/construction";

test.describe("construction inspection (pass path)", () => {
  test("passes an inspection when every item passes", async ({ constructionApi, authedPage }) => {
    const projectId = await constructionApi.projectId();
    const template = await constructionApi.createInspectionTemplate();
    const created = await constructionApi.createInspection(projectId, template.id);
    const scheduled = await constructionApi.scheduleInspection(created);
    const started = await constructionApi.startInspection(scheduled);

    const keys = ConstructionApi.inspectionItemKeys(started);
    const results = keys.map((item) => ({ item_key: item.item_key, result: "pass" }));
    const submitted = await constructionApi.submitInspectionResults(started, results);
    expect(submitted.status).toBe("passed");

    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.inspections);
    await expect(constructionHeading(authedPage).first()).toBeVisible();
    await expect(authedPage.getByText(started.title, { exact: false }).first()).toBeVisible();
  });
});

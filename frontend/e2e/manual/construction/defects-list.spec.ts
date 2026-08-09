// §29 — саҳифаи рӯйхати нуқсҳо (§28: намуди ҷадвал/рӯйхат).
//
// Нуқси сохташуда бо рамзи ВОҚЕИИ худ дар саҳифаи рӯйхат намоён мешавад ва
// саҳифа маълумоти зинда аз `GET /construction/defects/` мегирад.

import {
  CONSTRUCTION_API,
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  gotoConstructionWithData,
  test,
} from "../../support/construction";

test.describe("construction defects list", () => {
  test("shows a freshly created defect on the list page", async ({
    constructionApi,
    authedPage,
  }) => {
    const projectId = await constructionApi.projectId();
    const location = await constructionApi.createLocation(projectId);
    const defect = await constructionApi.createDefect(projectId, location.id);

    await gotoConstructionWithData(
      authedPage,
      CONSTRUCTION_ROUTES.defects,
      `${CONSTRUCTION_API}/defects/`
    );
    await expect(constructionHeading(authedPage).first()).toBeVisible();
    await expect(authedPage.getByText(defect.short_code, { exact: false }).first()).toBeVisible();
  });
});

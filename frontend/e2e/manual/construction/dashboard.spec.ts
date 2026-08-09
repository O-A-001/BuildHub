// §29 — dashboard (обзор): сарлавҳаи таҳлил бо даҳ aggregate дар ЯК дархост.
//
// `summary/` ягона endpoint-и КЭШШАВАНДА аст. Саҳифаи таҳлил онро мепурсад ва
// сарлавҳаи модул бо маълумоти зинда render мешавад.

import {
  CONSTRUCTION_API,
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  gotoConstructionWithData,
  test,
} from "../../support/construction";

test.describe("construction dashboard", () => {
  test("returns a summary aggregate from the API", async ({ constructionApi }) => {
    const summary = await constructionApi.summary();
    expect(summary).toBeTruthy();
    expect(typeof summary).toBe("object");
  });

  test("renders the analytics dashboard with live data", async ({ authedPage }) => {
    await gotoConstructionWithData(
      authedPage,
      CONSTRUCTION_ROUTES.analytics,
      `${CONSTRUCTION_API}/analytics/`
    );
    await expect(constructionHeading(authedPage).first()).toBeVisible();
  });
});

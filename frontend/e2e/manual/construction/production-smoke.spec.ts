// §29 — smoke-и продакшн: саҳифаҳои калидии модул бор мешаванд.
//
// Ин тест ягон маълумот намесозад ва ягон гузариш намекунад: он танҳо тасдиқ
// мекунад, ки решаҳои асосии модул (рӯйхатҳо ва dashboard) дар стеки ҶОБАҶОШУДА
// бе хатои сафед render мешаванд. Ҳамон нақшаи `phase4-smoke.ps1` — санҷиши
// «зинда будан», на санҷиши мантиқ.

import {
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  gotoConstruction,
  test,
} from "../../support/construction";

const SMOKE_ROUTES: readonly string[] = [
  CONSTRUCTION_ROUTES.root,
  CONSTRUCTION_ROUTES.tasks,
  CONSTRUCTION_ROUTES.dailyReports,
  CONSTRUCTION_ROUTES.defects,
  CONSTRUCTION_ROUTES.documents,
  CONSTRUCTION_ROUTES.inspections,
  CONSTRUCTION_ROUTES.transmittals,
  CONSTRUCTION_ROUTES.analytics,
  CONSTRUCTION_ROUTES.templates,
  CONSTRUCTION_ROUTES.settings,
];

test.describe("construction production smoke", () => {
  for (const route of SMOKE_ROUTES) {
    test(`loads ${route} without a blank screen`, async ({ authedPage }) => {
      await gotoConstruction(authedPage, route);
      // Ҳар саҳифа маҳз як `<h1>` дорад ва ягон ҳолати хатои сахт нест.
      await expect(constructionHeading(authedPage).first()).toBeVisible();
    });
  }
});

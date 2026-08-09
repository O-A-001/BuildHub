// §29 — ҳисоботи рӯзона: сохтан -> пешниҳод -> тасдиқ.
//
// Backend чор роҳи алоҳидаи гузариш дорад (`submit`/`approve`/`reject`/`reopen`)
// ва ҳар кадом иҷозати худро мехоҳад.

import {
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  gotoConstruction,
  test,
} from "../../support/construction";

test.describe("construction daily report", () => {
  test("creates, submits and approves a daily site report", async ({
    constructionApi,
    authedPage,
  }) => {
    const projectId = await constructionApi.projectId();

    const report = await constructionApi.createDailyReport(projectId);
    expect(report.status).toBe("draft");

    const submitted = await constructionApi.submitDailyReport(report);
    expect(submitted.status).toBe("submitted");
    expect(submitted.row_version).toBeGreaterThan(report.row_version);

    // Тасдиқ бояд аз корбари ДИГАР равад: муаллиф ҳисоботи худро тасдиқ карда
    // наметавонад (ҷудоии вазифа дар `services_daily`).
    const approved = await constructionApi.approveDailyReportAsApprover(submitted);
    expect(approved.status).toBe("approved");

    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.dailyReports);
    await expect(constructionHeading(authedPage).first()).toBeVisible();
  });
});

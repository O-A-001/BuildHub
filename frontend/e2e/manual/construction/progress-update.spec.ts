// §29 — эълони пешрафт -> тасдиқ ва ҳисоботи пешрафти лоиҳа.
//
// Лоиҳа аз гиреҳи WBS гирифта мешавад, на аз бадан. Ҳар гузариш роҳи ХУДРО
// дорад (`submit`/`approve`).

import { expect, test } from "../../support/construction";

test.describe("construction progress update", () => {
  test("declares progress, submits and approves it", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const phase = await constructionApi.createWbsRoot(projectId);
    const workPackage = await constructionApi.createWorkPackage(projectId, phase.id);

    const update = await constructionApi.createProgressUpdate(workPackage.id, "35.00");
    expect(update.wbs_node).toBe(workPackage.id);

    const submitted = await constructionApi.submitProgressUpdate(update);
    expect(submitted.row_version).toBeGreaterThan(update.row_version);

    const approved = await constructionApi.approveProgressUpdate(submitted);
    expect(approved.status).toBe("approved");
  });

  test("reports rolled-up project progress", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const report = await constructionApi.projectProgress(projectId);
    expect(report).toBeTruthy();
    expect(typeof report).toBe("object");
  });
});

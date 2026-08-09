// §29 — ченкунии пешрафт -> тасдиқ.
//
// Леджер append-only аст (`PATCH` нест): сабт -> пешниҳод -> тасдиқ. Ислоҳ
// танҳо тавассути `reverse/` меравад.

import { expect, test } from "../../support/construction";

test.describe("construction progress measurement", () => {
  test("records a measurement then submits and approves it", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    const phase = await constructionApi.createWbsRoot(projectId);
    const workPackage = await constructionApi.createWorkPackage(projectId, phase.id);

    const measurement = await constructionApi.createMeasurement(workPackage.id);
    expect(measurement.wbs_node).toBe(workPackage.id);

    const submitted = await constructionApi.submitMeasurement(measurement);
    expect(submitted.row_version).toBeGreaterThan(measurement.row_version);

    const approved = await constructionApi.approveMeasurement(submitted);
    expect(approved.status).toBe("approved");
  });
});

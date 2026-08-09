// §29 — baseline: сурати ҷадвалро мебандад ва бо ҳолати ҶОРӢ муқоиса мекунад.
//
// `capture` версияи ҷадвалро мехоҳад; `compare` `POST` аст (на `GET`), зеро
// ҳисоб тамоми дарахтро мехонад ва аз кэш берун гузошта шудааст.

import { expect, test } from "../../support/construction";

test.describe("construction baselines", () => {
  test("captures a baseline of the schedule and compares it to current", async ({
    constructionApi,
  }) => {
    const projectId = await constructionApi.projectId();
    const phase = await constructionApi.createWbsRoot(projectId);
    const workPackage = await constructionApi.createWorkPackage(projectId, phase.id);
    const schedule = await constructionApi.ensureSchedule(projectId);
    await constructionApi.createScheduleEntry(projectId, workPackage.id);

    const baseline = await constructionApi.captureBaseline(projectId, schedule.row_version);
    expect(baseline.id).toBeTruthy();

    const comparison = await constructionApi.compareBaseline(projectId, baseline.id);
    expect(comparison).toBeTruthy();
    expect(typeof comparison).toBe("object");
  });
});

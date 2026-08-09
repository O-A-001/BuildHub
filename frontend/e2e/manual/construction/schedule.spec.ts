// §29 — ҷадвал: сохтани ҷадвал -> сатри ҷадвал барои гиреҳ -> роҳи критикӣ.
//
// Ҷадвал дар лоиҳа ЯГОНА аст (`OneToOne`): дархости такрори сохтан 200 медиҳад,
// на 409 — ин ҷо ҳам тасдиқ мешавад.

import {
  CONSTRUCTION_ROUTES,
  constructionHeading,
  expect,
  gotoConstruction,
  test,
} from "../../support/construction";

test.describe("construction schedule", () => {
  test("creates a schedule and a scheduled entry for a WBS node", async ({
    constructionApi,
    authedPage,
  }) => {
    const projectId = await constructionApi.projectId();
    const phase = await constructionApi.createWbsRoot(projectId);
    const workPackage = await constructionApi.createWorkPackage(projectId, phase.id);

    const schedule = await constructionApi.ensureSchedule(projectId);
    expect(schedule.project).toBe(projectId);

    const entry = await constructionApi.createScheduleEntry(projectId, workPackage.id);
    expect(entry.node).toBe(workPackage.id);
    expect(entry.node_code).toBe(workPackage.code);

    await gotoConstruction(authedPage, CONSTRUCTION_ROUTES.schedule(projectId));
    await expect(constructionHeading(authedPage).first()).toBeVisible();
  });

  test("is idempotent — creating a schedule twice returns the same row", async ({
    constructionApi,
  }) => {
    const projectId = await constructionApi.projectId();
    const first = await constructionApi.ensureSchedule(projectId);
    const again = await constructionApi.ensureSchedule(projectId);
    expect(again.id).toBe(first.id);
  });

  test("computes the critical path in the backend", async ({ constructionApi }) => {
    const projectId = await constructionApi.projectId();
    await constructionApi.ensureSchedule(projectId);
    const critical = await constructionApi.criticalPath(projectId);
    // Ҳисоб ҳамеша дар backend — ҷавоб як объекти сохтордор аст.
    expect(critical).toBeTruthy();
    expect(typeof critical).toBe("object");
  });
});
